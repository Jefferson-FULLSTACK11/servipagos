/**
 * Puerta única hacia belo. Toda llamada pasa por `routeTool()` del guardián:
 * - `deny` lanza error;
 * - lecturas van al MCP real solo si hay `BELO_ACCESS_TOKEN` (LiveReadAdapter);
 * - cotizaciones y escrituras SIEMPRE van al mock.
 */
import { decimalToNumber, routeTool } from '@servipagos/guardian';
import type { Mode } from '../domain';
import { BeloError, BeloMock, PAIR, type MockContact, type MockTx } from './mock';

export const BELO_MCP_URL = 'https://b2b.belo.app/mcp';

/** Herramientas de belo usadas en un turno (QA-07), en orden y sin repetir. */
export class ToolLog {
  readonly names: string[] = [];
  push(name: string) {
    const n = name.replace(/^mcp__belo__/, '');
    if (!this.names.includes(n)) this.names.push(n);
  }
}

export interface ReadClient {
  call(tool: string, args: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export interface BeloAdapter {
  readonly mode: Mode;
  readonly mock: BeloMock;
  call(tool: string, args?: Record<string, unknown>, log?: ToolLog): Promise<unknown>;
  close(): Promise<void>;
}

export class RoutedBeloAdapter implements BeloAdapter {
  constructor(
    readonly mock: BeloMock,
    private live?: ReadClient,
  ) {}

  get mode(): Mode {
    return this.live ? 'live-reads' : 'mock';
  }

  async call(tool: string, args: Record<string, unknown> = {}, log?: ToolLog): Promise<unknown> {
    const route = routeTool(tool, !!this.live);
    if (route === 'deny') throw new BeloError('denied', `Tool not allowed: ${tool}`);
    log?.push(tool);
    // Las transacciones simuladas solo existen en el mock.
    const simulatedTx = tool.endsWith('belo_get_transaction') && this.mock.hasTx(String(args.transactionId ?? ''));
    if (route === 'live' && this.live && !simulatedTx) {
      try {
        return await this.live.call(tool.replace(/^mcp__belo__/, ''), args);
      } catch (e) {
        // Una lectura real caída no debe tumbar el demo: se lee del mock.
        console.warn(`[belo-live] ${tool} falló (${(e as Error).message}); leo del mock`);
      }
    }
    return this.mock.call(tool, args);
  }

  async close() {
    this.mock.stop();
    await this.live?.close();
  }
}

/**
 * Lecturas reales al MCP de belo (HTTP streamable + bearer). Solo se crea si existe
 * `BELO_ACCESS_TOKEN`, y solo recibe tools de clase `read` (lo garantiza routeTool).
 */
export class LiveReadAdapter implements ReadClient {
  private client?: import('@modelcontextprotocol/sdk/client/index.js').Client;

  constructor(
    private token: string,
    private url = BELO_MCP_URL,
  ) {}

  private async connect() {
    if (this.client) return this.client;
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
    const client = new Client({ name: 'servipagos-api', version: '0.1.0' });
    const transport = new StreamableHTTPClientTransport(new URL(this.url), {
      requestInit: { headers: { Authorization: `Bearer ${this.token}` } },
    });
    await client.connect(transport);
    this.client = client;
    return client;
  }

  async call(tool: string, args: Record<string, unknown>) {
    if (routeTool(tool, true) !== 'live') throw new BeloError('denied', `Live adapter only reads: ${tool}`);
    const client = await this.connect();
    const res = (await client.callTool({ name: tool, arguments: args })) as {
      isError?: boolean;
      structuredContent?: unknown;
      content?: { type: string; text?: string }[];
    };
    const text = (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
    if (res.isError) {
      const code = /code:\s*(\w+)/.exec(text)?.[1];
      throw new BeloError(code === 'insufficient_funds' ? 'insufficient_funds' : 'upstream_unavailable', text.split('\n')[0]);
    }
    if (res.structuredContent) return res.structuredContent;
    try {
      return JSON.parse(text);
    } catch {
      return { text };
    }
  }

  async close() {
    await this.client?.close();
  }
}

export function createBeloAdapter(mock: BeloMock, token?: string): BeloAdapter {
  return new RoutedBeloAdapter(mock, token ? new LiveReadAdapter(token) : undefined);
}

// ---------- Helpers tipados (convierten strings decimales en el borde) ----------

export async function getBalances(b: BeloAdapter, log?: ToolLog) {
  const res = (await b.call('belo_get_balances', {}, log)) as { data?: { currencyCode: string; available: string }[] };
  const find = (c: string) => res.data?.find((x) => x.currencyCode === c)?.available ?? '0';
  return { usdc: decimalToNumber(find('USDC')), cop: Math.round(decimalToNumber(find('COLt'))) };
}

export interface ContactLite { id: string; name: string; belotag?: string }

export async function listContacts(b: BeloAdapter, search?: string, log?: ToolLog): Promise<ContactLite[]> {
  const res = (await b.call('belo_list_contacts', search ? { search } : {}, log)) as { data?: MockContact[] };
  return (res.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    belotag: c.accounts?.find((a) => a.addressType === 'BELOTAG')?.address,
  }));
}

export interface SwapQuote { tx: MockTx; price: number; usdc: number; grossCop: number; netCop: number; feeCop: number }

export async function previewSwap(b: BeloAdapter, usdc: number, log?: ToolLog): Promise<SwapQuote> {
  const tx = (await b.call(
    'belo_preview_swap',
    { pairCode: PAIR, type: 'SELL', quoteAmount: usdc.toFixed(2), quoteCurrency: 'USDC' },
    log,
  )) as MockTx;
  const netCop = decimalToNumber(tx.to!.amount);
  const feeCop = decimalToNumber(tx.fee.amount);
  return { tx, price: decimalToNumber(tx.price!), usdc: decimalToNumber(tx.from!.amount), grossCop: netCop + feeCop, netCop, feeCop };
}

export async function previewTransfer(b: BeloAdapter, belotag: string, pesos: number, log?: ToolLog) {
  return (await b.call(
    'belo_preview_transfer',
    { address: belotag, addressType: 'BELOTAG', currency: 'COLt', quoteAmount: String(pesos) },
    log,
  )) as MockTx;
}

/** confirm → (awaiting_approval) confirm con waitForApproval → polling de get_transaction hasta el estado final. */
export async function confirmAndSettle(b: BeloAdapter, kind: 'swap' | 'transfer', transactionId: string, log?: ToolLog): Promise<MockTx> {
  const tool = kind === 'swap' ? 'belo_confirm_swap' : 'belo_confirm_transfer';
  let tx = (await b.call(tool, { transactionId }, log)) as MockTx;
  if (tx.status === 'awaiting_approval') tx = (await b.call(tool, { transactionId, waitForApproval: true }, log)) as MockTx;
  for (let i = 0; i < 5 && (tx.status === 'pending' || tx.status === 'awaiting_approval'); i++) {
    tx = (await b.call('belo_get_transaction', { transactionId }, log)) as MockTx;
  }
  return tx;
}
