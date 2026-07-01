import { createPrismaClient } from '../plugins/prisma.js';
import { createWorker } from '../plugins/queue.js';
import type { CreateNotificationJob } from './notifications.js';
import type { EmailJob } from './email.js';
import type { MediaProcessingJob } from './media.js';

export function startWorkers() {
  const notificationWorker = createWorker<CreateNotificationJob>('notifications', async job => {
    const prisma = await createPrismaClient();
    try {
      await prisma.notification.create({
        data: {
          type: job.data.type,
          recipientId: job.data.recipientId,
          actorId: job.data.actorId ?? undefined,
          postId: job.data.postId ?? undefined,
        },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  const emailWorker = createWorker<EmailJob>('email', async job => {
    // v0.9.2: provider adapter placeholder. Production’da Resend/SES/SMTP bağlanacak.
    console.info(`[email:${job.name}] queued`, { to: job.data.to, subject: job.data.subject });
  });

  const mediaWorker = createWorker<MediaProcessingJob>('media', async job => {
    // v0.9.2: image/video processing hook. Production’da thumbnail/transcode/CDN job’ları burada çalışacak.
    console.info(`[media:${job.name}] queued`, { mediaId: job.data.mediaId, type: job.data.type, url: job.data.url });
  });

  for (const worker of [notificationWorker, emailWorker, mediaWorker]) {
    worker.on('failed', (job, error) => {
      console.error(`[worker:${worker.name}] job failed`, { jobId: job?.id, error: error.message });
    });
  }

  return [notificationWorker, emailWorker, mediaWorker];
}
