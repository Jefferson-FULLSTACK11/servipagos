/** Ingreso con Google: verifica el ID token que entrega el app y devuelve el perfil básico. */
import type { FastifyInstance } from 'fastify';
import { OAuth2Client } from 'google-auth-library';
import { HttpError } from '../domain';
import { trackLogin, trackOnboarding } from '../metrics';

const client = new OAuth2Client();

/** IDs de cliente aceptados como audiencia (el cliente Web que usa el app como serverClientId). */
function audiences(): string[] {
  return (process.env.GOOGLE_WEB_CLIENT_ID ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function verifyGoogleIdToken(idToken: string) {
  const aud = audiences();
  if (!aud.length) throw new HttpError(503, 'El ingreso con Google no está configurado todavía.');
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: aud });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'No pudimos confirmar tu cuenta de Google. Intenta otra vez.');
  }
  if (!payload?.email || payload.email_verified === false) {
    throw new HttpError(401, 'Tu cuenta de Google no tiene un correo verificado.');
  }
  return { name: payload.name ?? payload.email.split('@')[0]!, email: payload.email, picture: payload.picture };
}

export function authRoutes(f: FastifyInstance) {
  f.get('/auth/config', async () => ({ google: audiences().length > 0 }));
  f.post('/auth/google', async (req) => {
    const idToken = (req.body as { idToken?: unknown } | undefined)?.idToken;
    if (typeof idToken !== 'string' || idToken.length < 20) throw new HttpError(400, 'Falta el token de Google.');
    const profile = await verifyGoogleIdToken(idToken);
    trackLogin(profile.email);
    return profile;
  });
  /** El app avisa que terminó el onboarding. Solo suma un contador; no recibe datos personales. */
  f.post('/onboarding/complete', async () => {
    trackOnboarding();
    return { ok: true };
  });
}
