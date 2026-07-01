import { Router } from 'express';
import { z } from 'zod';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';

export const moderationRouter = Router();

const reportSchema = z.object({
  targetType: z.enum(['USER', 'POST', 'COMMENT', 'MESSAGE']),
  targetId: z.string().min(1),
  reason: z.enum(['SPAM', 'HARASSMENT', 'HATE', 'NUDITY', 'VIOLENCE', 'MISINFORMATION', 'OTHER']),
  note: z.string().trim().max(1000).optional(),
});

async function ensureTargetExists(prisma: any, targetType: string, targetId: string) {
  if (targetType === 'USER') return prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (targetType === 'POST') return prisma.post.findUnique({ where: { id: targetId }, select: { id: true } });
  if (targetType === 'COMMENT') return prisma.comment.findUnique({ where: { id: targetId }, select: { id: true } });
  if (targetType === 'MESSAGE') return prisma.directMessage.findUnique({ where: { id: targetId }, select: { id: true } });
  return null;
}

moderationRouter.post('/blocks/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const targetId = req.params.userId;
    if (targetId === req.user!.sub) throw new HttpError(400, 'Kendini engelleyemezsin.');
    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!target) throw new HttpError(404, 'Kullanıcı bulunamadı.');
    await prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId: req.user!.sub, blockedId: targetId } },
      update: {},
      create: { blockerId: req.user!.sub, blockedId: targetId },
    });
    await prisma.follow.deleteMany({
      where: { OR: [{ followerId: req.user!.sub, followingId: targetId }, { followerId: targetId, followingId: req.user!.sub }] },
    });
    res.json({ userId: targetId, blocked: true });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

moderationRouter.delete('/blocks/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.userBlock.deleteMany({ where: { blockerId: req.user!.sub, blockedId: req.params.userId } });
    res.json({ userId: req.params.userId, blocked: false });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

moderationRouter.post('/mutes/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const targetId = req.params.userId;
    if (targetId === req.user!.sub) throw new HttpError(400, 'Kendini sessize alamazsın.');
    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!target) throw new HttpError(404, 'Kullanıcı bulunamadı.');
    await prisma.userMute.upsert({
      where: { muterId_mutedId: { muterId: req.user!.sub, mutedId: targetId } },
      update: {},
      create: { muterId: req.user!.sub, mutedId: targetId },
    });
    res.json({ userId: targetId, muted: true });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

moderationRouter.delete('/mutes/:userId', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.userMute.deleteMany({ where: { muterId: req.user!.sub, mutedId: req.params.userId } });
    res.json({ userId: req.params.userId, muted: false });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

moderationRouter.post('/reports', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = reportSchema.parse(req.body);
    if (input.targetType === 'USER' && input.targetId === req.user!.sub) throw new HttpError(400, 'Kendini raporlayamazsın.');
    const target = await ensureTargetExists(prisma, input.targetType, input.targetId);
    if (!target) throw new HttpError(404, 'Raporlanacak hedef bulunamadı.');
    const report = await prisma.report.create({ data: { reporterId: req.user!.sub, targetType: input.targetType, targetId: input.targetId, reason: input.reason, note: input.note } });
    res.status(201).json({ report: { id: report.id, status: report.status, targetType: report.targetType, reason: report.reason, createdAt: report.createdAt.toISOString() } });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

moderationRouter.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const [blocks, mutes] = await Promise.all([
      prisma.userBlock.findMany({ where: { blockerId: req.user!.sub }, include: { blocked: { select: { id: true, name: true, username: true, avatarUrl: true } } } }),
      prisma.userMute.findMany({ where: { muterId: req.user!.sub }, include: { muted: { select: { id: true, name: true, username: true, avatarUrl: true } } } }),
    ]);
    res.json({ blocks: blocks.map((item: any) => item.blocked), mutes: mutes.map((item: any) => item.muted) });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});
