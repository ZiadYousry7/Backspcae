import { Inject, Injectable } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Readable } from 'stream';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { openBlob, sealBlob } from './blob-crypto';

/** Object storage abstraction: local disk for development, S3-compatible (AWS S3, Cloudflare R2, MinIO, …) for staging & production. */
@Injectable()
export class StorageService {
  private s3: S3Client | null = null;
  constructor(@Inject(APP_CONFIG) private cfg: AppConfig) {
    if (cfg.storage.driver === 's3') {
      this.s3 = new S3Client({
        region: cfg.storage.region, endpoint: cfg.storage.endpoint, forcePathStyle: cfg.storage.forcePathStyle,
        credentials: cfg.storage.accessKeyId ? { accessKeyId: cfg.storage.accessKeyId, secretAccessKey: cfg.storage.secretAccessKey! } : undefined,
      });
    }
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.cfg.storage.bucket, Key: key, Body: body, ContentType: contentType, ServerSideEncryption: 'AES256' }));
      return;
    }
    const file = this.localPath(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, sealBlob(this.cfg.dataEncryptionKey, key, body), { flag: 'wx', mode: 0o600 });
  }

  async get(key: string): Promise<Buffer> {
    if (this.s3) {
      const out = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.storage.bucket, Key: key }));
      const chunks: Buffer[] = [];
      for await (const c of out.Body as Readable) chunks.push(Buffer.from(c));
      return Buffer.concat(chunks);
    }
    return openBlob(this.cfg.dataEncryptionKey, key, await fs.readFile(this.localPath(key)));
  }

  /** Used only by the retention job (privacy policy); never by user actions. */
  async delete(key: string): Promise<void> {
    if (this.s3) { await this.s3.send(new DeleteObjectCommand({ Bucket: this.cfg.storage.bucket, Key: key })); return; }
    await fs.rm(this.localPath(key), { force: true });
  }

  private localPath(key: string) {
    const base = path.resolve(this.cfg.storage.localPath);
    const p = path.resolve(base, key);
    if (!p.startsWith(base + path.sep)) throw new Error('Invalid storage key');
    return p;
  }
}
