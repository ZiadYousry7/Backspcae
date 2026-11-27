import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/advisor.dart';
import '../data/demo_seed.dart';
import '../data/ledger.dart';
import '../data/models.dart';
import '../data/reports.dart';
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

/// Wraps the ledger with a revision counter so every posting notifies the UI.
class LedgerState {
  const LedgerState(this.ledger, this.revision);
  final Ledger? ledger;
  final int revision;
}

class LedgerNotifier extends Notifier<LedgerState> {
  @override
  LedgerState build() => const LedgerState(null, 0);

  void loadDemo({required bool arabic}) => _replace(buildDemoLedger(arabic: arabic));

  void createBusiness({required String name, required BusinessType type, required String currency, required bool arabic}) =>
      _replace(buildEmptyLedger(name: name, type: type, currency: currency, arabic: arabic));

  /// Start-up restore from device storage (no write-back).
  void restore(Ledger ledger) => state = LedgerState(ledger, state.revision + 1);

  /// Replaces the whole ledger (restore from backup) and saves it.
  void replace(Ledger ledger) => _replace(ledger);

  /// Closes the business and deletes everything stored on this device.
  Future<void> deleteAll() async {
    state = LedgerState(null, state.revision + 1);
    await ref.read(storageProvider).wipe();
  }

  /// Runs a posting action. Exceptions (PostingException) propagate to the
  /// caller for display; state is only bumped (and saved) on success.
  T run<T>(T Function(Ledger l) action) {
    final l = state.ledger;
    if (l == null) throw PostingException('no_business');
    final result = action(l);
    state = LedgerState(l, state.revision + 1);
    ref.read(storageProvider).saveLedger(l);
    return result;
  }

  void _replace(Ledger? l) {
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
