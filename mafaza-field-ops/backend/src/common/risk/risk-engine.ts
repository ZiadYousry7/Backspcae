import { RiskLevel } from '../../database/entities';
import { distanceM } from '../geo';

export interface RiskReason { code: string; level: RiskLevel; detail?: string }
export interface RiskResult { level: RiskLevel; reasons: RiskReason[] }

export interface DeviceSignals {
  isMocked?: boolean;
  isRooted?: boolean;
  isEmulator?: boolean;
  developerMode?: boolean;
  /** Result of Play Integrity / App Attest verification (server-side). */
  integrityVerdict?: 'PASS' | 'FAIL' | 'UNVERIFIED';
}

export interface Fix { lat: number; lng: number; accuracyM?: number | null; at: Date }

export interface RiskInput {
  fix: Fix;
  previous?: Fix | null;
  signals?: DeviceSignals;
  /** Count of immediately preceding fixes with exactly identical coordinates. */
  identicalPrevious?: number;
  serverNow: Date;
  /** true when the event was captured offline (device time legitimately in the past). */
  offline?: boolean;
  settings: { maxAccuracyM: number; maxSpeedKmh: number; identicalThreshold: number; skewWarningS: number; skewSuspiciousS: number };
}

const ORDER = [RiskLevel.NORMAL, RiskLevel.WARNING, RiskLevel.SUSPICIOUS, RiskLevel.RESTRICTED];
export const maxLevel = (a: RiskLevel, b: RiskLevel) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);
export const levelAtLeast = (a: RiskLevel, b: RiskLevel) => ORDER.indexOf(a) >= ORDER.indexOf(b);

/**
 * Multi-signal location risk assessment. No single signal is treated as proof of fraud:
 * one strong signal => SUSPICIOUS; corroborated strong signals => RESTRICTED.
 */
export function assessRisk(i: RiskInput): RiskResult {
  const r: RiskReason[] = [];
  const s = i.signals ?? {};
  if (s.isMocked) r.push({ code: 'MOCK_LOCATION', level: RiskLevel.SUSPICIOUS, detail: 'OS reports mock / simulated location' });
  if (s.isEmulator) r.push({ code: 'EMULATOR', level: RiskLevel.SUSPICIOUS, detail: 'Device appears to be an emulator' });
  if (s.isRooted) r.push({ code: 'ROOT_JAILBREAK', level: RiskLevel.WARNING, detail: 'Root / jailbreak indicators present' });
  if (s.developerMode) r.push({ code: 'DEVELOPER_MODE', level: RiskLevel.NORMAL, detail: 'Developer options enabled' });
  if (s.integrityVerdict === 'FAIL') r.push({ code: 'INTEGRITY_FAILED', level: RiskLevel.SUSPICIOUS, detail: 'Platform integrity attestation failed' });
  if (!s.integrityVerdict || s.integrityVerdict === 'UNVERIFIED') r.push({ code: 'INTEGRITY_UNVERIFIED', level: RiskLevel.NORMAL, detail: 'Attestation not configured / not provided' });

  const acc = i.fix.accuracyM;
  if (acc === null || acc === undefined) r.push({ code: 'ACCURACY_UNKNOWN', level: RiskLevel.WARNING });
  else if (acc > i.settings.maxAccuracyM) r.push({ code: 'LOW_ACCURACY', level: RiskLevel.WARNING, detail: `${Math.round(acc)}m > ${i.settings.maxAccuracyM}m` });

  if (i.previous) {
    const d = distanceM(i.fix, i.previous);
    const dt = Math.abs(i.fix.at.getTime() - i.previous.at.getTime()) / 1000;
    // Allow for GPS error of both fixes before judging speed.
    const effective = Math.max(0, d - (i.fix.accuracyM ?? 0) - (i.previous.accuracyM ?? 0));
    const kmh = dt > 0 ? (effective / dt) * 3.6 : effective > 0 ? Infinity : 0;
    if (effective > 1000 && kmh > i.settings.maxSpeedKmh) {
      r.push({ code: 'IMPOSSIBLE_TRAVEL', level: RiskLevel.SUSPICIOUS, detail: `${Math.round(d)}m in ${Math.round(dt)}s (${Number.isFinite(kmh) ? Math.round(kmh) : '∞'} km/h)` });
    } else if (effective > 5000 && dt < 300) {
      r.push({ code: 'LOCATION_JUMP', level: RiskLevel.WARNING, detail: `${Math.round(d)}m in ${Math.round(dt)}s` });
    }
  }
  if ((i.identicalPrevious ?? 0) >= i.settings.identicalThreshold) {
    r.push({ code: 'REPEATED_IDENTICAL_COORDINATES', level: RiskLevel.WARNING, detail: `${i.identicalPrevious} identical fixes` });
  }

  const skewS = (i.fix.at.getTime() - i.serverNow.getTime()) / 1000;
  if (skewS > i.settings.skewSuspiciousS) r.push({ code: 'FUTURE_TIMESTAMP', level: RiskLevel.SUSPICIOUS, detail: `${Math.round(skewS)}s ahead of server` });
  else if (skewS > i.settings.skewWarningS) r.push({ code: 'CLOCK_AHEAD', level: RiskLevel.WARNING, detail: `${Math.round(skewS)}s ahead` });
  else if (!i.offline && -skewS > i.settings.skewSuspiciousS) r.push({ code: 'CLOCK_BEHIND', level: RiskLevel.WARNING, detail: `${Math.round(-skewS)}s behind (online event)` });

  let level = r.reduce((acc2, x) => maxLevel(acc2, x.level), RiskLevel.NORMAL);
  const strong = r.filter((x) => x.level === RiskLevel.SUSPICIOUS).length;
  if (strong >= 2) {
    level = RiskLevel.RESTRICTED;
    r.push({ code: 'CORROBORATED_SIGNALS', level: RiskLevel.RESTRICTED, detail: 'Multiple independent suspicious signals' });
  }
  return { level, reasons: r };
}
