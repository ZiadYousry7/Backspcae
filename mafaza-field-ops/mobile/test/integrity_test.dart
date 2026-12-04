import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:mafaza_field/core/integrity/canonical_json.dart';
import 'package:mafaza_field/core/integrity/event_chain.dart';

void main() {
  final v = jsonDecode(File('test/fixtures/integrity_vectors.json').readAsStringSync()) as Map<String, dynamic>;

  group('canonicalJson matches the backend byte-for-byte', () {
    for (final (i, c) in (v['cases'] as List).indexed) {
      test('vector $i', () => expect(canonicalJson(c['input']), c['canonical']));
    }
    test('integral doubles print like JavaScript', () {
      expect(canonicalJson({'quantity': 5.0, 'x': -0.0, 'y': 12.75}), '{"quantity":5,"x":0,"y":12.75}');
      expect(canonicalJson({'n': double.nan}), '{"n":null}');
    });
  });

  test('isoUtc always uses millisecond precision', () {
    expect(isoUtc(DateTime.utc(2026, 12, 4, 10, 0, 0, 0, 999)), '2026-12-04T10:00:00.000Z');
    expect(isoUtc(DateTime.parse('2026-12-04T12:00:00.5+02:00')), '2026-12-04T10:00:00.500Z');
  });

  test('event hash + HMAC signature match the server for the shared vector', () {
    final c = v['chain'] as Map<String, dynamic>;
    final chain = EventChain(key: base64Decode(c['keyB64']));
    final e = chain.append(clientEventId: c['clientEventId'], type: c['type'], eventAt: DateTime.parse(c['eventAt']), payload: Map<String, dynamic>.from(c['payload']));
    expect(e.prevHash, 'GENESIS');
    expect(e.seq, 1);
    expect(e.hash, c['hash']);
    expect(e.signature, c['signature']);
  });

  test('chain links events and any edit breaks verification', () {
    final chain = EventChain(key: List.filled(32, 1));
    final a = chain.append(clientEventId: 'evt-a-000001', type: 'VISIT_START', eventAt: DateTime.utc(2026), payload: {'scheduledVisitId': 'x'});
    final b = chain.append(clientEventId: 'evt-b-000002', type: 'STOCK', eventAt: DateTime.utc(2026), payload: {'quantity': 3});
    expect(b.prevHash, a.hash);
    expect(b.seq, 2);
    final tampered = computeEventHash(prevHash: b.prevHash, seq: b.seq, clientEventId: b.clientEventId, type: b.type, eventAt: b.eventAt, payload: {'quantity': 30});
    expect(tampered == b.hash, isFalse);
    expect(SignedEvent.fromJson(jsonDecode(jsonEncode(b.toJson()))).hash, b.hash);
  });
}
