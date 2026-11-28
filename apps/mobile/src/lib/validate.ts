/** QA-02: celular colombiano = 10 dígitos que empiezan por 3. */
export function validPhone(p: string) {
  return /^3\d{9}$/.test(p);
}

/** QA-03: código de prueba del demo. */
export const DEMO_CODE = '123456';

export function prettyPhone(p: string) {
  const d = p.replace(/\D/g, '');
  if (d.length !== 10) return p;
  return `+57 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

/** «Hoy», «Ayer» o fecha corta, en hora local. */
export function dayLabel(isoStr: string) {
  const d = new Date(isoStr);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return 'Hoy';
  if (same(d, y)) return 'Ayer';
  const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getMonth()];
  return `${d.getDate()} ${m}`;
}

/** 7:40 p. m. */
export function timeLabel(isoStr: string) {
  const d = new Date(isoStr);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const pm = h >= 12;
  h = h % 12 || 12;
  return `${h}:${m} ${pm ? 'p. m.' : 'a. m.'}`;
}

/** Fecha corta para listas: hora si es hoy, «Ayer» o «12 nov». */
export function whenLabel(isoStr: string | null | undefined) {
  if (!isoStr) return '';
  const day = dayLabel(isoStr);
  return day === 'Hoy' ? timeLabel(isoStr) : day;
}
