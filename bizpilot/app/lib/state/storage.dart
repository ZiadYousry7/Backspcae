import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/ledger.dart';

/// On-device storage (SharedPreferences: platform storage on mobile,
/// localStorage on web). Every call is guarded: if storage is unavailable
/// (private browsing, blocked site data) the app keeps working in memory.
class AppStorage {
  AppStorage(this._prefs);
  final SharedPreferences? _prefs;

  static const _kLedger = 'bizpilot.ledger.v1';
  static const _kSettings = 'bizpilot.settings.v1';
  static const _kErrors = 'bizpilot.errors.v1';
  static const _kCloud = 'bizpilot.cloud.v1';

  bool get available => _prefs != null;

  static Future<AppStorage> open() async {
    try {
      return AppStorage(await SharedPreferences.getInstance());
    } catch (_) {
      return AppStorage(null);
    }
  }

  Ledger? loadLedger() {
    try {
      final raw = _prefs?.getString(_kLedger);
      return raw == null ? null : Ledger.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (e) {
      logError('load ledger: $e');
      return null;
    }
  }

  Future<void> saveLedger(Ledger? ledger) async {
    final p = _prefs;
    if (p == null) return;
    try {
      if (ledger == null) {
        await p.remove(_kLedger);
      } else {
        await p.setString(_kLedger, jsonEncode(ledger.toJson()));
      }
    } catch (e) {
      logError('save ledger: $e');
    }
  }

  Map<String, dynamic>? loadSettings() {
    try {
      final raw = _prefs?.getString(_kSettings);
      return raw == null ? null : jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Future<void> saveSettings(Map<String, dynamic> json) async {
    try {
      await _prefs?.setString(_kSettings, jsonEncode(json));
    } catch (_) {}
  }

  /// Cloud mode: which business, my role, and the sync engine's state.
  Map<String, dynamic>? loadCloud() {
    try {
      final raw = _prefs?.getString(_kCloud);
      return raw == null ? null : jsonDecode(raw) as Map<String, dynamic>;
    } catch (e) {
      logError('load cloud: $e');
      return null;
    }
  }

  Future<void> saveCloud(Map<String, dynamic>? json) async {
    final p = _prefs;
    if (p == null) return;
    try {
      json == null ? await p.remove(_kCloud) : await p.setString(_kCloud, jsonEncode(json));
    } catch (e) {
      logError('save cloud: $e');
    }
  }

  // ------------------------------------------------------------- error log

  List<String> errors() {
    try {
      return _prefs?.getStringList(_kErrors) ?? const [];
    } catch (_) {
      return const [];
    }
  }

  /// Keeps the 30 most recent errors (shown in "Report a problem").
  void logError(String message) {
    final p = _prefs;
    if (p == null) return;
    try {
      final list = [...errors(), '${DateTime.now().toIso8601String()}  $message'];
      p.setStringList(_kErrors, list.length > 30 ? list.sublist(list.length - 30) : list);
    } catch (_) {}
  }

  Future<void> clearErrors() async {
    try {
      await _prefs?.remove(_kErrors);
    } catch (_) {}
  }

  /// Removes everything BizPilot stored on this device.
  Future<void> wipe() async {
    try {
      await _prefs?.remove(_kLedger);
      await _prefs?.remove(_kSettings);
      await _prefs?.remove(_kErrors);
      await _prefs?.remove(_kCloud);
    } catch (_) {}
  }
}

/// Overridden in main() with the real storage; tests get an in-memory no-op.
final storageProvider = Provider<AppStorage>((ref) => AppStorage(null));
