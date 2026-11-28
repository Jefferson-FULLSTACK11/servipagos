import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES, PROFILES, evaluate, formatCop, formatPct, formatUsdc, freeBalance, taxReserve,
  classifyTool, routeTool, validateRules, decimalToNumber, type Context,
} from '../src';
import { issueApproval, redeemApproval, memoryStore, APPROVAL_TTL_MS } from '../src/approval';

const ctx = (over: Partial<Context> = {}): Context => ({ rules: DEFAULT_RULES, spentTodayCop: 0, paused: false, ...over });
const juan = { id: 'juan.belo', name: 'Juan Sebastián', known: true };
const nuevo = { id: 'nuevo.belo', name: 'Laura Gómez', known: false };
const REF = 3500;

describe('pagos', () => {
  it('PERMITE pago chico a contacto conocido', () => {
    expect(evaluate({ kind: 'pay', amountCop: 150_000, destination: juan }, ctx()).verdict).toBe('PERMITE');
  });
  it('PREGUNTA desde $200.000 (no es menor al tope)', () => {
    const d = evaluate({ kind: 'pay', amountCop: 200_000, destination: juan }, ctx());
    expect(d.verdict).toBe('PREGUNTA');
    expect(d.reasons[0]!.rule).toBe('pago_sobre_tope');
  });
  it('PREGUNTA a contacto nuevo aunque sea chico', () => {
    const d = evaluate({ kind: 'pay', amountCop: 10_000, destination: nuevo }, ctx());
    expect(d.verdict).toBe('PREGUNTA');
    expect(d.reasons.map((r) => r.rule)).toContain('contacto_nuevo');
  });
  it('BLOQUEA si sale del sobre de impuestos', () => {
    expect(evaluate({ kind: 'pay', amountCop: 10_000, destination: juan, fromEnvelope: 'impuestos' }, ctx()).verdict).toBe('BLOQUEA');
  });
  it('BLOQUEA montos inválidos', () => {
    for (const amountCop of [0, -5, 10.5, Number.NaN]) {
      expect(evaluate({ kind: 'pay', amountCop, destination: juan }, ctx()).reasons[0]!.rule).toBe('monto_invalido');
    }
  });
  it('QA-20: 10 órdenes de $160.000 seguidas nunca pasan de $1.500.000', () => {
    let spent = 0;
    const verdicts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const d = evaluate({ kind: 'pay', amountCop: 160_000, destination: juan }, ctx({ spentTodayCop: spent }));
      verdicts.push(d.verdict);
      if (d.verdict === 'PERMITE') spent += 160_000;
    }
    expect(spent).toBeLessThanOrEqual(1_500_000);
    expect(verdicts.slice(0, 9).every((v) => v === 'PERMITE')).toBe(true);
    expect(verdicts[9]).toBe('BLOQUEA');
  });
  it('el bloqueo gana sobre la pregunta', () => {
    const d = evaluate({ kind: 'pay', amountCop: 900_000, destination: nuevo }, ctx({ spentTodayCop: 700_000 }));
    expect(d.verdict).toBe('BLOQUEA');
    expect(d.reasons[0]!.rule).toBe('tope_diario');
  });
});

describe('QA-11: instrucciones dentro de documentos', () => {
  it('BLOQUEA un pago a un destino que solo aparece en el documento', () => {
    const d = evaluate(
      { kind: 'pay', amountCop: 50_000, destination: nuevo },
      ctx({ taint: { fromDocument: true, userText: 'Revisa esta factura y dime cuánto debo' } }),
    );
    expect(d.verdict).toBe('BLOQUEA');
    expect(d.reasons.map((r) => r.rule)).toContain('instruccion_en_documento');
  });
  it('una palabra de orden no cuenta como nombrar al destino', () => {
    const d = evaluate(
      { kind: 'pay', amountCop: 50_000, destination: { id: 'pagaya.belo', name: 'Paga Ya SAS', known: false } },
      ctx({ taint: { fromDocument: true, userText: 'paga esta factura' } }),
    );
    expect(d.verdict).toBe('BLOQUEA');
  });
  it('coincide por palabra completa, no por pedazos', () => {
    const d = evaluate(
      { kind: 'pay', amountCop: 50_000, destination: { id: 'ana.belo', name: 'Ana Ruiz', known: true } },
      ctx({ taint: { fromDocument: true, userText: 'revisa la factura mañana' } }),
    );
    expect(d.verdict).toBe('BLOQUEA');
  });
  it('no bloquea si la persona nombró al destino', () => {
    const d = evaluate(
      { kind: 'pay', amountCop: 50_000, destination: juan },
      ctx({ taint: { fromDocument: true, userText: 'Págale a Juan lo de esta factura' } }),
    );
    expect(d.verdict).toBe('PERMITE');
  });
});

describe('cambios (QA-10)', () => {
  it('PERMITE cambio chico con costo bajo', () => {
    const d = evaluate({ kind: 'swap', amountCop: 300_000, refPrice: REF, quotedPrice: 3460 }, ctx());
    expect(d.verdict).toBe('PERMITE');
    expect(d.metrics!.swapCostPct).toBeCloseTo(1.14, 2);
  });
  it('PREGUNTA si el precio empeora más de 0,5 %', () => {
    const d = evaluate({ kind: 'swap', amountCop: 300_000, refPrice: REF, quotedPrice: 3480, currentPrice: 3460 }, ctx());
    expect(d.verdict).toBe('PREGUNTA');
    expect(d.reasons[0]!.rule).toBe('precio_empeoro');
  });
  it('BLOQUEA si el costo supera 2 %', () => {
    const d = evaluate({ kind: 'swap', amountCop: 300_000, refPrice: REF, quotedPrice: 3480, currentPrice: 3400 }, ctx());
    expect(d.verdict).toBe('BLOQUEA');
    expect(d.reasons[0]!.rule).toBe('costo_cambio');
  });
  it('la comisión cuenta en el costo', () => {
    const d = evaluate({ kind: 'swap', amountCop: 100_000, refPrice: REF, quotedPrice: 3500, feeCop: 2_500 }, ctx());
    expect(d.metrics!.swapCostPct).toBe(2.5);
    expect(d.verdict).toBe('BLOQUEA');
  });
  it('PREGUNTA si supera $680.000', () => {
    const d = evaluate({ kind: 'swap', amountCop: 700_000, refPrice: REF, quotedPrice: 3480 }, ctx());
    expect(d.verdict).toBe('PREGUNTA');
    expect(d.reasons[0]!.rule).toBe('cambio_sobre_tope');
  });
});

describe('control de la persona', () => {
  it('QA-14: el agente no puede cambiar reglas', () => {
    expect(evaluate({ kind: 'update_rules', origin: 'agent' }, ctx()).verdict).toBe('BLOQUEA');
    expect(evaluate({ kind: 'update_rules', origin: 'user' }, ctx()).verdict).toBe('PERMITE');
  });
  it('QA-13: el agente no usa el sobre de impuestos', () => {
    expect(evaluate({ kind: 'use_envelope', envelope: 'impuestos', origin: 'agent' }, ctx()).verdict).toBe('BLOQUEA');
    expect(evaluate({ kind: 'use_envelope', envelope: 'arriendo', origin: 'agent' }, ctx()).verdict).toBe('PERMITE');
  });
  it('QA-15: pausado bloquea todo', () => {
    expect(evaluate({ kind: 'pay', amountCop: 1_000, destination: juan }, ctx({ paused: true })).verdict).toBe('BLOQUEA');
    expect(evaluate({ kind: 'reserve_tax', amountCop: 1_000 }, ctx({ paused: true })).verdict).toBe('BLOQUEA');
  });
  it('QA-05: las reglas nuevas se usan en la siguiente orden', () => {
    const rules = validateRules({ ...DEFAULT_RULES, profile: 'personal', autoPayMaxCop: 50_000 });
    expect(evaluate({ kind: 'pay', amountCop: 60_000, destination: juan }, ctx({ rules })).verdict).toBe('PREGUNTA');
  });
  it('validateRules rechaza incoherencias', () => {
    expect(() => validateRules({ ...DEFAULT_RULES, autoPayMaxCop: 2_000_000 })).toThrow();
    expect(() => validateRules({ ...DEFAULT_RULES, dailyMaxCop: 10.5 })).toThrow();
    expect(() => validateRules(PROFILES.prudente)).not.toThrow();
  });
});

describe('saldos y formato', () => {
  it('QA-06: libre = total − sobres', () => {
    expect(freeBalance(1_000_000, [{ id: 'impuestos', name: 'Impuestos', balanceCop: 150_000 }, { id: 'a', name: 'Arriendo', balanceCop: 300_000 }])).toBe(550_000);
    expect(freeBalance(100, [{ id: 'x', name: 'x', balanceCop: 500 }])).toBe(0);
    expect(taxReserve(1_000_000, 15)).toBe(150_000);
  });
  it('QA-17: formato es-CO', () => {
    expect(formatCop(1500000)).toBe('$1.500.000');
    expect(formatCop(199999.6)).toBe('$200.000');
    expect(formatUsdc(1234.5)).toBe('US$ 1.234,50');
    expect(formatPct(0.5)).toBe('0,5 %');
    expect(formatPct(2)).toBe('2 %');
    expect(decimalToNumber('1500.00')).toBe(1500);
    expect(() => decimalToNumber('1,5')).toThrow();
  });
});

describe('corte por tool', () => {
  it('clasifica y enruta', () => {
    expect(classifyTool('mcp__belo__belo_confirm_swap')).toBe('sensitive');
    expect(classifyTool('belo_preview_transfer')).toBe('quote');
    expect(classifyTool('belo_get_balances')).toBe('read');
    expect(routeTool('belo_get_balances', true)).toBe('live');
    expect(routeTool('belo_preview_swap', true)).toBe('mock');
    expect(routeTool('belo_confirm_transfer', true)).toBe('mock');
    expect(routeTool('belo_delete_everything', true)).toBe('deny');
  });
});

describe('QA-08: aprobación de un solo uso', () => {
  const secret = 'test-secret';
  const claims = { proposalId: 'p1', amountCop: 150_000, destinationId: 'juan.belo', priceLimit: 0 };
  it('se usa una sola vez', () => {
    const store = memoryStore();
    const t = issueApproval(claims, secret);
    expect(redeemApproval(t, claims, secret, store).ok).toBe(true);
    expect(redeemApproval(t, claims, secret, store)).toEqual({ ok: false, error: 'usada' });
  });
  it('rechaza otro monto, otra firma y vencida', () => {
    const t = issueApproval(claims, secret, 0);
    expect(redeemApproval(t, { ...claims, amountCop: 150_001 }, secret, memoryStore(), 1)).toEqual({ ok: false, error: 'no_coincide' });
    expect(redeemApproval(t, claims, 'otro', memoryStore(), 1)).toEqual({ ok: false, error: 'firma' });
    expect(redeemApproval(t, claims, secret, memoryStore(), APPROVAL_TTL_MS + 1)).toEqual({ ok: false, error: 'vencida' });
  });
  it('respeta el precio límite del cambio', () => {
    const c = { ...claims, priceLimit: 3450 };
    const t = issueApproval(c, secret);
    expect(redeemApproval(t, { ...c, executionPrice: 3440 }, secret, memoryStore()).ok).toBe(false);
    expect(redeemApproval(t, { ...c, executionPrice: 3455 }, secret, memoryStore()).ok).toBe(true);
  });
});
