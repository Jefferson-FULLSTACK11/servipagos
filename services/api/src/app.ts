/** Arma la app Fastify. Sin efectos de red salvo el precio público (si `priceFeed`). */
import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { AgentRunner } from './agent';
import { createBeloAdapter } from './belo/adapter';
import { BeloError, BeloMock } from './belo/mock';
import type { Config } from './config';
import { HttpError } from './domain';
import { adminRoutes } from './routes/admin';
import { agentRoutes } from './routes/agents';
import { authRoutes } from './routes/auth';
import { proposalRoutes } from './routes/proposals';
import { settingsRoutes } from './routes/settings';
import { Servipagos } from './service';
import { createStore, type Store } from './store';

export interface App {
  fastify: FastifyInstance;
  svc: Servipagos;
  runner: AgentRunner;
}

export async function buildApp(config: Config, deps: { store?: Store; logger?: boolean } = {}): Promise<App> {
  const mock = new BeloMock({ priceFeed: config.priceFeed });
  await mock.start();
  const belo = createBeloAdapter(mock, config.beloAccessToken);
  const store = deps.store ?? (await createStore(config.store));
  const svc = new Servipagos(store, belo, config);
  await svc.init();
  const runner = new AgentRunner(svc, { apiKey: config.anthropicApiKey, model: config.anthropicModel, force: config.llm });

  const fastify = Fastify({ logger: deps.logger ?? false, bodyLimit: 1_000_000 });
  await fastify.register(cors, { origin: true, methods: ['GET', 'POST', 'PUT', 'OPTIONS'] });

  fastify.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });
    if (err instanceof BeloError) {
      const msg = err.code === 'insufficient_funds' ? 'No alcanza el saldo. No se movió plata.' : 'belo no respondió. No se movió plata; intenta en un momento.';
      return reply.status(err.code === 'insufficient_funds' ? 409 : 502).send({ error: msg });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: 'La solicitud no es válida.' });
    console.error(err);
    return reply.status(500).send({ error: 'Algo falló de nuestro lado. Intenta otra vez.' });
  });
  fastify.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: 'No encontré esa ruta.' }));

  const app: App = { fastify, svc, runner };
  agentRoutes(fastify, app);
  proposalRoutes(fastify, app);
  settingsRoutes(fastify, app);
  authRoutes(fastify);
  adminRoutes(fastify, app);
  fastify.addHook('onClose', async () => belo.close());
  return app;
}
