/**
 * Contadores mínimos de ingreso para el portal admin (en memoria: se reinician con la instancia).
 * Nunca guarda correos: solo un hash para contar personas distintas (Ley 1581).
 */
import { createHash } from 'node:crypto';

const people = new Set<string>();
const counters = { logins: 0, onboardings: 0 };

export function trackLogin(email: string) {
  counters.logins += 1;
  people.add(createHash('sha256').update(email.trim().toLowerCase()).digest('hex'));
}

export function trackOnboarding() {
  counters.onboardings += 1;
}

export function loginMetrics() {
  return { people: people.size, logins: counters.logins, onboardings: counters.onboardings };
}

export function resetLoginMetrics() {
  people.clear();
  counters.logins = 0;
  counters.onboardings = 0;
}
