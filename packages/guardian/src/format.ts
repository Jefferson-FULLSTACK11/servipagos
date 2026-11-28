/** QA-17: cifras es-CO. Pesos sin decimales, USDC con 2. Agrupación con punto. */
function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatCop(n: number): string {
  const r = Math.round(n);
  const sign = r < 0 ? '-' : '';
  return `${sign}$${group(String(Math.abs(r)))}`;
}

export function formatUsdc(n: number): string {
  const sign = n < 0 ? '-' : '';
  const [i, d] = Math.abs(n).toFixed(2).split('.');
  return `${sign}US$ ${group(i!)},${d}`;
}

export function formatPct(n: number): string {
  const r = Math.round(n * 100) / 100;
  const s = Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '');
  return `${s.replace('.', ',')} %`;
}

/** Convierte un string decimal de belo ("1500.00") a número; rechaza formatos sucios. */
export function decimalToNumber(s: string): number {
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Monto inválido: ${s}`);
  return Number(s);
}
