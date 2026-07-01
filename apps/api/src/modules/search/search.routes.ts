import { Router } from 'express';
import { z } from 'zod';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { cache, cacheKeys } from '../../plugins/cache.js';

export const searchRouter = Router();

const querySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  tag: z.string().trim().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

const userSelect = { id: true, name: true, username: true, avatarUrl: true, bio: true } as const;
const postInclude = {
  author: { select: { id: true, name: true, username: true, avatarUrl: true } },
  quoteOf: { include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
  media: { orderBy: { createdAt: 'asc' } },
  hashtags: { include: { hashtag: true } },
  likes: true,
  _count: { select: { likes: true, comments: true, reposts: true, quotes: true } },
} as const;

function serializePost(post: any, viewerId: string) {
  return {
    id: post.id,
    content: post.content,
    kind: post.kind,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    author: post.author,
    media: post.media?.map((item: any) => ({ id: item.id, url: item.url, type: item.type, alt: item.alt })) ?? [],
    hashtags: post.hashtags?.map((item: any) => item.hashtag.name) ?? [],
    parent: null,
    quoteOf: post.quoteOf ? { id: post.quoteOf.id, content: post.quoteOf.content, kind: post.quoteOf.kind, createdAt: post.quoteOf.createdAt.toISOString(), author: post.quoteOf.author } : null,
    counts: { likes: post._count.likes, comments: post._count.comments, reposts: post._count.reposts + post._count.quotes },
    viewer: { liked: Boolean(post.likes?.some((like: any) => like.userId === viewerId)) },
  };
}

function cleanTag(tag: string) {
  return tag.replace(/^#/, '').toLowerCase();
}

async function hiddenAuthorIdsForViewer(prisma: any, viewerId: string) {
  const [blocks, mutes] = await Promise.all([
    prisma.userBlock.findMany({ where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] }, select: { blockerId: true, blockedId: true } }),
    prisma.userMute.findMany({ where: { muterId: viewerId }, select: { mutedId: true } }),
  ]);
  return [...new Set([
    ...blocks.map((item: any) => item.blockerId === viewerId ? item.blockedId : item.blockerId),
    ...mutes.map((item: any) => item.mutedId),
  ])];
}

searchRouter.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const query = querySchema.parse(req.query);
    const term = query.q.replace(/^[@#]/, '');
    const hiddenIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);

    if (!term) {
      const trending = await prisma.hashtag.findMany({
        take: query.limit,
        orderBy: { posts: { _count: 'desc' } },
        include: { _count: { select: { posts: true } } },
      });
      return res.json({ users: [], posts: [], hashtags: trending.map((tag: any) => ({ name: tag.name, posts: tag._count.posts })) });
    }

    const [users, posts, hashtags] = await Promise.all([
      prisma.user.findMany({
        where: { id: { notIn: hiddenIds }, OR: [{ name: { contains: term, mode: 'insensitive' } }, { username: { contains: term, mode: 'insensitive' } }, { bio: { contains: term, mode: 'insensitive' } }] },
        take: query.limit,
        select: userSelect,
      }),
      prisma.post.findMany({
        where: { kind: { in: ['ORIGINAL', 'QUOTE'] }, authorId: { notIn: hiddenIds }, content: { contains: term, mode: 'insensitive' } },
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } } },
      }),
      prisma.hashtag.findMany({
        where: { name: { contains: term.toLowerCase(), mode: 'insensitive' } },
        take: query.limit,
        include: { _count: { select: { posts: true } } },
      }),
    ]);

    res.json({
      users: users.map((user: any) => ({ ...user, viewer: { following: false } })),
      posts: posts.map((post: any) => serializePost(post, req.user!.sub)),
      hashtags: hashtags.map((tag: any) => ({ name: tag.name, posts: tag._count.posts })),
    });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

searchRouter.get('/hashtags/trending', requireAuth, async (_req, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const payload = await cache.getOrSet(cacheKeys.trendingHashtags(12), 120, async () => {
      const hashtags = await prisma.hashtag.findMany({
        take: 12,
        orderBy: { posts: { _count: 'desc' } },
        include: { _count: { select: { posts: true } } },
      });
      return { hashtags: hashtags.map((tag: any) => ({ name: tag.name, posts: tag._count.posts })) };
    });
    res.json(payload);
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

searchRouter.get('/hashtags/:tag', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const query = querySchema.parse(req.query);
    const hiddenIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);
    const tag = cleanTag(req.params.tag ?? '');
    const hashtag = await prisma.hashtag.findUnique({ where: { name: tag }, include: { _count: { select: { posts: true } } } });
    if (!hashtag) return res.json({ hashtag: { name: tag, posts: 0 }, posts: [] });
    const links = await prisma.postHashtag.findMany({
      where: { hashtagId: hashtag.id },
      orderBy: { createdAt: 'desc' },
      take: query.limit,
      include: { post: { include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } } } } },
    });
    res.json({ hashtag: { name: hashtag.name, posts: hashtag._count.posts }, posts: links.filter((link: any) => !hiddenIds.includes(link.post.authorId)).map((link: any) => serializePost(link.post, req.user!.sub)) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
