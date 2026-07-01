import { enqueueJob } from '../plugins/queue.js';

export type CreateNotificationJob = {
  type: 'LIKE' | 'COMMENT' | 'FOLLOW' | 'REPOST' | 'MENTION' | 'MESSAGE';
  recipientId: string;
  actorId?: string | null;
  postId?: string | null;
};

export async function enqueueNotification(data: CreateNotificationJob) {
  if (data.actorId && data.actorId === data.recipientId) return null;
  return enqueueJob('notifications', 'notification.create', data, {
    jobId: `notification:${data.type}:${data.recipientId}:${data.actorId ?? 'system'}:${data.postId ?? 'none'}:${Date.now()}`,
  });
}
