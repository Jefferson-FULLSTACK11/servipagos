import type { FastifyInstance } from 'fastify';
import { PROFILES } from '@servipagos/guardian';
import type { App } from '../app';

type Body = Record<string, unknown>;

export function settingsRoutes(f: FastifyInstance, app: App) {
  f.get('/profiles', async () => PROFILES);
  f.put('/rules', async (req) => app.svc.putRules((req.body ?? {}) as Body));
  f.post('/pause', async (req) => app.svc.pause((req.body ?? {}) as Body));
  f.post('/demo/income', async (req) => app.svc.demoIncome((req.body ?? {}) as Body));
  f.post('/demo/price', async (req) => app.svc.demoPrice((req.body ?? {}) as Body));
  f.post('/demo/reset', async () => app.svc.demoReset());
}
