import * as Location from 'expo-location';
import { setSettings, type Region } from '../store/settings';

export type Currency = 'COP' | 'MXN' | 'ARS' | 'BRL' | 'PEN' | 'CLP' | 'USD';

/** Países de la lista corta (el orden es el de la lista «Cambiar»). */
export const COUNTRIES: { code: string; name: string; currency: Currency }[] = [
  { code: 'CO', name: 'Colombia', currency: 'COP' },
  { code: 'MX', name: 'México', currency: 'MXN' },
  { code: 'AR', name: 'Argentina', currency: 'ARS' },
  { code: 'BR', name: 'Brasil', currency: 'BRL' },
  { code: 'PE', name: 'Perú', currency: 'PEN' },
  { code: 'CL', name: 'Chile', currency: 'CLP' },
  { code: 'EC', name: 'Ecuador', currency: 'USD' },
  { code: 'US', name: 'Estados Unidos', currency: 'USD' },
];

export const DEFAULT_REGION: Region = { country: 'CO', countryName: 'Colombia', currency: 'COP', source: 'default' };

const CURRENCY_WORD: Record<Currency, string> = {
  COP: 'pesos',
  MXN: 'pesos',
  ARS: 'pesos',
  BRL: 'reales',
  PEN: 'soles',
  CLP: 'pesos',
  USD: 'dólares',
};

const SYMBOL: Record<Currency, string> = { COP: '$', MXN: '$', ARS: '$', BRL: 'R$', PEN: 'S/', CLP: '$', USD: 'US$' };

/** Tasas DEMO fijas: cuántos COP vale 1 unidad de cada moneda. No son tasas de mercado. */
export const DEMO_COP_PER_UNIT: Record<Currency, number> = {
  COP: 1,
  USD: 4000,
  MXN: 215,
  BRL: 720,
  PEN: 1070,
  CLP: 4.3,
  ARS: 4,
};

/** Monedas sin centavos en la vida diaria. */
const NO_DECIMALS = new Set<Currency>(['COP', 'CLP', 'ARS', 'MXN']);

export function regionFor(code: string, fallbackName?: string): Region {
  const up = code.toUpperCase();
  const known = COUNTRIES.find((x) => x.code === up);
  if (known) return { country: known.code, countryName: known.name, currency: known.currency, source: 'manual' };
  return { country: up, countryName: fallbackName || up, currency: 'USD', source: 'manual' };
}

/** «Colombia · pesos (COP)» */
export function regionLabel(r: Region) {
  return `${r.countryName} · ${CURRENCY_WORD[r.currency as Currency] ?? r.currency} (${r.currency})`;
}

function group(n: number, decimals: number) {
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.');
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + (dec ? `${g},${dec}` : g);
}

/** COP → moneda local con tasa demo (USD usa el precio belo si llega). Devuelve null si la moneda es COP. */
export function copToLocal(cop: number, currency: string, usdPriceCop?: number): string | null {
  const cur = currency as Currency;
  if (cur === 'COP' || !DEMO_COP_PER_UNIT[cur]) return null;
  const rate = cur === 'USD' && usdPriceCop ? usdPriceCop : DEMO_COP_PER_UNIT[cur];
  const v = cop / rate;
  return `${SYMBOL[cur]} ${group(v, NO_DECIMALS.has(cur) ? 0 : 2)} ${cur}`;
}

/** Cajas aproximadas por si el geocoder del equipo no responde (orden: de más chico a más grande). */
const BOXES: [string, number, number, number, number][] = [
  // código, latMin, latMax, lonMin, lonMax
  ['EC', -5.0, 1.5, -81.1, -75.2],
  ['CO', -4.3, 12.5, -79.1, -66.8],
  ['PE', -18.4, -0.0, -81.4, -68.6],
  ['CL', -56.0, -17.5, -75.7, -66.4],
  ['AR', -55.1, -21.8, -73.6, -53.6],
  ['MX', 14.5, 32.8, -118.5, -86.7],
  ['US', 24.5, 49.4, -125.0, -66.9],
  ['BR', -33.8, 5.3, -74.0, -34.7],
];

function boxCountry(lat: number, lon: number) {
  return BOXES.find(([, a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d)?.[0];
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/**
 * Pide la ubicación aproximada, saca el país y lo guarda.
 * Si niega el permiso o algo falla: Colombia / COP, sin bloquear.
 */
export async function detectRegion(): Promise<{ region: Region; denied: boolean }> {
  let region: Region = DEFAULT_REGION;
  let denied = false;
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      denied = true;
    } else {
      // Primero una posición fresca («Detectar otra vez» debe ver si cambiaste de país); la última conocida es el respaldo.
      const pos =
        (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 6000).catch(() => null)) ??
        // Sin Wi-Fi/red celular (p. ej. emulador): GPS; con permiso aproximado Android lo entrega difuminado.
        (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), 8000).catch(() => null)) ??
        (await Location.getLastKnownPositionAsync());
      if (!pos) throw new Error('sin posición');
      const { latitude, longitude } = pos.coords;
      let code: string | undefined;
      let name: string | undefined;
      try {
        const [addr] = await withTimeout(Location.reverseGeocodeAsync({ latitude, longitude }), 8000);
        code = addr?.isoCountryCode ?? undefined;
        name = addr?.country ?? undefined;
      } catch {
        // Sin geocoder: se usa la caja aproximada.
      }
      code = code || boxCountry(latitude, longitude);
      if (code) region = { ...regionFor(code, name), source: 'gps' };
    }
  } catch {
    region = DEFAULT_REGION;
  }
  await setSettings({ region });
  return { region, denied };
}
