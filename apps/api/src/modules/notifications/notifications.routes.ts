import { Router } from 'express';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';

export const notificationsRouter = Router();

function serialize(notification: any) {
  return {
    id: notification.id,
    type: notification.type,
    postId: notification.postId,
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
    actor: notification.actor ? {
      id: notification.actor.id,
      name: notification.actor.name,
      username: notification.actor.username,
      avatarUrl: notification.actor.avatarUrl,
    } : null,
  };
}

notificationsRouter.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const notifications = await prisma.notification.findMany({
      where: { recipientId: req.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: { actor: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    const unread = await prisma.notification.count({ where: { recipientId: req.user!.sub, readAt: null } });
    res.json({ notifications: notifications.map(serialize), unread });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

notificationsRouter.post('/read-all', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.notification.updateMany({ where: { recipientId: req.user!.sub, readAt: null }, data: { readAt: new Date() } });
    res.json({ ok: true, unread: 0 });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
