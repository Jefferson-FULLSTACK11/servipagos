import type { FastifyInstance } from 'fastify';
import { publicProposal } from '../domain';
import type { App } from '../app';

type Id = { Params: { id: string } };

export function proposalRoutes(f: FastifyInstance, app: App) {
  f.get<{ Querystring: { status?: string } }>('/proposals', async (req) => app.svc.proposals(req.query.status));
  f.get<Id>('/proposals/:id', async (req) => publicProposal(await app.svc.proposal(req.params.id)));
  f.post<Id>('/proposals/:id/approve', async (req) => app.svc.approve(req.params.id, (req.body ?? {}) as Record<string, unknown>));
  f.post<Id>('/proposals/:id/execute', async (req) => app.svc.execute(req.params.id, (req.body ?? {}) as Record<string, unknown>));
  f.post<Id>('/proposals/:id/reject', async (req) => app.svc.reject(req.params.id));
  f.get<Id>('/receipts/:id', async (req) => app.svc.receipt(req.params.id));
  f.get<{ Querystring: { verdict?: string } }>('/history', async (req) => app.svc.history(req.query.verdict));
}
