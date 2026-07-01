import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { createPrismaClient } from '../../plugins/prisma.js';
import { HttpError } from '../../shared/http.js';
import { AuthRequest, TokenPayload, requireAuth } from '../../shared/auth.js';
import { rateLimit, requestContext } from '../../shared/security.js';
import { enqueueEmail } from '../../jobs/email.js';

export const authRouter = Router();

authRouter.use('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'auth:login' }));
authRouter.use('/register', rateLimit({ windowMs: 60 * 60 * 1000, max: 8, keyPrefix: 'auth:register' }));
authRouter.use('/forgot-password', rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: 'auth:forgot' }));

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  emailOrUsername: z.string().trim().min(3),
  password: z.string().min(8).max(128),
});

const refreshSchema = z.object({ refreshToken: z.string().min(20) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(8), newPassword: z.string().min(8).max(128) });
const forgotPasswordSchema = z.object({ email: z.string().trim().email() });
const resetPasswordSchema = z.object({ token: z.string().min(20), password: z.string().min(8).max(128) });

const publicUserSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  bio: true,
  avatarUrl: true,
  createdAt: true,
  twoFactorEnabled: true,
} as const;

function signAccessToken(user: { id: string; username: string }, sessionId?: string) {
  return jwt.sign({ sub: user.id, username: user.username, sid: sessionId }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

function signRefreshToken(user: { id: string; username: string }, sessionId: string, familyId: string) {
  return jwt.sign({ sub: user.id, username: user.username, sid: sessionId, fid: familyId }, env.JWT_REFRESH_SECRET, { expiresIn: '30d' });
}

function serializeUser(user: Record<string, unknown>) {
  return {
    ...user,
    createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
  };
}

async function audit(action: string, userId: string | null, req: AuthRequest, metadata?: Record<string, unknown>) {
  const prisma = await createPrismaClient();
  const ctx = requestContext(req);
  await prisma.auditLog.create({ data: { userId, action: action as never, ...ctx, metadata: metadata ?? undefined } });
  await prisma.$disconnect();
}

async function issueTokenPair(user: { id: string; username: string }, req: AuthRequest, existingSessionId?: string, existingFamilyId?: string) {
  const prisma = await createPrismaClient();
  const ctx = requestContext(req);
  const session = existingSessionId
    ? await prisma.session.update({ where: { id: existingSessionId }, data: { lastSeenAt: new Date(), ...ctx } })
    : await prisma.session.create({ data: { userId: user.id, ...ctx } });
  const familyId = existingFamilyId ?? crypto.randomUUID();
  const accessToken = signAccessToken(user, session.id);
  const refreshToken = signRefreshToken(user, session.id, familyId);
  const refreshRecord = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      sessionId: session.id,
      familyId,
      tokenHash: await bcrypt.hash(refreshToken, 10),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    },
  });
  await prisma.$disconnect();
  return { accessToken, refreshToken, refreshTokenId: refreshRecord.id, sessionId: session.id };
}

authRouter.post('/register', async (req: AuthRequest, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const username = input.username.toLowerCase();
    const email = input.email.toLowerCase();
    const prisma = await createPrismaClient();
    const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { username }] } });
    if (existing) throw new HttpError(409, 'E-posta veya kullanıcı adı zaten kullanılıyor.');
    const user = await prisma.user.create({
      data: { name: input.name, username, email, passwordHash: await bcrypt.hash(input.password, 12) },
      select: publicUserSelect,
    });
    await prisma.$disconnect();
    const tokens = await issueTokenPair({ id: user.id, username: user.username }, req);
    await audit('REGISTER', user.id, req);
    await enqueueEmail({ to: email, template: 'welcome', subject: 'Orbit’e hoş geldin', payload: { userId: user.id, username } }).catch(() => undefined);
    res.status(201).json({ user: serializeUser(user), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (error) { next(error); }
});

authRouter.post('/login', async (req: AuthRequest, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const lookup = input.emailOrUsername.toLowerCase();
    const prisma = await createPrismaClient();
    const user = await prisma.user.findFirst({ where: { OR: [{ email: lookup }, { username: lookup }] }, select: { ...publicUserSelect, passwordHash: true } });
    if (!user) throw new HttpError(401, 'Giriş bilgileri hatalı.');
    const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordOk) throw new HttpError(401, 'Giriş bilgileri hatalı.');
    await prisma.$disconnect();
    const tokens = await issueTokenPair({ id: user.id, username: user.username }, req);
    await audit('LOGIN', user.id, req, { sessionId: tokens.sessionId });
    const { passwordHash: _passwordHash, ...safeUser } = user;
    res.json({ user: serializeUser(safeUser), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (error) { next(error); }
});

authRouter.post('/refresh', async (req: AuthRequest, res, next) => {
  try {
    const input = refreshSchema.parse(req.body);
    const payload = jwt.verify(input.refreshToken, env.JWT_REFRESH_SECRET) as TokenPayload & { sid?: string; fid?: string };
    if (!payload.sid || !payload.fid) throw new HttpError(401, 'Refresh token geçersiz.');
    const prisma = await createPrismaClient();
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: publicUserSelect });
    const session = await prisma.session.findUnique({ where: { id: payload.sid } });
    if (!user || !session || session.status !== 'ACTIVE') throw new HttpError(401, 'Oturum bulunamadı.');
    const activeTokens = await prisma.refreshToken.findMany({ where: { userId: user.id, sessionId: session.id, familyId: payload.fid, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, take: 5 });
    let matched: { id: string } | null = null;
    for (const stored of activeTokens) {
      if (await bcrypt.compare(input.refreshToken, stored.tokenHash)) { matched = stored; break; }
    }
    if (!matched) throw new HttpError(401, 'Refresh token geçersiz.');
    const tokens = await issueTokenPair({ id: user.id, username: user.username }, req, session.id, payload.fid);
    await prisma.refreshToken.update({ where: { id: matched.id }, data: { revokedAt: new Date(), replacedByTokenId: tokens.refreshTokenId } });
    await prisma.$disconnect();
    await audit('REFRESH_ROTATE', user.id, req, { sessionId: session.id });
    res.json({ user: serializeUser(user), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (error) { next(error); }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prisma = await createPrismaClient();
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub }, select: publicUserSelect });
    await prisma.$disconnect();
    if (!user) throw new HttpError(404, 'Kullanıcı bulunamadı.');
    res.json({ user: serializeUser(user) });
  } catch (error) { next(error); }
});

authRouter.get('/sessions', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prisma = await createPrismaClient();
    const sessions = await prisma.session.findMany({ where: { userId: req.user!.sub, status: 'ACTIVE' }, orderBy: { lastSeenAt: 'desc' }, select: { id: true, userAgent: true, ipAddress: true, lastSeenAt: true, createdAt: true } });
    await prisma.$disconnect();
    res.json({ sessions: sessions.map((s: any) => ({ ...s, current: s.id === (req.user as any)?.sid })) });
  } catch (error) { next(error); }
});

authRouter.delete('/sessions/:sessionId', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prisma = await createPrismaClient();
    const session = await prisma.session.findFirst({ where: { id: req.params.sessionId, userId: req.user!.sub } });
    if (!session) throw new HttpError(404, 'Oturum bulunamadı.');
    await prisma.session.update({ where: { id: session.id }, data: { status: 'REVOKED', revokedAt: new Date() } });
    await prisma.refreshToken.updateMany({ where: { sessionId: session.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.$disconnect();
    await audit('SESSION_REVOKE', req.user!.sub, req, { sessionId: session.id });
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.post('/logout', async (req: AuthRequest, res, next) => {
  try {
    const input = refreshSchema.safeParse(req.body);
    if (input.success) {
      const payload = jwt.verify(input.data.refreshToken, env.JWT_REFRESH_SECRET) as TokenPayload & { sid?: string };
      const prisma = await createPrismaClient();
      if (payload.sid) {
        await prisma.session.updateMany({ where: { id: payload.sid, userId: payload.sub }, data: { status: 'REVOKED', revokedAt: new Date() } });
        await prisma.refreshToken.updateMany({ where: { sessionId: payload.sid, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await prisma.$disconnect();
      await audit('LOGOUT', payload.sub, req, { sessionId: payload.sid });
    }
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.post('/logout-all', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prisma = await createPrismaClient();
    await prisma.session.updateMany({ where: { userId: req.user!.sub, status: 'ACTIVE' }, data: { status: 'REVOKED', revokedAt: new Date() } });
    await prisma.refreshToken.updateMany({ where: { userId: req.user!.sub, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.$disconnect();
    await audit('LOGOUT_ALL', req.user!.sub, req);
    res.status(204).send();
  } catch (error) { next(error); }
});

authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    const prisma = await createPrismaClient();
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { id: true, passwordHash: true } });
    if (!user || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) throw new HttpError(401, 'Mevcut şifre hatalı.');
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(input.newPassword, 12) } });
    await prisma.session.updateMany({ where: { userId: user.id, id: { not: (req.user as any).sid ?? '' } }, data: { status: 'REVOKED', revokedAt: new Date() } });
    await prisma.refreshToken.updateMany({ where: { userId: user.id, sessionId: { not: (req.user as any).sid ?? undefined }, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.$disconnect();
    await audit('PASSWORD_CHANGE', req.user!.sub, req);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

authRouter.post('/forgot-password', async (req: AuthRequest, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const prisma = await createPrismaClient();
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() }, select: { id: true } });
    let resetToken: string | null = null;
    if (user) {
      resetToken = crypto.randomBytes(32).toString('hex');
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: await bcrypt.hash(resetToken, 10), expiresAt: new Date(Date.now() + 1000 * 60 * 30) } });
      await audit('PASSWORD_RESET_REQUEST', user.id, req);
      await enqueueEmail({ to: input.email.toLowerCase(), template: 'password-reset', subject: 'Orbit şifre sıfırlama', payload: { userId: user.id } }).catch(() => undefined);
    }
    await prisma.$disconnect();
    res.json({ ok: true, devResetToken: process.env.NODE_ENV === 'production' ? undefined : resetToken });
  } catch (error) { next(error); }
});

authRouter.post('/reset-password', async (req: AuthRequest, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const prisma = await createPrismaClient();
    const candidates = await prisma.passwordResetToken.findMany({ where: { usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, take: 20 });
    let matched: { id: string; userId: string; tokenHash: string } | null = null;
    for (const candidate of candidates) {
      if (await bcrypt.compare(input.token, candidate.tokenHash)) { matched = candidate; break; }
    }
    if (!matched) throw new HttpError(400, 'Şifre sıfırlama tokenı geçersiz.');
    await prisma.user.update({ where: { id: matched.userId }, data: { passwordHash: await bcrypt.hash(input.password, 12) } });
    await prisma.passwordResetToken.update({ where: { id: matched.id }, data: { usedAt: new Date() } });
    await prisma.session.updateMany({ where: { userId: matched.userId }, data: { status: 'REVOKED', revokedAt: new Date() } });
    await prisma.refreshToken.updateMany({ where: { userId: matched.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.$disconnect();
    await audit('PASSWORD_RESET_COMPLETE', matched.userId, req);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

authRouter.get('/audit-logs', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const prisma = await createPrismaClient();
    const logs = await prisma.auditLog.findMany({ where: { userId: req.user!.sub }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, action: true, ipAddress: true, userAgent: true, createdAt: true } });
    await prisma.$disconnect();
    res.json({ logs });
  } catch (error) { next(error); }
});

authRouter.post('/2fa/prepare', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const secret = crypto.randomBytes(20).toString('base64url');
    const prisma = await createPrismaClient();
    await prisma.user.update({ where: { id: req.user!.sub }, data: { twoFactorSecretHash: await bcrypt.hash(secret, 10) } });
    await prisma.$disconnect();
    await audit('TWO_FACTOR_PREPARE', req.user!.sub, req);
    res.json({ secret, otpauthUrl: `otpauth://totp/Orbit:${req.user!.username}?secret=${secret}&issuer=Orbit` });
  } catch (error) { next(error); }
});
