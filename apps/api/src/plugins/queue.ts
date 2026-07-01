import { Queue, QueueEvents, Worker, type JobsOptions, type Processor } from 'bullmq';
import { env } from '../config/env.js';

export type QueueName = 'notifications' | 'email' | 'media';

function redisConnectionOptions() {
  const url = new URL(env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    db: url.pathname ? Number(url.pathname.replace('/', '') || 0) : 0,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  };
}

const connection = redisConnectionOptions();

const defaultJobOptions: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 3000 },
  removeOnComplete: { age: 60 * 60 * 24, count: 1000 },
  removeOnFail: { age: 60 * 60 * 24 * 7, count: 3000 },
};

export const queues = {
  notifications: new Queue('orbit:notifications', { connection, defaultJobOptions }),
  email: new Queue('orbit:email', { connection, defaultJobOptions }),
  media: new Queue('orbit:media', { connection, defaultJobOptions }),
};

export const queueEvents = {
  notifications: new QueueEvents('orbit:notifications', { connection }),
  email: new QueueEvents('orbit:email', { connection }),
  media: new QueueEvents('orbit:media', { connection }),
};

export async function enqueueJob<T extends Record<string, unknown>>(queueName: QueueName, jobName: string, data: T, options?: JobsOptions) {
  return queues[queueName].add(jobName, data, options);
}

export function createWorker<T = unknown>(queueName: QueueName, processor: Processor<T, void, string>) {
  return new Worker<T, void, string>(`orbit:${queueName}`, processor, {
    connection,
    concurrency: queueName === 'media' ? 2 : 5,
  });
}

export async function getQueueHealth() {
  const entries = await Promise.all(Object.entries(queues).map(async ([name, queue]) => {
    const counts = await queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed', 'paused');
    return [name, counts];
  }));

  return Object.fromEntries(entries);
}

export async function closeQueues() {
  await Promise.all([
    ...Object.values(queueEvents).map(event => event.close()),
    ...Object.values(queues).map(queue => queue.close()),
  ]);
}
