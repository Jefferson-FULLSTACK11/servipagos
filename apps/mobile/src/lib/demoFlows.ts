import { api } from '../api/client';
import { getSettings, setSettings } from '../store/settings';
import { askNotifPermission, delayNextNotification } from './notify';

/**
 * «Simular pedido de pago (10 s)»: le pide a un agente pagarle $250.000 a Laura (contacto nuevo, pasa el tope)
 * y deja la notificación programada para 10 s, para salir al escritorio y verla llegar.
 */
export async function simulatePaymentRequest(delaySec = 10) {
  if (!(await askNotifPermission())) throw new Error('Activa las notificaciones de Servipagos en Ajustes');
  if (!getSettings().notify) await setSettings({ notify: true });
  const agents = await api.agents();
  const a = agents.find((x) => /equipo/i.test(x.name)) ?? agents.find((x) => x.purpose === 'pagos') ?? agents[0];
  if (!a) throw new Error('Crea un agente primero');
  delayNextNotification(delaySec);
  const r = await api.chat(a.id, { text: 'Págale 250 mil a Laura' });
  const p = r.proposals.find((x) => x.status === 'awaiting_approval');
  if (!p) {
    delayNextNotification(0);
    throw new Error('El agente no dejó el pago en espera');
  }
  return p;
}
