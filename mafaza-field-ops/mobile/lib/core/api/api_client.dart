import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import '../storage/secure_store.dart';

/// Error returned by the API ({ success:false, error:{ code, message, messageAr, details } }).
class ApiException implements Exception {
  final int status;
  final String code;
  final String message;
  final String? messageAr;
  final Object? details;
  ApiException(this.status, this.code, this.message, [this.messageAr, this.details]);
  String localized(bool ar) => (ar ? messageAr : null) ?? message;
  @override
  String toString() => 'ApiException($status $code: $message)';
}

/// No HTTP response at all (offline, DNS, timeout). The caller should fall back to the offline outbox.
class NetworkException implements Exception {
  final Object cause;
  NetworkException(this.cause);
  @override
  String toString() => 'NetworkException($cause)';
}

class ApiClient {
  final String baseUrl;
  final SecureStore store;
  final http.Client _http;
  final Duration timeout;
  String? _access;
  Future<bool>? _refreshing;
  void Function()? onSessionExpired;

  ApiClient(this.baseUrl, this.store, {http.Client? client, this.timeout = const Duration(seconds: 20)}) : _http = client ?? http.Client();

  Future<void> loadTokens() async => _access = await store.read('access_token');
  bool get hasToken => _access != null;

  Future<Map<String, dynamic>> login(Map<String, dynamic> body) async {
    final r = await _send('POST', '/auth/login', body: body, auth: false);
    final d = r['data'] as Map<String, dynamic>;
    _access = d['accessToken'];
    await store.saveTokens(d['accessToken'], d['refreshToken']);
    return d;
  }

  Future<void> logout() async {
    final rt = await store.read('refresh_token');
    try { if (rt != null) await _send('POST', '/auth/logout', body: {'refreshToken': rt}); } catch (_) {/* best effort */}
    _access = null;
    await store.clearTokens();
  }

  Future<dynamic> get(String path) async => (await _send('GET', path))['data'];
  Future<dynamic> post(String path, [Map<String, dynamic>? body]) async => (await _send('POST', path, body: body ?? {}))['data'];

  Future<dynamic> upload(String path, Uint8List bytes, Map<String, String> fields, {String filename = 'photo.jpg', String contentType = 'image/jpeg'}) async {
    Future<http.StreamedResponse> once() {
      final req = http.MultipartRequest('POST', Uri.parse('$baseUrl$path'))
        ..headers['Authorization'] = 'Bearer $_access'
        ..fields.addAll(fields)
        ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename, contentType: _mediaType(contentType)));
      return _http.send(req).timeout(const Duration(seconds: 60));
    }
    try {
      var res = await http.Response.fromStream(await once());
      if (res.statusCode == 401 && await _refresh()) res = await http.Response.fromStream(await once());
      return _decode(res)['data'];
    } on ApiException { rethrow; } catch (e) { throw NetworkException(e); }
  }

  Future<Map<String, dynamic>> _send(String method, String path, {Map<String, dynamic>? body, bool auth = true, bool retried = false}) async {
    http.Response res;
    try {
      final req = http.Request(method, Uri.parse('$baseUrl$path'))
        ..headers['Content-Type'] = 'application/json'
        ..headers['Accept'] = 'application/json';
      if (auth && _access != null) req.headers['Authorization'] = 'Bearer $_access';
      if (body != null) req.body = jsonEncode(body);
      res = await http.Response.fromStream(await _http.send(req).timeout(timeout));
    } catch (e) {
      throw NetworkException(e);
    }
    if (res.statusCode == 401 && auth && !retried && await _refresh()) return _send(method, path, body: body, auth: auth, retried: true);
    return _decode(res);
  }

  Map<String, dynamic> _decode(http.Response res) {
    Map<String, dynamic>? j;
    try { j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>; } catch (_) {}
    if (res.statusCode >= 200 && res.statusCode < 300 && j?['success'] == true) return j!;
    final e = (j?['error'] as Map?) ?? {};
    throw ApiException(res.statusCode, e['code'] ?? 'HTTP_${res.statusCode}', e['message'] ?? 'HTTP ${res.statusCode}', e['messageAr'], e['details']);
  }

  /// Single-flight refresh with rotation: the server issues a new refresh token on every use and
  /// revokes the whole family if an old one is replayed.
  Future<bool> _refresh() => _refreshing ??= () async {
        try {
          final rt = await store.read('refresh_token');
          if (rt == null) return false;
          final r = await _send('POST', '/auth/refresh', body: {'refreshToken': rt}, auth: false, retried: true);
          final d = r['data'];
          _access = d['accessToken'];
          await store.saveTokens(d['accessToken'], d['refreshToken']);
          return true;
        } on ApiException {
          _access = null;
          await store.clearTokens();
          onSessionExpired?.call();
          return false;
        } finally {
          scheduleMicrotask(() => _refreshing = null);
        }
      }();
}

http.MediaType _mediaType(String ct) {
  final parts = ct.split('/');
  return http.MediaType(parts[0], parts[1]);
}
