import { Inject, Injectable, Logger } from '@nestjs/common';
import * as net from 'net';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../../config/configuration';
import { AuthUser } from '../../common/auth/decorators';
import { sha256Hex } from '../../common/crypto';
import { AppException } from '../../common/errors';
import { ScopeService } from '../../common/scope/scope.service';
import { StorageService } from '../../common/storage/storage.service';
import { localDate } from '../../common/time';
import { Attachment, AttachmentStatus } from '../../database/entities';

export function sniffImage(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

/** Secure photo upload: type sniffing (not trusting the client mime), size limit, SHA-256 integrity, optional ClamAV scan. */
@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger('Attachments');
  constructor(private ds: DataSource, private storage: StorageService, private scope: ScopeService, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  async upload(user: AuthUser, file: Express.Multer.File | undefined, meta: { clientAttachmentId: string; sha256: string; capturedAt?: string; captureSource?: string }) {
    if (!file?.buffer?.length) throw new AppException('ATTACHMENT_INVALID', { reason: 'file required' });
    if (!/^[A-Za-z0-9-]{8,64}$/.test(meta.clientAttachmentId ?? '')) throw new AppException('VALIDATION_FAILED', { clientAttachmentId: 'invalid' });
    const existing = await this.ds.getRepository(Attachment).findOne({ where: { clientAttachmentId: meta.clientAttachmentId } });
    if (existing) {
      if (existing.uploadedBy !== user.id) throw new AppException('CONFLICT');
      return this.view(existing, true);
    }
    if (file.size > this.cfg.storage.maxBytes) throw new AppException('FILE_TOO_LARGE');
    const mime = sniffImage(file.buffer);
    if (!mime) throw new AppException('FILE_TYPE_NOT_ALLOWED', { allowed: ['image/jpeg', 'image/png', 'image/webp'] });
    const digest = sha256Hex(file.buffer);
    if (!meta.sha256 || digest !== meta.sha256.toLowerCase()) throw new AppException('CHECKSUM_MISMATCH', { expected: meta.sha256, actual: digest });
    const scan = await this.scan(file.buffer);
    if (scan === 'INFECTED') throw new AppException('ATTACHMENT_INVALID', { reason: 'malware detected' });
    const ext = mime.split('/')[1].replace('jpeg', 'jpg');
    const key = `oos/${localDate()}/${user.id}/${meta.clientAttachmentId}.${ext}`;
    await this.storage.put(key, file.buffer, mime);
    const a = await this.ds.getRepository(Attachment).save({
      clientAttachmentId: meta.clientAttachmentId, storageKey: key, mimeType: mime, sizeBytes: file.size, sha256: digest, clientSha256: meta.sha256.toLowerCase(),
      capturedAt: meta.capturedAt ? new Date(meta.capturedAt) : null, uploadedAt: new Date(), uploadedBy: user.id, deviceId: user.deviceId,
      status: AttachmentStatus.PENDING_LINK, scanStatus: scan, captureSource: meta.captureSource === 'CAMERA' ? 'CAMERA' : (meta.captureSource ?? 'UNKNOWN').slice(0, 20),
    });
    return this.view(a, false);
  }

  view(a: Attachment, duplicate: boolean) {
    return { id: a.id, clientAttachmentId: a.clientAttachmentId, sha256: a.sha256, sizeBytes: a.sizeBytes, mimeType: a.mimeType, uploadedAt: a.uploadedAt, status: a.status, scanStatus: a.scanStatus, duplicate };
  }

  async content(id: string, user: AuthUser) {
    const a = await this.ds.getRepository(Attachment).findOne({ where: { id } });
    if (!a) throw new AppException('NOT_FOUND');
    if (a.uploadedBy !== user.id) {
      if (!user.permissions.has('oos.view')) throw new AppException('FORBIDDEN');
      await this.scope.assertCoordinator(user, a.uploadedBy); // supervisors: own team only
    }
    if (a.status === AttachmentStatus.PURGED) throw new AppException('NOT_FOUND', { reason: 'photo removed by retention policy' });
    const buf = await this.storage.get(a.storageKey);
    const intact = sha256Hex(buf) === a.sha256;
    return { buf, mime: a.mimeType, intact, sha256: a.sha256 };
  }

  /** ClamAV clamd INSTREAM scan when CLAMAV_HOST is configured; otherwise NOT_SCANNED. */
  private scan(buf: Buffer): Promise<string> {
    if (!this.cfg.clamav.host) return Promise.resolve('NOT_SCANNED');
    return new Promise((resolve) => {
      const sock = net.createConnection({ host: this.cfg.clamav.host, port: this.cfg.clamav.port, timeout: 15000 });
      let out = '';
      sock.on('connect', () => {
        sock.write('zINSTREAM\0');
        for (let i = 0; i < buf.length; i += 64 * 1024) {
          const chunk = buf.subarray(i, i + 64 * 1024);
          const len = Buffer.alloc(4); len.writeUInt32BE(chunk.length);
          sock.write(len); sock.write(chunk);
        }
        sock.write(Buffer.alloc(4));
      });
      sock.on('data', (d) => { out += d.toString(); });
      sock.on('end', () => resolve(out.includes('FOUND') ? 'INFECTED' : out.includes('OK') ? 'CLEAN' : 'SCAN_ERROR'));
      sock.on('error', (e) => { this.logger.warn(`ClamAV unavailable: ${e.message}`); resolve('SCAN_ERROR'); });
      sock.on('timeout', () => { sock.destroy(); resolve('SCAN_ERROR'); });
    });
  }
}
