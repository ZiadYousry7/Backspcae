import 'dart:convert';

/// Canonical JSON used for offline event hashing.
///
/// Must match the backend's `canonicalJson` (backend/src/common/crypto.ts) byte-for-byte:
/// object keys sorted by UTF-16 code units, no whitespace, numbers formatted like JavaScript
/// (`5.0` → `5`), non-finite numbers → `null`. Shared vectors: test/fixtures/integrity_vectors.json.
String canonicalJson(Object? value) {
  if (value == null) return 'null';
  if (value is bool) return value ? 'true' : 'false';
  if (value is num) return _jsNumber(value);
  if (value is String) return jsonEncode(value);
  if (value is List) return '[${value.map(canonicalJson).join(',')}]';
  if (value is Map) {
    final keys = value.keys.map((k) => k.toString()).toList()..sort();
    return '{${keys.map((k) => '${jsonEncode(k)}:${canonicalJson(value[k])}').join(',')}}';
  }
  if (value is DateTime) return jsonEncode(isoUtc(value));
  throw ArgumentError('Unsupported type for canonical JSON: ${value.runtimeType}');
}

String _jsNumber(num n) {
  if (n is int) return n.toString();
  final d = n.toDouble();
  if (!d.isFinite) return 'null';
  if (d == 0) return '0'; // JS prints -0 as "0"
  if (d == d.truncateToDouble() && d.abs() < 1e21) return d.toInt().toString();
  var s = d.toString();
  // Dart: 1e+21 / 1.5e-7 — same as JS. Normalise an explicit "e" without sign just in case.
  if (s.contains('e') && !s.contains('e-') && !s.contains('e+')) s = s.replaceFirst('e', 'e+');
  return s;
}

/// ISO-8601 UTC with millisecond precision (the format the server hashes and stores).
String isoUtc(DateTime t) {
  final u = t.toUtc();
  String p(int v, [int w = 2]) => v.toString().padLeft(w, '0');
  return '${p(u.year, 4)}-${p(u.month)}-${p(u.day)}T${p(u.hour)}:${p(u.minute)}:${p(u.second)}.${p(u.millisecond, 3)}Z';
}
