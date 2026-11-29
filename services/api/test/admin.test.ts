import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type App } from '../src/app';
import type { Config } from '../src/config';
import { resetLoginMetrics } from '../src/metrics';
import { maskPii } from '../src/routes/admin';

const config: Config = {
  port: 0,
  approvalSecret: 'secreto-de-prueba-solo-para-vitest',
  anthropicModel: 'claude-sonnet-5-5',
  llm: 'scripted',
  otpEmailFrom: 'test@example.com',
  store: 'memory',
  priceFeed: false,
};

let app: App;
beforeEach(async () => {
  resetLoginMetrics();
  app = await buildApp(config);
});
afterEach(async () => {
  delete process.env.ADMIN_TOKEN;
  await app.fastify.close();
});

const get = (headers: Record<string, string> = {}) => app.fastify.inject({ method: 'GET', url: '/admin/metrics', headers });

describe('portal admin', () => {
  it('sin ADMIN_TOKEN configurado responde 503', async () => {
    expect((await get({ 'x-admin-token': 'lo-que-sea' })).statusCode).toBe(503);
  });

  it('sin token o con token incorrecto responde 401', async () => {
    process.env.ADMIN_TOKEN = 'token-correcto-de-prueba';
    expect((await get()).statusCode).toBe(401);
    expect((await get({ 'x-admin-token': 'token-incorrecto' })).statusCode).toBe(401);
  });

  it('con token correcto responde 200 con KPIs y eventos', async () => {
    process.env.ADMIN_TOKEN = 'token-correcto-de-prueba';
    await app.fastify.inject({ method: 'POST', url: '/onboarding/complete' });
    await app.fastify.inject({ method: 'POST', url: '/demo/income', payload: { usdc: 100 } });
    const r = await get({ 'x-admin-token': 'token-correcto-de-prueba' });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.people.onboardingsCompleted).toBe(1);
    expect(b.proposals.total).toBeGreaterThan(0);
    const v = b.proposals.byVerdict;
    expect(v.PERMITE + v.PREGUNTA + v.BLOQUEA).toBe(b.proposals.total);
    expect(b.events.length).toBeGreaterThan(0);
    expect(b.events.length).toBeLessThanOrEqual(50);
    expect(b.events[0]).not.toHaveProperty('detail');
  });

  it('enmascara correos y celulares', () => {
    expect(maskPii('Pago a camila.rios@gmail.com al 3001234567')).toBe('Pago a c***@gmail.com al ***67');
    expect(maskPii('Pagar $50.000 a Don Jorge')).toBe('Pagar $50.000 a Don Jorge');
  });
});
