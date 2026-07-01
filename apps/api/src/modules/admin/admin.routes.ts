import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';

export const adminRouter = Router();

const updateReportSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'REJECTED']),
  resolution: z.string().trim().max(1000).optional(),
});

const suspendSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

function adminEmails() {
  return env.ADMIN_EMAILS.split(',').map(item => item.trim().toLowerCase()).filter(Boolean);
}

async function requireAdmin(req: AuthRequest) {
  const prisma = await createPrismaClient();
  const user = await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { id: true, email: true, role: true, status: true } });
  await prisma.$disconnect();
  const envAdmin = user?.email && adminEmails().includes(user.email.toLowerCase());
  if (!user || user.status === 'SUSPENDED' || (user.role !== 'ADMIN' && !envAdmin)) {
    throw new HttpError(403, 'Admin yetkisi gerekli.');
  }
  return user;
}

adminRouter.use(requireAuth);
adminRouter.use(async (req: AuthRequest, _res, next) => {
  try { await requireAdmin(req); next(); } catch (error) { next(error); }
});

adminRouter.get('/summary', async (_req, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const [users, suspendedUsers, posts, reportsOpen, reportsReviewing, reportsResolved, notifications, messages] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: 'SUSPENDED' } }),
      prisma.post.count(),
      prisma.report.count({ where: { status: 'OPEN' } }),
      prisma.report.count({ where: { status: 'REVIEWING' } }),
      prisma.report.count({ where: { status: { in: ['RESOLVED', 'REJECTED'] } } }),
      prisma.notification.count(),
      prisma.directMessage.count(),
    ]);
    res.json({ summary: { users, suspendedUsers, posts, reportsOpen, reportsReviewing, reportsResolved, notifications, messages } });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

adminRouter.get('/reports', async (req, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const reports = await prisma.report.findMany({
      where: status && status !== 'ALL' ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { reporter: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    res.json({ reports: reports.map((report: any) => ({ ...report, createdAt: report.createdAt.toISOString(), updatedAt: report.updatedAt.toISOString(), reviewedAt: report.reviewedAt?.toISOString() ?? null })) });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

adminRouter.patch('/reports/:reportId', async (req, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = updateReportSchema.parse(req.body);
    const report = await prisma.report.update({
      where: { id: req.params.reportId },
      data: { status: input.status, resolution: input.resolution, reviewedAt: ['RESOLVED', 'REJECTED'].includes(input.status) ? new Date() : undefined },
      include: { reporter: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    res.json({ report: { ...report, createdAt: report.createdAt.toISOString(), updatedAt: report.updatedAt.toISOString(), reviewedAt: report.reviewedAt?.toISOString() ?? null } });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

adminRouter.get('/users', async (req, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const users = await prisma.user.findMany({
      where: q ? { OR: [{ username: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, name: true, username: true, email: true, role: true, status: true, avatarUrl: true, createdAt: true, _count: { select: { posts: true, comments: true, reports: true } } },
    });
    res.json({ users: users.map((user: any) => ({ ...user, createdAt: user.createdAt.toISOString(), counts: user._count, _count: undefined })) });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

adminRouter.patch('/users/:userId/suspension', async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    if (req.params.userId === req.user!.sub) throw new HttpError(400, 'Kendi hesabını askıya alamazsın.');
    const input = suspendSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.params.userId },
      data: { status: input.suspended ? 'SUSPENDED' : 'ACTIVE', suspendedAt: input.suspended ? new Date() : null },
      select: { id: true, name: true, username: true, email: true, role: true, status: true, avatarUrl: true, createdAt: true },
    });
    await prisma.auditLog.create({ data: { userId: req.user!.sub, action: 'SESSION_REVOKE', metadata: { adminAction: input.suspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER', targetUserId: user.id, reason: input.reason } } });
    res.json({ user: { ...user, createdAt: user.createdAt.toISOString() } });
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});

adminRouter.delete('/posts/:postId', async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    await prisma.post.delete({ where: { id: req.params.postId } });
    await prisma.auditLog.create({ data: { userId: req.user!.sub, action: 'SESSION_REVOKE', metadata: { adminAction: 'DELETE_POST', postId: req.params.postId } } });
    res.status(204).send();
  } catch (error) { next(error); } finally { await prisma.$disconnect(); }
});
