import { Router } from 'express';
import { getQueueHealth } from '../../plugins/queue.js';
import { requireAuth, type AuthRequest } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';
import { createPrismaClient } from '../../plugins/prisma.js';

export const jobsRouter = Router();

async function requireAdminUser(userId: string) {
  const prisma = await createPrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role !== 'ADMIN') throw new HttpError(403, 'Bu işlem için admin yetkisi gerekli.');
  } finally {
    await prisma.$disconnect();
  }
}

jobsRouter.get('/health', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await requireAdminUser(req.user!.sub);
    const queues = await getQueueHealth();
    res.json({ queues });
  } catch (error) {
    next(error);
  }
});
