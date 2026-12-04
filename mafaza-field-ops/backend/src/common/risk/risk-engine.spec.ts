import { RiskLevel } from '../../database/entities';
import { assessRisk, RiskInput } from './risk-engine';

const settings = { maxAccuracyM: 100, maxSpeedKmh: 160, identicalThreshold: 6, skewWarningS: 120, skewSuspiciousS: 600 };
const now = new Date('2026-12-04T10:00:00Z');
const base = (over: Partial<RiskInput> = {}): RiskInput => ({ fix: { lat: 29.96, lng: 31.257, accuracyM: 10, at: now }, serverNow: now, settings, signals: { integrityVerdict: 'PASS' } as any, ...over });
const codes = (r: { reasons: { code: string }[] }) => r.reasons.map((x) => x.code);

describe('risk engine', () => {
  it('normal fix is NORMAL', () => expect(assessRisk(base()).level).toBe(RiskLevel.NORMAL));

  it('a single strong signal (mock location) is SUSPICIOUS, never auto-restricted', () => {
    const r = assessRisk(base({ signals: { isMocked: true, integrityVerdict: 'PASS' } as any }));
    expect(r.level).toBe(RiskLevel.SUSPICIOUS);
    expect(codes(r)).toContain('MOCK_LOCATION');
  });

  it('corroborated strong signals escalate to RESTRICTED', () => {
    const r = assessRisk(base({ signals: { isMocked: true, isEmulator: true } as any }));
    expect(r.level).toBe(RiskLevel.RESTRICTED);
    expect(codes(r)).toContain('CORROBORATED_SIGNALS');
  });

  it('root alone is only a WARNING', () => expect(assessRisk(base({ signals: { isRooted: true, integrityVerdict: 'PASS' } as any })).level).toBe(RiskLevel.WARNING));

  it('low accuracy is a WARNING', () => {
    const r = assessRisk(base({ fix: { lat: 29.96, lng: 31.257, accuracyM: 350, at: now } }));
    expect(codes(r)).toContain('LOW_ACCURACY');
    expect(r.level).toBe(RiskLevel.WARNING);
  });

  it('impossible travel (Cairo -> Alexandria in 2 minutes) is SUSPICIOUS', () => {
    const r = assessRisk(base({ previous: { lat: 31.2, lng: 29.92, accuracyM: 10, at: new Date(now.getTime() - 120_000) } }));
    expect(codes(r)).toContain('IMPOSSIBLE_TRAVEL');
    expect(r.level).toBe(RiskLevel.SUSPICIOUS);
  });

  it('realistic driving speed is not flagged', () => {
    // ~3 km in 6 minutes = 30 km/h
    const r = assessRisk(base({ previous: { lat: 29.987, lng: 31.257, accuracyM: 10, at: new Date(now.getTime() - 360_000) } }));
    expect(codes(r)).not.toContain('IMPOSSIBLE_TRAVEL');
  });

  it('GPS error margins are subtracted before judging speed', () => {
    const r = assessRisk(base({ fix: { lat: 29.96, lng: 31.257, accuracyM: 900, at: now }, previous: { lat: 29.9695, lng: 31.257, accuracyM: 300, at: new Date(now.getTime() - 5_000) } }));
    expect(codes(r)).not.toContain('IMPOSSIBLE_TRAVEL');
  });

  it('repeated identical coordinates are flagged', () => expect(codes(assessRisk(base({ identicalPrevious: 6 })))).toContain('REPEATED_IDENTICAL_COORDINATES'));

  it('future device timestamps are SUSPICIOUS', () => {
    const r = assessRisk(base({ fix: { lat: 29.96, lng: 31.257, accuracyM: 10, at: new Date(now.getTime() + 3600_000) } }));
    expect(codes(r)).toContain('FUTURE_TIMESTAMP');
  });

  it('old timestamps are expected for offline events but warned for online ones', () => {
    const old = { lat: 29.96, lng: 31.257, accuracyM: 10, at: new Date(now.getTime() - 3600_000) };
    expect(codes(assessRisk(base({ fix: old, offline: true })))).not.toContain('CLOCK_BEHIND');
    expect(codes(assessRisk(base({ fix: old, offline: false })))).toContain('CLOCK_BEHIND');
  });
});
