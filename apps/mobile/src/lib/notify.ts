import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatCop } from '@servipagos/guardian';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import type { Proposal } from '../api/types';
import { getSettings, isLoaded, loadSettings } from '../store/settings';
import { expiresAt } from './proposal';

/**
 * 8.18 Notificación para aprobar: cada propuesta PREGUNTA (`awaiting_approval`) dispara una
 * notificación LOCAL en un canal de importancia ALTA (heads-up), con dos acciones:
 * «Aprobar» abre el app en la hoja 8.19; «Rechazar» NO abre el app y llama
 * POST /proposals/:id/reject en segundo plano. Si nadie responde, la propuesta vence a los 10 min.
 */
export const CHANNEL = 'aprobar';
export const CATEGORY = 'aprobar_pago';
export const ACTION_APPROVE = 'aprobar';
export const ACTION_REJECT = 'rechazar';
const TASK = 'sp-notif-acciones';
const SEEN_KEY = 'sp.notified.v1';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let setupDone: Promise<void> | null = null;

/** Canal ALTO + categoría con «Aprobar» / «Rechazar». Idempotente. */
export function setupNotifications() {
  if (!setupDone)
    setupDone = (async () => {
      try {
        if (Platform.OS === 'android')
          await Notifications.setNotificationChannelAsync(CHANNEL, {
            name: 'Pagos por aprobar',
            description: 'Tu agente te pregunta antes de pagar algo importante',
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 150, 250],
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
            enableVibrate: true,
            showBadge: true,
          });
        await Notifications.setNotificationCategoryAsync(CATEGORY, [
          { identifier: ACTION_APPROVE, buttonTitle: 'Aprobar', options: { opensAppToForeground: true } },
          { identifier: ACTION_REJECT, buttonTitle: 'Rechazar', options: { opensAppToForeground: false, isDestructive: true } },
        ]);
      } catch {
        // Sin notificaciones: el pedido igual aparece en el chat y en Inicio.
      }
    })();
  return setupDone;
}

/** Pide el permiso de Android 13+ (POST_NOTIFICATIONS). true si quedó concedido. */
export async function askNotifPermission(): Promise<boolean> {
  try {
    await setupNotifications();
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
      if (r === PermissionsAndroid.RESULTS.GRANTED) return true;
    }
    const r = await Notifications.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

const SHORT: Record<string, string> = {
  contacto_nuevo: 'contacto nuevo',
  pago_sobre_tope: 'pasa tu tope',
  cambio_sobre_tope: 'pasa tu tope',
  precio_empeoro: 'el precio cambió',
  costo_cambio: 'costo alto',
};

function reasonsShort(p: Proposal) {
  const out: string[] = [];
  for (const r of p.decision.reasons) {
    const s = SHORT[r.rule];
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export function notifContent(p: Proposal, agentName?: string) {
  const title = `¿${p.title.replace(/^./, (ch) => ch.toUpperCase())}?`;
  const fee = p.quote?.feeCop ?? 0;
  const body = [agentName || 'Tu agente', ...reasonsShort(p), `costo ${formatCop(fee)}`].join(' · ');
  return { title, body };
}

let seen: Set<string> | null = null;
async function seenSet() {
  if (seen) return seen;
  try {
    seen = new Set(JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) || '[]') as string[]);
  } catch {
    seen = new Set();
  }
  return seen;
}

/** Retraso de la próxima notificación (botón «Simular pedido de pago (10 s)» de Perfil › Demo); -1 = no avisar. */
let nextDelaySec = 0;
export function delayNextNotification(sec: number) {
  nextDelaySec = sec;
}

/** Programa la notificación de cada propuesta abierta que aún no se avisó. */
export async function notifyAwaiting(proposals: Proposal[], agentNames: Record<string, string> = {}) {
  const fresh = proposals.filter((p) => p.status === 'awaiting_approval' && expiresAt(p) > Date.now());
  if (!fresh.length) return;
  if (getSettings().notify === false) return;
  const s = await seenSet();
  const todo = fresh.filter((p) => !s.has(p.id));
  if (!todo.length) return;
  await setupNotifications();
  const perm = await Notifications.getPermissionsAsync().catch(() => null);
  if (!perm?.granted) return;
  const delay = nextDelaySec;
  nextDelaySec = 0;
  for (const p of todo) {
    s.add(p.id);
    if (delay < 0) continue;
    const { title, body } = notifContent(p, agentNames[p.agentId]);
    void scheduleReminder(p, agentNames[p.agentId], delay + REMIND_SEC);
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `aprobar-${p.id}`,
        content: {
          title,
          body,
          categoryIdentifier: CATEGORY,
          data: { proposalId: p.id, agentId: p.agentId, url: `/aprobar/${p.id}` },
          priority: Notifications.AndroidNotificationPriority.MAX,
          color: '#0E8A4F',
          sticky: false,
          autoDismiss: true,
        },
        trigger: delay > 0 ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delay, channelId: CHANNEL } : { channelId: CHANNEL },
      });
    } catch {
      // Si no se puede programar, el pedido igual está en el chat.
    }
  }
  try {
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-200)));
  } catch {
    // Sin almacenamiento: solo se pierde el registro de avisados.
  }
}

/** Recordatorio: si la aprobación sigue sin respuesta ~1 h después, se avisa otra vez. */
const REMIND_SEC = 60 * 60;

export async function scheduleReminder(p: Proposal, agentName: string | undefined, seconds: number) {
  try {
    await setupNotifications();
    await Notifications.scheduleNotificationAsync({
      identifier: `recordar-${p.id}`,
      content: {
        title: 'Servipagos · Recordatorio',
        body: `${agentName || 'Tu agente'} sigue esperando: ¿${p.title}? · el precio se actualiza al aprobar`,
        data: { proposalId: p.id, agentId: p.agentId, url: `/aprobar/${p.id}`, reminder: true },
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: '#0E8A4F',
        autoDismiss: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)), channelId: CHANNEL },
    });
  } catch {
    // Sin recordatorio: el pedido sigue en el chat y en Agentes.
  }
}

/** Quita la notificación y el recordatorio de una propuesta (ya se aprobó, rechazó o se volvió a proponer). */
export function dismissFor(proposalId: string) {
  for (const k of [`aprobar-${proposalId}`, `recordar-${proposalId}`]) {
    void Notifications.dismissNotificationAsync(k).catch(() => {});
    void Notifications.cancelScheduledNotificationAsync(k).catch(() => {});
  }
}

const rejected = new Set<string>();

/** «Rechazar» sin abrir el app: llama la API directamente (el app puede estar en segundo plano). */
export async function rejectInBackground(proposalId: string) {
  if (rejected.has(proposalId)) return;
  rejected.add(proposalId);
  dismissFor(proposalId);
  try {
    if (!isLoaded()) await loadSettings();
    const base = getSettings().apiUrl.replace(/\/+$/, '');
    if (base.toLowerCase() === 'fake') {
      const { fakeApi } = await import('../api/fake');
      await fakeApi.reject(proposalId);
      return;
    }
    await fetch(`${base}/proposals/${proposalId}/reject`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demo-user': 'camila' },
      body: '{}',
    });
  } catch {
    // Si falla, la propuesta vence sola a los 10 min: no se paga.
  }
}

/** El payload de la tarea varía según la versión: se busca el id de la propuesta en todo el objeto. */
function findProposalId(x: unknown): string | undefined {
  const m = JSON.stringify(x ?? null).match(/pr_[a-z0-9]+/i);
  return m?.[0];
}

/** Tarea de fondo: en Android corre al tocar una acción que no abre el app. */
TaskManager.defineTask(TASK, async ({ data }) => {
  const raw = JSON.stringify(data ?? null);
  if (!raw.includes(ACTION_REJECT)) return;
  const id = findProposalId(data);
  if (id) await rejectInBackground(id);
});
void Notifications.registerTaskAsync(TASK).catch(() => {});
void setupNotifications();
