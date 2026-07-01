import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import { env } from './config/env.js';
import { errorHandler, notFound } from './shared/http.js';
import { rateLimit } from './shared/security.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { feedRouter } from './modules/feed/feed.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { uploadRouter } from './modules/upload/upload.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { messagesRouter } from './modules/messages/messages.routes.js';
import { searchRouter } from './modules/search/search.routes.js';
import { moderationRouter } from './modules/moderation/moderation.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { jobsRouter } from './modules/jobs/jobs.routes.js';
import { cache } from './plugins/cache.js';

export function createApp() {
  const app = express();
  app.set('cache', cache);

  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(rateLimit({ windowMs: 60 * 1000, max: 180, keyPrefix: 'api:global' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use(morgan('dev'));

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/feed', feedRouter);
  app.use('/users', usersRouter);
  app.use('/upload', uploadRouter);
  app.use('/notifications', notificationsRouter);
  app.use('/messages', messagesRouter);
  app.use('/search', searchRouter);
  app.use('/moderation', moderationRouter);
  app.use('/admin', adminRouter);
  app.use('/jobs', jobsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
