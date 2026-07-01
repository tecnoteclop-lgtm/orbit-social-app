import { Router } from 'express';
import { z } from 'zod';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';
import { cache, cacheKeys, invalidateSocialCaches } from '../../plugins/cache.js';
import { enqueueNotification } from '../../jobs/notifications.js';

export const feedRouter = Router();

const createPostSchema = z.object({
  content: z.string().trim().min(1, 'Gönderi boş olamaz.').max(500, 'Gönderi en fazla 500 karakter olabilir.'),
  mediaIds: z.array(z.string()).max(4).default([]),
});

const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Yorum boş olamaz.').max(500, 'Yorum en fazla 500 karakter olabilir.'),
});

const createQuoteSchema = z.object({
  content: z.string().trim().min(1, 'Alıntı metni boş olamaz.').max(500, 'Alıntı en fazla 500 karakter olabilir.'),
});

const updatePostSchema = z.object({
  content: z.string().trim().min(1, 'Gönderi boş olamaz.').max(500, 'Gönderi en fazla 500 karakter olabilir.'),
});

const feedQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
});

const bannedTerms = ['spamlink', 'dolandırıcılık', 'nefret', 'küfür'];

function ensureCleanContent(content: string) {
  const normalized = content.toLocaleLowerCase('tr-TR');
  const matched = bannedTerms.find(term => normalized.includes(term));
  if (matched) throw new HttpError(400, `İçerik moderasyon filtresine takıldı: ${matched}`);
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

async function assertNoBlockBetween(prisma: any, viewerId: string, targetUserId: string) {
  const block = await prisma.userBlock.findFirst({
    where: { OR: [{ blockerId: viewerId, blockedId: targetUserId }, { blockerId: targetUserId, blockedId: viewerId }] },
    select: { id: true },
  });
  if (block) throw new HttpError(403, 'Bu kullanıcıyla etkileşim engellendi.');
}


const hashtagRegex = /(^|\s)#([a-zA-Z0-9_ğüşöçıİĞÜŞÖÇ]{2,40})/g;
const mentionRegex = /(^|\s)@([a-zA-Z0-9_]{2,30})/g;

function uniqueMatches(content: string, regex: RegExp) {
  const values = new Set<string>();
  for (const match of content.matchAll(regex)) {
    if (match[2]) values.add(match[2].toLowerCase());
  }
  return [...values];
}

async function attachDiscoverySignals(prisma: any, postId: string, content: string, actorId: string, io?: any) {
  const tags = uniqueMatches(content, hashtagRegex);
  for (const tag of tags) {
    const hashtag = await prisma.hashtag.upsert({ where: { name: tag }, update: {}, create: { name: tag } });
    await prisma.postHashtag.upsert({
      where: { postId_hashtagId: { postId, hashtagId: hashtag.id } },
      update: {},
      create: { postId, hashtagId: hashtag.id },
    });
  }

  const usernames = uniqueMatches(content, mentionRegex);
  if (!usernames.length) return;
  const users = await prisma.user.findMany({ where: { username: { in: usernames, mode: 'insensitive' } }, select: { id: true } });
  for (const mentioned of users) {
    if (mentioned.id === actorId) continue;
    await prisma.mention.upsert({
      where: { postId_mentionedUserId: { postId, mentionedUserId: mentioned.id } },
      update: {},
      create: { postId, mentionedUserId: mentioned.id },
    });
    await enqueueNotification({ type: 'MENTION', recipientId: mentioned.id, actorId, postId }).catch(() => undefined);
    io?.to(`user:${mentioned.id}`).emit('notification:new', { type: 'MENTION', postId });
  }
}

const postInclude = {
  author: { select: { id: true, name: true, username: true, avatarUrl: true } },
  parent: { include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
  quoteOf: { include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
  media: { orderBy: { createdAt: 'asc' } },
  hashtags: { include: { hashtag: true } },
  _count: { select: { likes: true, comments: true, reposts: true, quotes: true, bookmarks: true } },
} as const;

type EmbeddedPost = {
  id: string;
  content: string;
  kind: string;
  createdAt: Date;
  author: { id: string; name: string; username: string; avatarUrl: string | null };
};

type PostWithCounts = EmbeddedPost & {
  updatedAt: Date;
  parent?: EmbeddedPost | null;
  quoteOf?: EmbeddedPost | null;
  viewCount: number;
  _count: { likes: number; comments: number; reposts: number; quotes: number; bookmarks: number };
  media?: { id: string; url: string; type: string; alt: string | null }[];
  hashtags?: { hashtag: { name: string } }[];
  likes?: { userId: string }[];
  bookmarks?: { userId: string }[];
};

function serializeEmbeddedPost(post?: EmbeddedPost | null) {
  if (!post) return null;
  return {
    id: post.id,
    content: post.content,
    kind: post.kind,
    createdAt: post.createdAt.toISOString(),
    author: post.author,
  };
}

function serializePost(post: PostWithCounts, viewerId?: string) {
  return {
    id: post.id,
    content: post.content,
    kind: post.kind,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    author: post.author,
    media: post.media?.map(item => ({ id: item.id, url: item.url, type: item.type, alt: item.alt })) ?? [],
    hashtags: post.hashtags?.map(item => item.hashtag.name) ?? [],
    parent: serializeEmbeddedPost(post.parent),
    quoteOf: serializeEmbeddedPost(post.quoteOf),
    counts: {
      likes: post._count.likes,
      comments: post._count.comments,
      reposts: post._count.reposts + post._count.quotes,
      bookmarks: post._count.bookmarks,
      views: post.viewCount,
    },
    viewer: {
      liked: viewerId ? Boolean(post.likes?.some(like => like.userId === viewerId)) : false,
      bookmarked: viewerId ? Boolean(post.bookmarks?.some(bookmark => bookmark.userId === viewerId)) : false,
      canEdit: viewerId ? post.author.id === viewerId && post.kind !== 'REPOST' : false,
    },
  };
}

function serializeComment(comment: {
  id: string;
  content: string;
  createdAt: Date;
  author: { id: string; name: string; username: string; avatarUrl: string | null };
}, viewerId: string) {
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: comment.author,
    viewer: { canDelete: comment.author.id === viewerId },
  };
}

feedRouter.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const query = feedQuerySchema.parse(req.query);
    const payload = await cache.getOrSet(cacheKeys.feed(req.user!.sub, query.cursor ?? 'first', query.limit), 30, async () => {
      const hiddenAuthorIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);
      const posts = await prisma.post.findMany({
        where: { kind: { in: ['ORIGINAL', 'QUOTE'] }, deletedAt: null, authorId: { notIn: hiddenAuthorIds } },
        orderBy: { createdAt: 'desc' },
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        include: {
          ...postInclude,
          likes: { where: { userId: req.user!.sub }, select: { userId: true } },
          bookmarks: { where: { userId: req.user!.sub }, select: { userId: true } },
        },
      });

      const hasMore = posts.length > query.limit;
      const page = hasMore ? posts.slice(0, query.limit) : posts;
      return {
        posts: page.map((post: PostWithCounts) => serializePost(post, req.user!.sub)),
        nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      };
    });
    res.json(payload);
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = createPostSchema.parse(req.body);
    ensureCleanContent(input.content);
    const post = await prisma.post.create({
      data: { content: input.content, authorId: req.user!.sub, media: input.mediaIds.length ? { connect: input.mediaIds.map(id => ({ id })) } : undefined },
      include: {
        ...postInclude,
        likes: { where: { userId: req.user!.sub }, select: { userId: true } },
        bookmarks: { where: { userId: req.user!.sub }, select: { userId: true } },
      },
    });
    await attachDiscoverySignals(prisma, post.id, post.content, req.user!.sub, req.app.get('io'));
    await invalidateSocialCaches(req.user!.sub);
    req.app.get('io')?.to('feed:global').emit('feed:post-created', serializePost(post, req.user!.sub));
    res.status(201).json({ post: serializePost(post, req.user!.sub) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.get('/posts/:postId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.postId },
      include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } }, bookmarks: { where: { userId: req.user!.sub }, select: { userId: true } } },
    });
    if (!post || post.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    await prisma.postView.upsert({ where: { userId_postId: { userId: req.user!.sub, postId: post.id } }, update: {}, create: { userId: req.user!.sub, postId: post.id } }).then(async () => prisma.post.update({ where: { id: post.id }, data: { viewCount: { increment: 1 } } })).catch(() => undefined);
    await assertNoBlockBetween(prisma, req.user!.sub, post.author.id);
    const mutedIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);
    if (mutedIds.includes(post.author.id)) throw new HttpError(404, 'Gönderi bulunamadı.');
    res.json({ post: serializePost(post, req.user!.sub) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});


feedRouter.patch('/posts/:postId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = updatePostSchema.parse(req.body);
    ensureCleanContent(input.content);
    const existing = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, kind: true, deletedAt: true } });
    if (!existing || existing.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    if (existing.authorId !== req.user!.sub || existing.kind === 'REPOST') throw new HttpError(403, 'Bu gönderiyi düzenleyemezsin.');
    const post = await prisma.post.update({
      where: { id: existing.id },
      data: { content: input.content },
      include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } }, bookmarks: { where: { userId: req.user!.sub }, select: { userId: true } } },
    });
    await prisma.postHashtag.deleteMany({ where: { postId: post.id } });
    await prisma.mention.deleteMany({ where: { postId: post.id } });
    await attachDiscoverySignals(prisma, post.id, post.content, req.user!.sub, req.app.get('io'));
    await invalidateSocialCaches(req.user!.sub);
    req.app.get('io')?.to('feed:global').emit('feed:post-updated', serializePost(post, req.user!.sub));
    res.json({ post: serializePost(post, req.user!.sub) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.delete('/posts/:postId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const existing = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!existing || existing.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    if (existing.authorId !== req.user!.sub) throw new HttpError(403, 'Bu gönderiyi silemezsin.');
    await prisma.post.update({ where: { id: existing.id }, data: { deletedAt: new Date(), content: '[silindi]' } });
    await invalidateSocialCaches(req.user!.sub);
    req.app.get('io')?.to('feed:global').emit('feed:post-deleted', { postId: existing.id });
    res.json({ postId: existing.id, deleted: true });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts/:postId/bookmark', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!post || post.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    await assertNoBlockBetween(prisma, req.user!.sub, post.authorId);
    await prisma.bookmark.upsert({ where: { userId_postId: { userId: req.user!.sub, postId: post.id } }, update: {}, create: { userId: req.user!.sub, postId: post.id } });
    await invalidateSocialCaches(req.user!.sub);
    const bookmarks = await prisma.bookmark.count({ where: { postId: post.id } });
    res.json({ postId: post.id, bookmarked: true, bookmarks });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.delete('/posts/:postId/bookmark', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.bookmark.deleteMany({ where: { userId: req.user!.sub, postId: req.params.postId } });
    await invalidateSocialCaches(req.user!.sub);
    const bookmarks = await prisma.bookmark.count({ where: { postId: req.params.postId } });
    res.json({ postId: req.params.postId, bookmarked: false, bookmarks });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.get('/bookmarks', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const query = feedQuerySchema.parse(req.query);
    const payload = await cache.getOrSet(cacheKeys.bookmarks(req.user!.sub, query.cursor ?? 'first', query.limit), 30, async () => {
      const hiddenAuthorIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);
      const bookmarks = await prisma.bookmark.findMany({
        where: { userId: req.user!.sub, post: { deletedAt: null, authorId: { notIn: hiddenAuthorIds } } },
        orderBy: { createdAt: 'desc' },
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        include: { post: { include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } }, bookmarks: { where: { userId: req.user!.sub }, select: { userId: true } } } } },
      });
      const hasMore = bookmarks.length > query.limit;
      const page = hasMore ? bookmarks.slice(0, query.limit) : bookmarks;
      return {
        posts: page.map((item: any) => serializePost(item.post, req.user!.sub)),
        nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      };
    });
    res.json(payload);
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts/:postId/like', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!post || post.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    await assertNoBlockBetween(prisma, req.user!.sub, post.authorId);

    await prisma.like.upsert({
      where: { userId_postId: { userId: req.user!.sub, postId: post.id } },
      update: {},
      create: { userId: req.user!.sub, postId: post.id },
    });
    await invalidateSocialCaches(req.user!.sub);

    if (post.authorId !== req.user!.sub) await enqueueNotification({ type: 'LIKE', recipientId: post.authorId, actorId: req.user!.sub, postId: post.id }).catch(() => undefined);
    if (post.authorId !== req.user!.sub) req.app.get('io')?.to(`user:${post.authorId}`).emit('notification:new', { type: 'LIKE', postId: post.id });
    const likes = await prisma.like.count({ where: { postId: post.id } });
    req.app.get('io')?.to('feed:global').emit('feed:post-liked', { postId: post.id, likes });
    res.json({ postId: post.id, liked: true, likes });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.delete('/posts/:postId/like', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.like.deleteMany({ where: { userId: req.user!.sub, postId: req.params.postId } });
    await invalidateSocialCaches(req.user!.sub);
    const likes = await prisma.like.count({ where: { postId: req.params.postId } });
    req.app.get('io')?.to('feed:global').emit('feed:post-unliked', { postId: req.params.postId, likes });
    res.json({ postId: req.params.postId, liked: false, likes });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.get('/posts/:postId/comments', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const hiddenAuthorIds = await hiddenAuthorIdsForViewer(prisma, req.user!.sub);
    const comments = await prisma.comment.findMany({
      where: { postId: req.params.postId, authorId: { notIn: hiddenAuthorIds } },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    res.json({ comments: comments.map((comment: any) => serializeComment(comment, req.user!.sub)) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts/:postId/comments', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = createCommentSchema.parse(req.body);
    ensureCleanContent(input.content);
    const post = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!post || post.deletedAt) throw new HttpError(404, 'Gönderi bulunamadı.');
    await assertNoBlockBetween(prisma, req.user!.sub, post.authorId);
    const comment = await prisma.comment.create({
      data: { content: input.content, postId: post.id, authorId: req.user!.sub },
      include: { author: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    await invalidateSocialCaches(req.user!.sub);
    if (post.authorId !== req.user!.sub) await enqueueNotification({ type: 'COMMENT', recipientId: post.authorId, actorId: req.user!.sub, postId: post.id }).catch(() => undefined);
    if (post.authorId !== req.user!.sub) req.app.get('io')?.to(`user:${post.authorId}`).emit('notification:new', { type: 'COMMENT', postId: post.id });
    const comments = await prisma.comment.count({ where: { postId: post.id } });
    req.app.get('io')?.to('feed:global').emit('feed:post-commented', { postId: post.id, comments });
    res.status(201).json({ comment: serializeComment(comment, req.user!.sub), comments });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.delete('/comments/:commentId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.commentId }, select: { id: true, authorId: true, postId: true } });
    if (!comment) throw new HttpError(404, 'Yorum bulunamadı.');
    if (comment.authorId !== req.user!.sub) throw new HttpError(403, 'Bu yorumu silemezsin.');
    await prisma.comment.delete({ where: { id: comment.id } });
    const comments = await prisma.comment.count({ where: { postId: comment.postId } });
    req.app.get('io')?.to('feed:global').emit('feed:post-comment-deleted', { postId: comment.postId, comments });
    res.json({ commentId: comment.id, postId: comment.postId, comments });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts/:postId/repost', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const source = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!source) throw new HttpError(404, 'Gönderi bulunamadı.');
    await assertNoBlockBetween(prisma, req.user!.sub, source.authorId);
    if (source.authorId === req.user!.sub) throw new HttpError(400, 'Kendi gönderini yeniden yayınlamak yerine alıntılayabilirsin.');

    const existing = await prisma.post.findFirst({ where: { kind: 'REPOST', parentId: source.id, authorId: req.user!.sub }, select: { id: true } });
    if (existing) throw new HttpError(409, 'Bu gönderi zaten yeniden yayınlandı.');

    const repost = await prisma.post.create({
      data: { content: '', kind: 'REPOST', parentId: source.id, authorId: req.user!.sub },
      include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } } },
    });
    if (source.authorId !== req.user!.sub) await enqueueNotification({ type: 'REPOST', recipientId: source.authorId, actorId: req.user!.sub, postId: source.id }).catch(() => undefined);
    if (source.authorId !== req.user!.sub) req.app.get('io')?.to(`user:${source.authorId}`).emit('notification:new', { type: 'REPOST', postId: source.id });
    const reposts = await prisma.post.count({ where: { OR: [{ parentId: source.id }, { quoteOfId: source.id }] } });
    req.app.get('io')?.to('feed:global').emit('feed:post-reposted', { postId: source.id, reposts });
    res.status(201).json({ post: serializePost(repost, req.user!.sub), sourcePostId: source.id, reposts });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

feedRouter.post('/posts/:postId/quote', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = createQuoteSchema.parse(req.body);
    ensureCleanContent(input.content);
    const source = await prisma.post.findUnique({ where: { id: req.params.postId }, select: { id: true, authorId: true, deletedAt: true } });
    if (!source) throw new HttpError(404, 'Gönderi bulunamadı.');
    await assertNoBlockBetween(prisma, req.user!.sub, source.authorId);
    const quote = await prisma.post.create({
      data: { content: input.content, kind: 'QUOTE', quoteOfId: source.id, authorId: req.user!.sub },
      include: { ...postInclude, likes: { where: { userId: req.user!.sub }, select: { userId: true } } },
    });
    await attachDiscoverySignals(prisma, quote.id, quote.content, req.user!.sub, req.app.get('io'));
    if (source.authorId !== req.user!.sub) await enqueueNotification({ type: 'REPOST', recipientId: source.authorId, actorId: req.user!.sub, postId: source.id }).catch(() => undefined);
    if (source.authorId !== req.user!.sub) req.app.get('io')?.to(`user:${source.authorId}`).emit('notification:new', { type: 'REPOST', postId: source.id });
    const reposts = await prisma.post.count({ where: { OR: [{ parentId: source.id }, { quoteOfId: source.id }] } });
    req.app.get('io')?.to('feed:global').emit('feed:post-created', serializePost(quote, req.user!.sub));
    req.app.get('io')?.to('feed:global').emit('feed:post-reposted', { postId: source.id, reposts });
    res.status(201).json({ post: serializePost(quote, req.user!.sub), sourcePostId: source.id, reposts });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
