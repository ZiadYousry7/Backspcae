import { Inject, Injectable, Logger } from '@nestjs/common';
import { createSign } from 'crypto';
import { APP_CONFIG, AppConfig } from '../../config/configuration';

export type IntegrityVerdict = 'PASS' | 'FAIL' | 'UNVERIFIED';

/**
 * Device integrity verification.
 *  - Android: Google Play Integrity (decodeIntegrityToken) when PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON is set.
 *  - iOS: Apple App Attest requires attestation-object (CBOR / certificate chain) verification; the interface is
 *    in place and returns UNVERIFIED until APPLE_APP_ATTEST_TEAM_ID is configured and an attestation verifier is plugged in.
 * Without credentials the verdict is UNVERIFIED (development fallback): it is recorded, never treated as PASS.
 */
@Injectable()
export class IntegrityService {
  private readonly logger = new Logger('Integrity');
  constructor(@Inject(APP_CONFIG) private cfg: AppConfig) {}

  async verify(platform: string | undefined, token: string | undefined, nonce: string): Promise<IntegrityVerdict> {
    if (!token) return 'UNVERIFIED';
    if (platform === 'android' && this.cfg.integrity.playServiceAccount) return this.verifyPlay(token, nonce);
    return 'UNVERIFIED';
  }

  private async verifyPlay(token: string, nonce: string): Promise<IntegrityVerdict> {
    try {
      const sa = JSON.parse(this.cfg.integrity.playServiceAccount!);
      const now = Math.floor(Date.now() / 1000);
      const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 })}`;
      const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
      const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }) });
      const { access_token } = (await t.json()) as { access_token: string };
      const r = await fetch(`https://playintegrity.googleapis.com/v1/${this.cfg.integrity.playPackage}:decodeIntegrityToken`, {
        method: 'POST', headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ integrity_token: token }),
      });
      const j = (await r.json()) as any;
      const p = j.tokenPayloadExternal;
      const okDevice = (p?.deviceIntegrity?.deviceRecognitionVerdict ?? []).includes('MEETS_DEVICE_INTEGRITY');
      const okApp = p?.appIntegrity?.appRecognitionVerdict === 'PLAY_RECOGNIZED';
      const okNonce = p?.requestDetails?.nonce === nonce || p?.requestDetails?.requestHash === nonce;
      return okDevice && okApp && okNonce ? 'PASS' : 'FAIL';
    } catch (e) {
      this.logger.warn(`Play Integrity verification error: ${(e as Error).message}`);
      return 'UNVERIFIED';
    }
  }
}
