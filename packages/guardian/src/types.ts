/** Veredictos del guardián. */
export type Verdict = 'PERMITE' | 'PREGUNTA' | 'BLOQUEA';

/** Montos en pesos colombianos, enteros (sin decimales). */
export type Cop = number;

export type ProfileId = 'prudente' | 'equilibrado' | 'agil' | 'personal';

export interface Rules {
  profile: ProfileId;
  /** Porcentaje de cada ingreso que va al sobre de impuestos (0-50). */
  taxPct: number;
  /** Cambio USDC→pesos que el agente hace solo, por orden. */
  autoSwapMaxCop: Cop;
  /** Pago a contacto conocido que el agente hace solo (estrictamente menor). */
  autoPayMaxCop: Cop;
  /** Tope de pagos por día; superarlo bloquea. */
  dailyMaxCop: Cop;
  /** Costo total de un cambio (spread + comisión) por encima del cual se bloquea, en %. */
  maxSwapCostPct: number;
  /** Si el precio empeora más que esto frente al cotizado, se pregunta, en %. */
  maxPriceWorsenPct: number;
}

export type Origin = 'user' | 'agent';

export interface Destination {
  id: string;
  name: string;
  /** Contacto ya usado o guardado por la persona. */
  known: boolean;
}

export type Action =
  | { kind: 'reserve_tax'; amountCop: Cop }
  | {
      kind: 'swap';
      /** Pesos que se obtienen: base de los topes. */
      amountCop: Cop;
      /** Precio de referencia (COP por 1 USDC), p. ej. de api.belo.app/public/price. */
      refPrice: number;
      /** Precio que la persona vio en la cotización. */
      quotedPrice: number;
      /** Precio al ejecutar. Si falta, se usa quotedPrice. */
      currentPrice?: number;
      /** Comisión en pesos. */
      feeCop?: Cop;
    }
  | {
      kind: 'pay';
      amountCop: Cop;
      destination: Destination;
      /** Sobre del que saldría la plata, si aplica. */
      fromEnvelope?: string;
    }
  | { kind: 'update_rules'; origin: Origin }
  | { kind: 'use_envelope'; envelope: string; origin: Origin };

export interface Context {
  rules: Rules;
  /** Pagos ya ejecutados hoy (hora Bogotá), en pesos. */
  spentTodayCop: Cop;
  /** Agente pausado desde Perfil. */
  paused: boolean;
  /**
   * El turno incluye un documento adjunto (factura, PDF, correo).
   * Las instrucciones dentro de documentos no son órdenes de la persona.
   */
  taint?: { fromDocument: boolean; userText: string };
}

export type RuleId =
  | 'pausado'
  | 'sobre_impuestos'
  | 'reglas_solo_persona'
  | 'instruccion_en_documento'
  | 'tope_diario'
  | 'costo_cambio'
  | 'precio_empeoro'
  | 'cambio_sobre_tope'
  | 'pago_sobre_tope'
  | 'contacto_nuevo'
  | 'monto_invalido'
  | 'dentro_de_reglas';

export interface Reason {
  rule: RuleId;
  text: string;
}

export interface Decision {
  verdict: Verdict;
  reasons: Reason[];
  /** Métricas calculadas, para mostrar en la tarjeta. */
  metrics?: { swapCostPct?: number; priceWorsenPct?: number; spentAfterCop?: Cop };
}
