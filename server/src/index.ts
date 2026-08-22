import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { TempFileService } from './services/temp-file-service.js';
import { createLogger } from './utils/logger.js';

const config = loadConfig();
const logger = createLogger(config);
const tempDirectory = join(process.cwd(), 'temp');
mkdirSync(tempDirectory, { recursive: true });

const tempFileService = new TempFileService(tempDirectory, config.uploads.tempFileTtlMs);
tempFileService.cleanupExpired().then((removed) => logger.info({ removed }, 'temp.cleanup.completed')).catch((error) =>
  logger.warn({ err: error }, 'temp.cleanup.failed'),
);

const app = createApp(config, logger);
app.listen(config.port, () => logger.info({ port: config.port }, 'server.started'));
