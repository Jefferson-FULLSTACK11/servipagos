/** Corte por nombre de tool del MCP de belo: sus scopes no separan cotizar de ejecutar. */
export type ToolClass = 'read' | 'quote' | 'sensitive' | 'unknown';

const SENSITIVE = new Set([
  'belo_confirm_swap',
  'belo_confirm_transfer',
  'belo_confirm_pix_payout',
  'belo_accept_pix_payout_terms',
]);
const QUOTE = new Set(['belo_preview_swap', 'belo_preview_transfer', 'belo_preview_pix_payout']);
const READ = new Set([
  'belo_get_balances',
  'belo_get_transaction',
  'belo_list_transactions',
  'belo_get_transfer_networks',
  'belo_get_deposit_addresses',
  'belo_list_contacts',
  'belo_get_contact',
  'belo_list_vaults',
  'belo_get_vault',
  'belo_get_pix_payout_price',
  'belo_find_pix_recipient',
]);

export function classifyTool(name: string): ToolClass {
  const n = name.replace(/^mcp__belo__/, '');
  if (SENSITIVE.has(n)) return 'sensitive';
  if (QUOTE.has(n)) return 'quote';
  if (READ.has(n)) return 'read';
  return 'unknown';
}

/** MVP: lecturas al MCP real si está conectado; cotizar y ejecutar SIEMPRE al mock. Lo desconocido se niega. */
export function routeTool(name: string, liveReads: boolean): 'live' | 'mock' | 'deny' {
  const c = classifyTool(name);
  if (c === 'unknown') return 'deny';
  if (c === 'read') return liveReads ? 'live' : 'mock';
  return 'mock';
}
