import { formatCop } from '@servipagos/guardian';
import type { Rules } from '../api/types';

/**
 * Pagos programados de DEMO (datos ficticios). La API no tiene calendario: viven en el app,
 * con fechas relativas a hoy. El pago de «hoy» sale de la propuesta pendiente real.
 */
export interface ScheduledPay {
  id: string;
  inDays: number;
  title: string;
  to: string;
  amountCop: number;
  known: boolean;
  agentId: string;
}

export const DEMO_SCHEDULED: ScheduledPay[] = [
  { id: 'arriendo', inDays: 2, title: 'Arriendo', to: 'Inmobiliaria Prado', amountCop: 1_400_000, known: true, agentId: 'pagos' },
  { id: 'internet', inDays: 7, title: 'Internet', to: 'Nube Andina', amountCop: 95_000, known: true, agentId: 'pagos' },
];

/** Lo que hará el guardián con ese pago según las reglas vigentes. */
export function ruleFor(s: { amountCop: number; known: boolean }, rules?: Rules): { solo: boolean; text: string } {
  const max = rules?.autoPayMaxCop ?? 200_000;
  const daily = rules?.dailyMaxCop ?? 1_500_000;
  if (s.amountCop > daily) return { solo: false, text: `Pasa tu tope diario de ${formatCop(daily)}: no lo paga sin ti` };
  if (!s.known) return { solo: false, text: 'Contacto nuevo: te pregunta antes de pagar' };
  if (s.amountCop >= max) return { solo: false, text: `Pasa tu tope de ${formatCop(max)}: te pregunta antes de pagar` };
  return { solo: true, text: `Contacto conocido y menos de ${formatCop(max)}: lo paga solo` };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

export function dayChip(inDays: number) {
  const d = new Date();
  d.setDate(d.getDate() + inDays);
  return { top: inDays === 0 ? 'Hoy' : inDays === 1 ? 'Mañana' : DAYS[d.getDay()]!, date: `${d.getDate()} ${MONTHS[d.getMonth()]}` };
}
