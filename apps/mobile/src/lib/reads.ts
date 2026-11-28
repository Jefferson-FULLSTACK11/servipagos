import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * No leídos (8.13): la API no los lleva. Se guarda en el equipo la última vez que se abrió cada chat
 * y se cuentan los mensajes del agente posteriores.
 */
const KEY = 'sp.reads.v1';
let cache: Record<string, string> | null = null;

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, string>;
  } catch {
    cache = {};
  }
  return cache;
}

export async function lastReads() {
  return { ...(await load()) };
}

export async function markRead(agentId: string, at = new Date().toISOString()) {
  const m = await load();
  if (m[agentId] && m[agentId]! >= at) return;
  m[agentId] = at;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // Sin almacenamiento: vive en memoria.
  }
}
