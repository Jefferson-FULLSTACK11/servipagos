import type { FastifyInstance } from 'fastify';
import type { App } from '../app';

export function agentRoutes(f: FastifyInstance, app: App) {
  f.get('/health', async () => ({ ok: true, mode: app.svc.belo.mode, llm: app.runner.kind }));
  f.get('/state', async () => app.svc.state());
  f.get('/agents', async () => app.svc.agents());
  f.post('/agents', async (req) => app.svc.createAgent((req.body ?? {}) as Record<string, unknown>));
  f.get<{ Params: { id: string } }>('/agents/:id/messages', async (req) => {
    await app.svc.agent(req.params.id);
    return app.svc.store.listMessages(req.params.id);
  });
  f.post<{ Params: { id: string } }>('/agents/:id/chat', async (req) =>
    app.runner.chat(req.params.id, (req.body ?? {}) as Record<string, unknown>),
  );
}
