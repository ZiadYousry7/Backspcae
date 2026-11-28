import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../cloud/cloud.dart';
import '../data/advisor.dart';
import '../data/demo_seed.dart';
import '../data/ledger.dart';
import '../data/models.dart';
import '../data/ops.dart';
import '../data/reports.dart';
import '../sync/engine.dart';
import 'storage.dart';

/// User-level app settings.
class AppSettings {
  const AppSettings({this.locale = const Locale('en'), this.easternDigits = false});
  final Locale locale;
  final bool easternDigits;
  bool get isArabic => locale.languageCode == 'ar';
  AppSettings copyWith({Locale? locale, bool? easternDigits}) =>
      AppSettings(locale: locale ?? this.locale, easternDigits: easternDigits ?? this.easternDigits);
}

class SettingsNotifier extends Notifier<AppSettings> {
  @override
  AppSettings build() => const AppSettings();

  void setLocale(Locale l) => _set(state.copyWith(locale: l));
  void setEasternDigits(bool v) => _set(state.copyWith(easternDigits: v));

  /// Restores saved settings at start-up (no write-back).
  void restore(Map<String, dynamic>? j) {
    if (j == null) return;
    state = AppSettings(
      locale: Locale((j['lang'] as String?) == 'ar' ? 'ar' : 'en'),
      easternDigits: (j['easternDigits'] as bool?) ?? false,
    );
  }

  void _set(AppSettings s) {
    state = s;
    ref.read(storageProvider).saveSettings({'lang': s.locale.languageCode, 'easternDigits': s.easternDigits});
  }
}

final settingsProvider = NotifierProvider<SettingsNotifier, AppSettings>(SettingsNotifier.new);

/// Cloud link shown in the UI (null in local mode).
class CloudLink {
  const CloudLink({
    required this.businessId,
    required this.role,
    required this.phase,
    required this.pending,
    required this.rejected,
    required this.pendingTargets,
    this.lastSyncedAt,
  });
  final String businessId;
  final TeamRole role;
  final SyncPhase phase;
  final int pending;
  final List<RejectedOp> rejected;
  final Set<String> pendingTargets;
  final DateTime? lastSyncedAt;

  bool allows(String permission) => roleAllows(role, permission);
}

/// Wraps the ledger with a revision counter so every change notifies the UI.
class LedgerState {
  const LedgerState(this.ledger, this.revision, [this.cloud]);
  final Ledger? ledger;
  final int revision;
  final CloudLink? cloud;

  /// True when the current user may do [permission] (always in local mode).
  bool can(String permission) => cloud?.allows(permission) ?? true;
}

/// Holds the books. Local mode: changes apply and save on the device. Cloud
/// mode: changes go through a [SyncEngine] (instant on the device, queued,
/// sent, replayed in server order) and sync every 30 s, on resume and after
/// each change.
class LedgerNotifier extends Notifier<LedgerState> {
  SyncEngine? _engine;
  String? _businessId;
  TeamRole _role = TeamRole.owner;
  Timer? _timer;
  Timer? _soon;
  void Function()? _unwatch;

  @override
  LedgerState build() {
    ref.onDispose(_stopTimers);
    return const LedgerState(null, 0);
  }

  bool get isCloud => _engine != null;

  void loadDemo({required bool arabic}) => _setLocal(buildDemoLedger(arabic: arabic));

  void createBusiness({required String name, required BusinessType type, required String currency, required bool arabic}) =>
      _setLocal(buildEmptyLedger(name: name, type: type, currency: currency, arabic: arabic));

  /// Start-up restore from device storage (no write-back).
  void restore(Ledger ledger) => state = LedgerState(ledger, state.revision + 1);

  /// Replaces the whole ledger (restore from backup). In cloud mode this is
  /// an owner-only snapshot that every device then receives.
  void replace(Ledger ledger) => isCloud ? submit(Op.snapshot(ledger)) : _setLocal(ledger);

  /// Closes the business and deletes everything stored on this device.
  Future<void> deleteAll() async {
    _stopTimers();
    _engine = null;
    state = LedgerState(null, state.revision + 1);
    await ref.read(storageProvider).wipe();
  }

  /// The only way business data changes. Throws [PostingException] if the
  /// action is not valid (or, in cloud mode, not allowed for my role).
  void submit(Op op) => submitAll([op]);

  void submitAll(List<Op> ops) {
    final engine = _engine;
    if (engine != null) {
      for (final op in ops) {
        final perm = opPermissions[op.kind];
        if (perm == null || !roleAllows(_role, perm)) throw PostingException('forbidden');
      }
      try {
        ops.forEach(engine.submit);
      } finally {
        _publish();
        _saveCloud();
      }
      _soon?.cancel();
      _soon = Timer(const Duration(milliseconds: 800), syncNow);
      return;
    }
    try {
      var l = state.ledger;
      for (final op in ops) {
        l = applyOp(l, op);
        state = LedgerState(l, state.revision + 1);
      }
    } finally {
      ref.read(storageProvider).saveLedger(state.ledger);
    }
  }

  // ------------------------------------------------------------------ cloud

  /// Opens [business] from the cloud on this device. With [upload], this
  /// device's books become the business's starting point (owner only).
  /// Returns false if the first download failed (offline).
  Future<bool> attachCloud(CloudService cloud, CloudBusiness business, {Ledger? upload}) async {
    _stopTimers();
    final engine = SyncEngine(backend: cloud.backend(business.id));
    if (upload != null) engine.submit(Op.snapshot(upload));
    await engine.sync();
    if (engine.ledger == null) return false;
    _engine = engine;
    _businessId = business.id;
    _role = business.role;
    _publish();
    await _saveCloud();
    await ref.read(storageProvider).saveLedger(null); // the local-mode copy is now in the cloud
    _startTimer();
    return true;
  }

  /// Start-up: reopens the cloud business saved on this device.
  void restoreCloud(CloudService cloud, Map<String, dynamic> saved) {
    final id = saved['businessId'] as String;
    _businessId = id;
    _role = TeamRole.values.byName(saved['role'] as String);
    _engine = SyncEngine.fromJson(Map<String, dynamic>.from(saved['engine'] as Map), cloud.backend(id));
    _publish();
    _startTimer();
    unawaited(syncNow());
  }

  Future<void> syncNow() async {
    final engine = _engine;
    if (engine == null) return;
    await engine.sync();
    if (!identical(engine, _engine)) return; // signed out meanwhile
    _publish();
    await _saveCloud();
  }

  void clearRejected() {
    _engine?.clearRejected();
    _publish();
    _saveCloud();
  }

  /// Signs this phone out of the cloud business (data stays in the cloud).
  Future<void> detachCloud() => deleteAll();

  void _publish() {
    final e = _engine;
    state = LedgerState(
      e?.ledger,
      state.revision + 1,
      e == null
          ? null
          : CloudLink(
              businessId: _businessId!,
              role: _role,
              phase: e.phase,
              pending: e.pending.length,
              rejected: List.of(e.rejected),
              pendingTargets: e.pendingTargets,
              lastSyncedAt: e.lastSyncedAt,
            ),
    );
  }

  Future<void> _saveCloud() async {
    final e = _engine;
    if (e == null) return;
    await ref.read(storageProvider).saveCloud({'businessId': _businessId, 'role': _role.name, 'engine': e.toJson()});
  }

  /// Live updates from the server, plus a 30-second safety net (e.g. if the
  /// live connection drops).
  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => syncNow());
    _unwatch?.call();
    try {
      _unwatch = _engine?.backend.watch(() {
        _soon?.cancel();
        _soon = Timer(const Duration(milliseconds: 250), syncNow);
      });
    } catch (e) {
      ref.read(storageProvider).logError('live sync: $e');
    }
  }

  void _stopTimers() {
    _timer?.cancel();
    _soon?.cancel();
    _unwatch?.call();
    _timer = null;
    _soon = null;
    _unwatch = null;
  }

  void _setLocal(Ledger? l) {
    state = LedgerState(l, state.revision + 1);
    ref.read(storageProvider).saveLedger(l);
  }
}

final ledgerProvider = NotifierProvider<LedgerNotifier, LedgerState>(LedgerNotifier.new);

/// Convenience: the current ledger (throws if none; screens are guarded).
final ledgerOrNullProvider = Provider<Ledger?>((ref) => ref.watch(ledgerProvider).ledger);

class RangeNotifier extends Notifier<RangePreset> {
  @override
  RangePreset build() => RangePreset.thisMonth;
  void set(RangePreset p) => state = p;
}

final rangeProvider = NotifierProvider<RangeNotifier, RangePreset>(RangeNotifier.new);

/// Injectable clock (tests can override).
final clockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

final kpisProvider = Provider<Kpis?>((ref) {
  final s = ref.watch(ledgerProvider);
  final preset = ref.watch(rangeProvider);
  final now = ref.watch(clockProvider)();
  if (s.ledger == null) return null;
  return computeKpis(s.ledger!, rangeFor(preset, now), now);
});

final advisorProvider = Provider<List<AdvisorItem>>((ref) {
  final s = ref.watch(ledgerProvider);
  final now = ref.watch(clockProvider)();
  if (s.ledger == null) return const [];
  return purchaseRecommendations(s.ledger!, now);
});
