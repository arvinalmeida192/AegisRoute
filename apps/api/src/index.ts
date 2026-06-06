// =============================================================
// apps/api/src/index.ts
// AegisRoute API — SDD bootstrap entrypoint
// =============================================================

import http from 'http';

import { createApp } from './app.js';
import { assertProductionEnvironment } from './config/env.js';
import { assertFirebaseProductionConfig } from './config/firebase.js';
import { logger } from './observability/logger.js';
import { validateScoringSidecarAtStartup } from './scoring/ScoringHealthService.js';
import { validateFloodDataAtStartup } from './spatial/FloodZoneStartupValidation.js';
import { attachWebSocketServer } from './websocket/WebSocketServer.js';

const PORT = process.env['PORT'] ?? 3000;
const startWorkers = process.env['START_WORKERS'] === 'true';

async function bootstrap(): Promise<void> {
  const { hydrateSecretsFromProvider } = await import('./config/secrets/index.js');
  await hydrateSecretsFromProvider();

  assertProductionEnvironment();
  assertFirebaseProductionConfig();

  await validateFloodDataAtStartup();
  await validateScoringSidecarAtStartup();

  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);

  server.listen(PORT, () => {
    logger.info('api_started', { port: PORT });

    if (startWorkers) {
      void import('./workers/index.js').then(({ startWorkers: start }) => start());
    }
  });

  process.on('SIGTERM', () => {
    logger.info('graceful_shutdown', { signal: 'SIGTERM' });
    server.close(() => process.exit(0));
  });
}

bootstrap().catch((err) => {
  logger.error('startup_failed', { error: String(err) });
  process.exit(1);
});

export default createApp;
