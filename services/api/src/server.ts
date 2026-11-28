import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as dotenv } from 'dotenv';

// .env de la raíz del monorepo, si existe (lo llena la persona; nunca va al repo).
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
if (existsSync(resolve(root, '.env'))) dotenv({ path: resolve(root, '.env'), quiet: true });

const { loadConfig } = await import('./config');
const { buildApp } = await import('./app');

const config = loadConfig();
const { fastify, svc, runner } = await buildApp(config, { logger: false });
await fastify.listen({ port: config.port, host: '0.0.0.0' });
console.log(`[api] escuchando en :${config.port} · belo=${svc.belo.mode} · llm=${runner.kind}${runner.kind === 'anthropic' ? ` (${config.anthropicModel})` : ''} · store=${config.store}`);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => void fastify.close().then(() => process.exit(0)));
}
