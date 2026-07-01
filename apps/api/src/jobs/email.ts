import { enqueueJob } from '../plugins/queue.js';

export type EmailJob = {
  to: string;
  template: 'password-reset' | 'welcome' | 'security-alert';
  subject: string;
  payload?: Record<string, unknown>;
};

export async function enqueueEmail(data: EmailJob) {
  return enqueueJob('email', `email.${data.template}`, data);
}
