import { describe, expect, it } from 'vitest';
import { createBeloAdapter, ToolLog } from '../src/belo/adapter';
import { BeloError, BeloMock, type MockTx } from '../src/belo/mock';

const swapArgs = (amount: string) => ({ pairCode: 'USDC/COLt', type: 'SELL', quoteAmount: amount, quoteCurrency: 'USDC' });

describe('belo-mock imita el contrato del MCP', () => {
  it('preview → confirm (awaiting_approval) → confirm con waitForApproval (pending) → get_transaction (success)', async () => {
    const m = new BeloMock();
    const q = (await m.call('belo_preview_swap', swapArgs('10.00'))) as MockTx;
    expect(q.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(q).toMatchObject({ price: '3439.10', from: { currency: 'USDC', amount: '10.00' }, simulated: true });
    expect(q.debits).toEqual([{ currency: 'USDC', amount: '10.00' }]);
    expect(typeof q.expiresAt).toBe('string');
    const c1 = (await m.call('belo_confirm_swap', { transactionId: q.id })) as MockTx;
    expect(c1.status).toBe('awaiting_approval');
    const c2 = (await m.call('belo_confirm_swap', { transactionId: q.id, waitForApproval: true })) as MockTx;
    expect(c2).toMatchObject({ status: 'pending', approval: { status: 'approved' } });
    const t = (await m.call('belo_get_transaction', { transactionId: q.id })) as MockTx;
    expect(t.status).toBe('success');
    expect(m.balances()).toEqual({ usdc: 410, cop: 380_000 + 34_322 });
    // Repetir el confirm no vuelve a debitar.
    await m.call('belo_confirm_swap', { transactionId: q.id, waitForApproval: true });
    expect(m.balances().usdc).toBe(410);
  });

  it('errores insufficient_funds y upstream_unavailable', async () => {
    const m = new BeloMock();
    await expect(m.call('belo_preview_swap', swapArgs('9999.00'))).rejects.toMatchObject({ code: 'insufficient_funds' });
    await expect(m.call('belo_preview_swap', { ...swapArgs('1.00'), pairCode: 'USDC/ZZZ' })).rejects.toMatchObject({ code: 'upstream_unavailable' });
    m.failNext('upstream_unavailable');
    await expect(m.call('belo_get_balances')).rejects.toBeInstanceOf(BeloError);
    const b = (await m.call('belo_get_balances')) as { data: { currencyCode: string; available: string }[] };
    expect(b.data.map((x) => [x.currencyCode, x.available])).toEqual([['USDC', '420.00'], ['COLt', '380000']]);
  });

  it('el adaptador pasa por routeTool: lo desconocido se niega y todo va al mock sin token', async () => {
    const a = createBeloAdapter(new BeloMock());
    expect(a.mode).toBe('mock');
    await expect(a.call('belo_create_card', {})).rejects.toMatchObject({ code: 'denied' });
    const log = new ToolLog();
    await a.call('mcp__belo__belo_get_balances', {}, log);
    await a.call('belo_get_balances', {}, log);
    expect(log.names).toEqual(['belo_get_balances']);
  });

  it('el precio manipulado empeora la venta', () => {
    const m = new BeloMock();
    m.applyPriceDelta(1);
    expect(m.sellPrice()).toBe(3404.71);
    expect(m.refPrice()).toBe(3439.1);
  });
});
