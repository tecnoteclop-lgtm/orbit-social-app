import { Router } from 'express';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';
import { enqueueNotification } from '../../jobs/notifications.js';
import { cache, cacheKeys, invalidateSocialCaches } from '../../plugins/cache.js';

export const usersRouter = Router();

function serializeUser(user: {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  _count?: { posts: number; receivedFollows: number; sentFollows: number };
}, following = false) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    counts: user._count ? {
      posts: user._count.posts,
      followers: user._count.receivedFollows,
      following: user._count.sentFollows,
    } : undefined,
    viewer: { following },
  };
}

async function blockedOrMutedIds(prisma: any, viewerId: string) {
  const [blocks, mutes] = await Promise.all([
    prisma.userBlock.findMany({ where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] }, select: { blockerId: true, blockedId: true } }),
    prisma.userMute.findMany({ where: { muterId: viewerId }, select: { mutedId: true } }),
  ]);
  return [...new Set([
    ...blocks.map((item: any) => item.blockerId === viewerId ? item.blockedId : item.blockerId),
    ...mutes.map((item: any) => item.mutedId),
  ])];
}

async function hasBlockBetween(prisma: any, a: string, b: string) {
  return Boolean(await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }, select: { id: true } }));
}

usersRouter.get('/suggested', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const payload = await cache.getOrSet(cacheKeys.suggestedUsers(req.user!.sub), 60, async () => {
      const hiddenIds = await blockedOrMutedIds(prisma, req.user!.sub);
      const users = await prisma.user.findMany({
        where: { id: { not: req.user!.sub, notIn: hiddenIds } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: { _count: { select: { posts: true, receivedFollows: true, sentFollows: true } } },
      });
      const follows = await prisma.follow.findMany({
        where: { followerId: req.user!.sub, followingId: { in: users.map((user: any) => user.id) } },
        select: { followingId: true },
      });
      const followedIds = new Set(follows.map((follow: any) => follow.followingId));
      return { users: users.map((user: any) => serializeUser(user, followedIds.has(user.id))) };
    });
    res.json(payload);
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

usersRouter.get('/:username', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const username = req.params.username ?? '';
    const payload = await cache.getOrSet(cacheKeys.profile(req.user!.sub, username), 45, async () => {
      const user = await prisma.user.findUnique({
        where: { username },
        include: { _count: { select: { posts: true, receivedFollows: true, sentFollows: true } } },
      });
      if (!user) throw new HttpError(404, 'Kullanıcı bulunamadı.');
      if (await hasBlockBetween(prisma, req.user!.sub, user.id)) throw new HttpError(403, 'Bu profile erişemezsin.');
      const follow = await prisma.follow.findUnique({ where: { followerId_followingId: { followerId: req.user!.sub, followingId: user.id } } });
      return { user: serializeUser(user, Boolean(follow)) };
    });
    res.json(payload);
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

usersRouter.post('/:userId/follow', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    if (req.params.userId === req.user!.sub) throw new HttpError(400, 'Kendini takip edemezsin.');
    const target = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true } });
    if (!target) throw new HttpError(404, 'Kullanıcı bulunamadı.');
    if (await hasBlockBetween(prisma, req.user!.sub, target.id)) throw new HttpError(403, 'Bu kullanıcıyla etkileşim engellendi.');
    await prisma.follow.upsert({
      where: { followerId_followingId: { followerId: req.user!.sub, followingId: target.id } },
      update: {},
      create: { followerId: req.user!.sub, followingId: target.id },
    });
    await invalidateSocialCaches(req.user!.sub);
    await invalidateSocialCaches(target.id);
    await enqueueNotification({ type: 'FOLLOW', recipientId: target.id, actorId: req.user!.sub }).catch(() => undefined);
    req.app.get('io')?.to(`user:${target.id}`).emit('notification:new', { type: 'FOLLOW' });
    const followers = await prisma.follow.count({ where: { followingId: target.id } });
    res.json({ userId: target.id, following: true, followers });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

usersRouter.delete('/:userId/follow', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.follow.deleteMany({ where: { followerId: req.user!.sub, followingId: req.params.userId } });
    await invalidateSocialCaches(req.user!.sub);
    await invalidateSocialCaches(req.params.userId);
    const followers = await prisma.follow.count({ where: { followingId: req.params.userId } });
    res.json({ userId: req.params.userId, following: false, followers });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
