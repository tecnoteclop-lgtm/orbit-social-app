import { Router } from 'express';
import { z } from 'zod';
import { createPrismaClient } from '../../plugins/prisma.js';
import { AuthRequest, requireAuth } from '../../shared/auth.js';
import { HttpError } from '../../shared/http.js';
import { enqueueNotification } from '../../jobs/notifications.js';

export const messagesRouter = Router();

const startSchema = z.object({ userId: z.string().min(1) });
const messageSchema = z.object({ content: z.string().trim().min(1).max(2000) });

function otherParticipant(conversation: any, userId: string) {
  return conversation.participants.find((p: any) => p.userId !== userId)?.user ?? null;
}

function serializeConversation(conversation: any, userId: string) {
  const other = otherParticipant(conversation, userId);
  const lastMessage = conversation.messages?.[0] ?? null;
  return {
    id: conversation.id,
    updatedAt: conversation.updatedAt.toISOString(),
    other,
    lastMessage: lastMessage ? serializeMessage(lastMessage) : null,
  };
}

async function hasBlockBetween(prisma: any, a: string, b: string) {
  return Boolean(await prisma.userBlock.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }, select: { id: true } }));
}

function serializeMessage(message: any) {
  return {
    id: message.id,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    sender: {
      id: message.sender.id,
      name: message.sender.name,
      username: message.sender.username,
      avatarUrl: message.sender.avatarUrl,
    },
  };
}

messagesRouter.get('/conversations', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const conversations = await prisma.conversation.findMany({
      where: { participants: { some: { userId: req.user!.sub } } },
      orderBy: { updatedAt: 'desc' },
      include: {
        participants: { include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1, include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } } },
      },
    });
    res.json({ conversations: conversations.map((item: any) => serializeConversation(item, req.user!.sub)) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

messagesRouter.post('/conversations', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = startSchema.parse(req.body);
    if (input.userId === req.user!.sub) throw new HttpError(400, 'Kendinle sohbet başlatamazsın.');
    const target = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true } });
    if (!target) throw new HttpError(404, 'Kullanıcı bulunamadı.');
    if (await hasBlockBetween(prisma, req.user!.sub, target.id)) throw new HttpError(403, 'Bu kullanıcıyla DM başlatılamaz.');
    const existing = await prisma.conversation.findFirst({
      where: { AND: [{ participants: { some: { userId: req.user!.sub } } }, { participants: { some: { userId: input.userId } } }] },
      include: { participants: { include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } } }, messages: { orderBy: { createdAt: 'desc' }, take: 1, include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } } } },
    });
    const conversation = existing ?? await prisma.conversation.create({
      data: { participants: { create: [{ userId: req.user!.sub }, { userId: input.userId }] } },
      include: { participants: { include: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } } }, messages: { include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } } } },
    });
    res.status(existing ? 200 : 201).json({ conversation: serializeConversation(conversation, req.user!.sub) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

messagesRouter.get('/conversations/:conversationId/messages', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const participant = await prisma.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId: req.params.conversationId, userId: req.user!.sub } } });
    if (!participant) throw new HttpError(403, 'Bu sohbete erişemezsin.');
    const messages = await prisma.directMessage.findMany({
      where: { conversationId: req.params.conversationId },
      orderBy: { createdAt: 'asc' },
      take: 80,
      include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    await prisma.conversationParticipant.update({ where: { id: participant.id }, data: { lastReadAt: new Date() } });
    res.json({ messages: messages.map(serializeMessage) });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});

messagesRouter.post('/conversations/:conversationId/messages', requireAuth, async (req: AuthRequest, res, next) => {
  const prisma = await createPrismaClient();
  try {
    const input = messageSchema.parse(req.body);
    const conversation = await prisma.conversation.findFirst({
      where: { id: req.params.conversationId, participants: { some: { userId: req.user!.sub } } },
      include: { participants: true },
    });
    if (!conversation) throw new HttpError(403, 'Bu sohbete mesaj gönderemezsin.');
    const blocked = await prisma.userBlock.findFirst({ where: { OR: conversation.participants.filter((p: any) => p.userId !== req.user!.sub).flatMap((p: any) => [{ blockerId: req.user!.sub, blockedId: p.userId }, { blockerId: p.userId, blockedId: req.user!.sub }]) }, select: { id: true } });
    if (blocked) throw new HttpError(403, 'Bu sohbete mesaj gönderemezsin.');
    const message = await prisma.directMessage.create({
      data: { conversationId: conversation.id, senderId: req.user!.sub, content: input.content },
      include: { sender: { select: { id: true, name: true, username: true, avatarUrl: true } } },
    });
    await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
    const recipientIds = conversation.participants.map((p: any) => p.userId).filter((id: string) => id !== req.user!.sub);
    await Promise.all(recipientIds.map((recipientId: string) => enqueueNotification({ type: 'MESSAGE', recipientId, actorId: req.user!.sub }).catch(() => undefined)));
    const serialized = serializeMessage(message);
    for (const recipientId of recipientIds) req.app.get('io')?.to(`user:${recipientId}`).emit('message:new', { conversationId: conversation.id, message: serialized });
    res.status(201).json({ message: serialized });
  } catch (error) {
    next(error);
  } finally {
    await prisma.$disconnect();
  }
});
