import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { createSign } from 'crypto';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';

/**
 * Push dispatch through a Redis (BullMQ) queue. With FCM credentials configured, notifications are sent with
 * FCM HTTP v1 to the recipient's authorized device; otherwise they stay in-app only (development fallback).
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Push');
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private token: { value: string; exp: number } | null = null;

  constructor(@Inject(APP_CONFIG) private cfg: AppConfig, private ds: DataSource) {}

  onModuleInit() {
    if (!this.cfg.redisUrl || process.env.DISABLE_QUEUES === 'true') return;
    const url = new URL(this.cfg.redisUrl);
    const connection = { host: url.hostname, port: Number(url.port || 6379), password: url.password || undefined, maxRetriesPerRequest: null };
    this.queue = new Queue('push', { connection });
    this.worker = new Worker('push', async (job) => this.deliver(job.data.ids as string[]), { connection, concurrency: 4 });
    this.worker.on('failed', (job, err) => this.logger.warn(`push job ${job?.id} failed: ${err.message}`));
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }

  async enqueue(ids: string[]) {
    if (!ids.length) return;
    if (this.queue) await this.queue.add('send', { ids }, { attempts: 5, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 1000 });
    else await this.deliver(ids).catch((e) => this.logger.warn(e.message));
  }

  private async deliver(ids: string[]) {
    const rows: { id: string; push_token: string | null; title_ar: string; body: string | null; type: string }[] = await this.ds.query(
      `SELECT n.id, d.push_token, n.title_ar, n.body, n.type FROM notifications n
         LEFT JOIN devices d ON d.user_id = n.recipient_id AND d.status = 'AUTHORIZED'
        WHERE n.id = ANY($1::uuid[])`, [ids]);
    for (const r of rows) {
      let status = 'IN_APP_ONLY';
      if (r.push_token && this.cfg.fcm.projectId && this.cfg.fcm.serviceAccountJson) {
        status = (await this.sendFcm(r.push_token, r.title_ar, r.body ?? '', { type: r.type, notificationId: r.id })) ? 'SENT' : 'FAILED';
      }
      await this.ds.query(`UPDATE notifications SET push_status = $2::varchar, channel = CASE WHEN $2::varchar = 'SENT' THEN 'PUSH' ELSE channel END WHERE id = $1`, [r.id, status]);
    }
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.exp > Date.now() + 60_000) return this.token.value;
    const sa = JSON.parse(this.cfg.fcm.serviceAccountJson!);
    const now = Math.floor(Date.now() / 1000);
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
    });
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  private async sendFcm(token: string, title: string, body: string, data: Record<string, string>): Promise<boolean> {
    try {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${this.cfg.fcm.projectId}/messages:send`, {
        method: 'POST', headers: { authorization: `Bearer ${await this.accessToken()}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message: { token, notification: { title, body }, data } }),
      });
      return res.ok;
    } catch (e) {
      this.logger.warn(`FCM send failed: ${(e as Error).message}`);
      return false;
    }
  }
}
