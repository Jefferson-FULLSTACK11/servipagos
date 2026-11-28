/**
 * belo-mock: imita el contrato del MCP de belo (docs: belo_tools.md §1, §3, §5.2, §5.4).
 * - Montos como strings decimales. COLt sin decimales, USDC con 2.
 * - Previews devuelven `id` uuid, `expiresAt` y `debits`.
 * - Confirm: `awaiting_approval` → (waitForApproval) `pending` → `success` | `failed`.
 * - Errores `insufficient_funds`, `upstream_unavailable`, `quote_expired`, `not_found`, `invalid_argument`.
 * Todo va marcado `simulated: true`. Saldos y transacciones viven en memoria.
 */
import { randomBytes, randomUUID } from 'node:crypto';

export const PRICE_URL = 'https://api.belo.app/public/price';
export const FALLBACK_PRICE = { bid: 3439.1, ask: 3527.95 };
export const QUOTE_TTL_MS = 60_000;
/** Comisión simulada del cambio (sobre los pesos brutos). */
export const SWAP_FEE_PCT = 0.2;
export const PAIR = 'USDC/COLt';

export type BeloErrorCode = 'insufficient_funds' | 'upstream_unavailable' | 'quote_expired' | 'not_found' | 'invalid_argument' | 'denied';

const HINTS: Record<BeloErrorCode, string> = {
  insufficient_funds: 'Check the available balance with belo_get_balances before retrying with a smaller amount.',
  upstream_unavailable: 'belo is temporarily unavailable. This is transient — make the same call again. For a confirm, read belo_get_transaction first: it may already be in flight.',
  quote_expired: 'The quote expired. Make a new preview.',
  not_found: 'Check the id.',
  invalid_argument: 'Check the arguments.',
  denied: 'This tool is not allowed.',
};

const TEXT: Record<BeloErrorCode, string> = {
  insufficient_funds: 'Insufficient balance for this operation',
  upstream_unavailable: 'belo failed to answer.',
  quote_expired: 'The quote expired.',
  not_found: 'Not found.',
  invalid_argument: 'Invalid argument.',
  denied: 'Tool denied.',
};

export class BeloError extends Error {
  hint: string;
  constructor(public code: BeloErrorCode, detail?: string) {
    super(`belo call failed: ${detail ?? TEXT[code]}`);
    this.hint = HINTS[code];
  }
}

export type TxStatus = 'awaiting_approval' | 'pending' | 'success' | 'failed';
export type ApprovalStatus = 'awaiting' | 'approved' | 'rejected' | 'expired';

export interface Money { currency: string; amount: string }

export interface MockTx {
  id: string;
  type: 'swap' | 'transfer' | 'deposit';
  status: TxStatus | 'quoted';
  createdAt: string;
  expiresAt: string;
  pairCode?: string;
  side?: 'SELL' | 'BUY';
  price?: string;
  from?: Money;
  to?: Money;
  fee: Money;
  debits: Money[];
  address?: string;
  addressType?: string;
  recipientName?: string;
  approval?: { status: ApprovalStatus; expiresAt: string };
  failureReason?: string;
  simulated: true;
}

export interface MockContact {
  id: string;
  name: string;
  nickname?: string;
  accounts: { addressType: string; address: string; currency?: string }[];
}

const SEED_CONTACTS: Omit<MockContact, 'id'>[] = [
  { name: 'Juan Sebastián', nickname: 'Juan', accounts: [{ addressType: 'BELOTAG', address: 'juan.belo' }] },
  { name: 'Inmobiliaria Prado', nickname: 'Prado', accounts: [{ addressType: 'BELOTAG', address: 'prado.belo' }] },
  { name: 'Mamá', nickname: 'Mamá', accounts: [{ addressType: 'BELOTAG', address: 'mama.belo' }] },
];

const hex24 = () => randomBytes(12).toString('hex');
const round2 = (n: number) => Math.round(n * 100) / 100;
const usdcStr = (cents: number) => (cents / 100).toFixed(2);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function toCents(s: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new BeloError('invalid_argument', `Invalid USDC amount: ${s}`);
  const [i, d = ''] = s.split('.');
  return Number(i) * 100 + Number(d.padEnd(2, '0'));
}
function toPesos(s: string): number {
  if (!/^\d+$/.test(s)) throw new BeloError('invalid_argument', `Invalid COLt amount (0 decimals): ${s}`);
  return Number(s);
}

export interface MockOptions {
  /** Leer el precio público al arrancar y cada 60 s. Apagado en pruebas. */
  priceFeed?: boolean;
  now?: () => number;
}

export class BeloMock {
  /** USDC en centavos y COLt en pesos: enteros, nunca floats. */
  private usdcCents = 0;
  private cop = 0;
  private txs = new Map<string, MockTx>();
  private contacts: MockContact[] = [];
  private ref = { ...FALLBACK_PRICE, source: 'fallback' as 'fallback' | 'live', at: new Date(0).toISOString() };
  /** Empeoramiento manipulado del precio de venta, en % (POST /demo/price). */
  private worsenPct = 0;
  private timer?: NodeJS.Timeout;
  private failNextCode?: BeloErrorCode;
  private now: () => number;

  constructor(private opts: MockOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.reset();
  }

  reset() {
    this.usdcCents = 42_000;
    this.cop = 380_000;
    this.txs.clear();
    this.contacts = SEED_CONTACTS.map((c) => ({ ...c, id: hex24() }));
    this.worsenPct = 0;
  }

  // ---------- precio ----------
  async start() {
    if (!this.opts.priceFeed) return;
    await this.refreshPrice();
    this.timer = setInterval(() => void this.refreshPrice(), 60_000);
    this.timer.unref();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  async refreshPrice() {
    try {
      const res = await fetch(PRICE_URL, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as { pairCode: string; ask: string; bid: string }[];
      const row = rows.find((r) => r.pairCode === PAIR);
      const bid = Number(row?.bid);
      const ask = Number(row?.ask);
      if (!(bid > 1000 && ask > 1000)) throw new Error('par USDC/COLt ausente');
      this.ref = { bid: round2(bid), ask: round2(ask), source: 'live', at: new Date(this.now()).toISOString() };
    } catch (e) {
      if (this.ref.source !== 'live') this.ref = { ...FALLBACK_PRICE, source: 'fallback', at: new Date(this.now()).toISOString() };
      console.warn(`[belo-mock] precio público no disponible (${(e as Error).message}); uso ${this.ref.source === 'live' ? 'el último leído' : 'el de respaldo'}`);
    }
  }

  /** Precio de referencia (venta USDC→COLt) según la API pública. */
  refPrice() {
    return this.ref.bid;
  }
  priceInfo() {
    return { ...this.ref, worsenPct: this.worsenPct, sellPrice: this.sellPrice() };
  }
  /** Precio al que el mock vende USDC: referencia empeorada por la manipulación del demo. */
  sellPrice() {
    return round2(this.ref.bid * (1 - this.worsenPct / 100));
  }
  /** deltaPct > 0 empeora el precio para quien vende USDC (menos pesos por dólar). */
  applyPriceDelta(deltaPct: number) {
    this.worsenPct = round2(this.worsenPct + deltaPct);
  }
  /** Para pruebas y demo: la próxima llamada falla con este código. */
  failNext(code: BeloErrorCode) {
    this.failNextCode = code;
  }

  /** Simula un cobro entrante (USDC). Devuelve la transacción de depósito. */
  deposit(usdc: number): MockTx {
    const cents = Math.round(usdc * 100);
    if (!(cents > 0)) throw new BeloError('invalid_argument');
    this.usdcCents += cents;
    const at = new Date(this.now()).toISOString();
    const tx: MockTx = {
      id: randomUUID(), type: 'deposit', status: 'success', createdAt: at, expiresAt: at,
      to: { currency: 'USDC', amount: usdcStr(cents) }, fee: { currency: 'USDC', amount: '0.00' }, debits: [], simulated: true,
    };
    this.txs.set(tx.id, tx);
    return tx;
  }

  // ---------- tools ----------
  async call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    if (this.failNextCode) {
      const c = this.failNextCode;
      this.failNextCode = undefined;
      throw new BeloError(c);
    }
    const n = name.replace(/^mcp__belo__/, '');
    switch (n) {
      case 'belo_get_balances': return this.getBalances();
      case 'belo_list_contacts': return this.listContacts(args);
      case 'belo_get_contact': return this.getContact(String(args.contactId ?? ''));
      case 'belo_get_transaction': return this.getTransaction(String(args.transactionId ?? ''));
      case 'belo_list_transactions': return this.listTransactions(args);
      case 'belo_preview_swap': return this.previewSwap(args);
      case 'belo_confirm_swap':
      case 'belo_confirm_transfer': return this.confirm(n, String(args.transactionId ?? ''), args.waitForApproval === true);
      case 'belo_preview_transfer': return this.previewTransfer(args);
      default: throw new BeloError('not_found', `The mock does not implement ${n}`);
    }
  }

  private getBalances() {
    return {
      data: [
        { currencyCode: 'USDC', name: 'USD Coin', type: 'stablecoin', decimals: 2, available: usdcStr(this.usdcCents), earned: { total: '0.00', today: '0.00', month: '0.00' } },
        { currencyCode: 'COLt', name: 'Peso colombiano', type: 'fiat_token', decimals: 0, available: String(this.cop), earned: { total: '0', today: '0', month: '0' } },
      ],
      simulated: true,
    };
  }

  private listContacts(args: Record<string, unknown>) {
    const q = typeof args.search === 'string' ? norm(args.search) : '';
    const data = this.contacts.filter((c) => !q || norm(c.name).includes(q) || norm(c.nickname ?? '').includes(q) || c.accounts.some((a) => norm(a.address).includes(q)));
    return { data: data.slice(0, 30), simulated: true };
  }

  private getContact(id: string) {
    const c = this.contacts.find((x) => x.id === id);
    if (!c) throw new BeloError('not_found');
    return { ...c, simulated: true };
  }

  private getTransaction(id: string): MockTx {
    const tx = this.txs.get(id);
    if (!tx) throw new BeloError('not_found');
    // Liquidación asíncrona: lo pendiente termina en la siguiente lectura.
    if (tx.status === 'pending') this.settle(tx);
    return { ...tx };
  }

  private listTransactions(args: Record<string, unknown>) {
    const limit = Math.min(100, Math.max(1, Number(args.limit ?? 20) || 20));
    const all = [...this.txs.values()].filter((t) => t.status !== 'quoted').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { data: all.slice(0, limit), page: 1, simulated: true };
  }

  private previewSwap(args: Record<string, unknown>): MockTx {
    const pair = String(args.pairCode ?? '');
    const side = String(args.type ?? '');
    const qc = String(args.quoteCurrency ?? '');
    if (pair !== PAIR) throw new BeloError('upstream_unavailable');
    if (side !== 'SELL' || qc !== 'USDC') throw new BeloError('invalid_argument', 'The mock only quotes SELL USDC/COLt in USDC');
    const cents = toCents(String(args.quoteAmount ?? ''));
    if (cents <= 0) throw new BeloError('invalid_argument');
    if (cents > this.usdcCents) throw new BeloError('insufficient_funds');
    const price = this.sellPrice();
    const gross = Math.round((cents / 100) * price);
    const fee = Math.round((gross * SWAP_FEE_PCT) / 100);
    const tx: MockTx = {
      id: randomUUID(), type: 'swap', status: 'quoted', createdAt: new Date(this.now()).toISOString(),
      expiresAt: new Date(this.now() + QUOTE_TTL_MS).toISOString(),
      pairCode: PAIR, side: 'SELL', price: price.toFixed(2),
      from: { currency: 'USDC', amount: usdcStr(cents) }, to: { currency: 'COLt', amount: String(gross - fee) },
      fee: { currency: 'COLt', amount: String(fee) }, debits: [{ currency: 'USDC', amount: usdcStr(cents) }], simulated: true,
    };
    this.txs.set(tx.id, tx);
    return { ...tx };
  }

  private previewTransfer(args: Record<string, unknown>): MockTx {
    const address = String(args.address ?? '');
    const addressType = String(args.addressType ?? '');
    const currency = String(args.currency ?? '');
    if (!address || addressType !== 'BELOTAG' || currency !== 'COLt') {
      throw new BeloError('invalid_argument', 'The mock only sends COLt belo→belo by BELOTAG');
    }
    const pesos = toPesos(String(args.quoteAmount ?? ''));
    if (pesos <= 0) throw new BeloError('invalid_argument');
    if (pesos > this.cop) throw new BeloError('insufficient_funds');
    const contact = this.contacts.find((c) => c.accounts.some((a) => a.address === address));
    const tx: MockTx = {
      id: randomUUID(), type: 'transfer', status: 'quoted', createdAt: new Date(this.now()).toISOString(),
      expiresAt: new Date(this.now() + QUOTE_TTL_MS).toISOString(),
      address, addressType, recipientName: contact?.name ?? address, price: '1',
      from: { currency: 'COLt', amount: String(pesos) }, to: { currency: 'COLt', amount: String(pesos) },
      fee: { currency: 'COLt', amount: '0' }, debits: [{ currency: 'COLt', amount: String(pesos) }], simulated: true,
    };
    this.txs.set(tx.id, tx);
    return { ...tx };
  }

  /**
   * Cuenta propia (§3): el primer confirm deja `awaiting_approval`; el siguiente con
   * `waitForApproval: true` trae la decisión. En el mock la aprobación ya la dio la
   * persona en Servipagos (huella + token de un uso), así que queda `approved` → `pending`.
   */
  private confirm(tool: string, id: string, wait: boolean): MockTx {
    const tx = this.txs.get(id);
    if (!tx) throw new BeloError('not_found');
    const want = tool === 'belo_confirm_swap' ? 'swap' : 'transfer';
    if (tx.type !== want) throw new BeloError('invalid_argument', 'transactionId belongs to another operation');
    if (tx.status === 'quoted') {
      if (this.now() > Date.parse(tx.expiresAt)) {
        tx.status = 'failed';
        tx.failureReason = 'quote_expired';
        throw new BeloError('quote_expired');
      }
      tx.status = 'awaiting_approval';
      tx.approval = { status: 'awaiting', expiresAt: new Date(this.now() + 5 * 60_000).toISOString() };
    }
    if (wait && tx.status === 'awaiting_approval') {
      tx.approval = { status: 'approved', expiresAt: tx.approval!.expiresAt };
      this.debit(tx);
    }
    // Idempotente: repetir el confirm devuelve el estado actual sin volver a debitar.
    return { ...tx };
  }

  private debit(tx: MockTx) {
    if (tx.type === 'swap') {
      const cents = toCents(tx.from!.amount);
      if (cents > this.usdcCents) {
        tx.status = 'failed';
        tx.failureReason = 'insufficient_funds';
        return;
      }
      this.usdcCents -= cents;
    } else {
      const pesos = toPesos(tx.from!.amount);
      if (pesos > this.cop) {
        tx.status = 'failed';
        tx.failureReason = 'insufficient_funds';
        return;
      }
      this.cop -= pesos;
    }
    tx.status = 'pending';
  }

  private settle(tx: MockTx) {
    if (tx.type === 'swap') this.cop += toPesos(tx.to!.amount);
    tx.status = 'success';
  }

  hasTx(id: string) {
    return this.txs.has(id);
  }

  /** Lectura directa para el estado (sin pasar por tools). */
  balances() {
    return { usdc: this.usdcCents / 100, cop: this.cop };
  }
}
