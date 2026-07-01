import { enqueueJob } from '../plugins/queue.js';

export type MediaProcessingJob = {
  mediaId: string;
  url: string;
  type: string;
};

export async function enqueueMediaProcessing(data: MediaProcessingJob) {
  return enqueueJob('media', 'media.process', data, { jobId: `media:${data.mediaId}` });
}
