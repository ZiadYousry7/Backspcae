import 'dart:convert';
import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Secrets live only in the platform keystore (Android Keystore-backed / iOS Keychain,
/// this-device-only, available after first unlock so background sync can run).
class SecureStore {
  final FlutterSecureStorage _s;
  SecureStore([FlutterSecureStorage? s])
      : _s = s ?? const FlutterSecureStorage(iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device));

  Future<String?> read(String k) => _s.read(key: k);
  Future<void> write(String k, String? v) => v == null ? _s.delete(key: k) : _s.write(key: k, value: v);

  static String _random(int bytes) {
    final r = Random.secure();
    return base64UrlEncode(List<int>.generate(bytes, (_) => r.nextInt(256))).replaceAll('=', '');
  }

  /// Random 256-bit passphrase for the SQLCipher database, created on first launch.
  Future<String> dbPassphrase() async => await read('db_key') ?? await _create('db_key', _random(32));
  /// Stable per-install device identifier (registered with the server; admin must authorize it).
  Future<String> deviceUid() async => await read('device_uid') ?? await _create('device_uid', 'mfo-${_random(18)}');
  Future<String> _create(String k, String v) async { await write(k, v); return v; }

  Future<void> saveTokens(String access, String refresh) async { await write('access_token', access); await write('refresh_token', refresh); }
  Future<void> clearTokens() async { await write('access_token', null); await write('refresh_token', null); }

  /// Per-authorization HMAC key used to sign offline events.
  Future<void> saveSigningKey(String authorizationId, String b64) => write('sk_$authorizationId', b64);
  Future<List<int>?> signingKey(String authorizationId) async { final v = await read('sk_$authorizationId'); return v == null ? null : base64Decode(v); }
}
