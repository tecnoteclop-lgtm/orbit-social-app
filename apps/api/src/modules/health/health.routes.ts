import { Router } from 'express';
import { cache } from '../../plugins/cache.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'orbit-api', cache: cache.stats() });
});

healthRouter.get('/ready', (_req, res) => {
  res.json({ status: 'ready', service: 'orbit-api', cache: cache.stats() });
});
