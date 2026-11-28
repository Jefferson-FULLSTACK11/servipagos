import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/domain';
import { authRoutes } from '../src/routes/auth';

function app() {
  const f = Fastify();
  f.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });
    return reply.status(500).send({ error: 'x' });
  });
  authRoutes(f);
  return f;
}

describe('ingreso con Google', () => {
  afterEach(() => {
    delete process.env.GOOGLE_WEB_CLIENT_ID;
  });

  it('sin configurar responde 503 y /auth/config dice false', async () => {
    const f = app();
    expect((await f.inject({ method: 'GET', url: '/auth/config' })).json()).toEqual({ google: false });
    const r = await f.inject({ method: 'POST', url: '/auth/google', payload: { idToken: 'x'.repeat(40) } });
    expect(r.statusCode).toBe(503);
  });

  it('sin token responde 400', async () => {
    process.env.GOOGLE_WEB_CLIENT_ID = 'demo.apps.googleusercontent.com';
    const r = await app().inject({ method: 'POST', url: '/auth/google', payload: {} });
    expect(r.statusCode).toBe(400);
  });

  it('un token falso responde 401', async () => {
    process.env.GOOGLE_WEB_CLIENT_ID = 'demo.apps.googleusercontent.com';
    const r = await app().inject({ method: 'POST', url: '/auth/google', payload: { idToken: 'eyJhbGciOiJSUzI1NiJ9.e30.' + 'x'.repeat(40) } });
    expect(r.statusCode).toBe(401);
  });
});
