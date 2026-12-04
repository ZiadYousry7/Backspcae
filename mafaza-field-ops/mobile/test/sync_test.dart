import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mafaza_field/core/api/api_client.dart';
import 'package:mafaza_field/core/db/local_store.dart';
import 'package:mafaza_field/core/integrity/event_chain.dart';
import 'package:mafaza_field/core/location/location_service.dart';
import 'package:mafaza_field/core/storage/secure_store.dart';
import 'package:mafaza_field/core/sync/field_repository.dart';
import 'package:mafaza_field/core/sync/sync_engine.dart';

class MemSecure extends SecureStore {
  final m = <String, String>{};
  MemSecure() : super();
  @override
  Future<String?> read(String k) async => m[k];
  @override
  Future<void> write(String k, String? v) async => v == null ? m.remove(k) : m[k] = v;
}

/// Scriptable fake backend.
class FakeServer {
  bool offline = false;
  final calls = <String>[];
  final syncResults = <String, String>{}; // clientEventId -> status override
  http.Response Function(http.Request)? onOnline;
  late final client = MockClient((req) async {
    if (offline) throw http.ClientException('no network');
    calls.add('${req.method} ${req.url.path.replaceFirst('/api/v1', '')}');
    final path = req.url.path.replaceFirst('/api/v1', '');
    if (path == '/sync/events') {
      final b = jsonDecode(req.body);
      return _ok({'results': [for (final e in b['events']) {'clientEventId': e['clientEventId'], 'seq': e['seq'], 'status': syncResults[e['clientEventId']] ?? 'ACCEPTED', 'entityId': 'srv-${e['seq']}'}]});
    }
    if (path == '/attachments') return _ok({'id': 'att-server-1'});
    if (path == '/tracking/locations') return _ok({'accepted': (jsonDecode(req.body)['points'] as List).length});
    return onOnline?.call(req) ?? _ok({'status': 'ACCEPTED', 'entityId': 'online-1'});
  });
  static http.Response _ok(Object d) => http.Response(jsonEncode({'success': true, 'data': d}), 200, headers: {'content-type': 'application/json'});
}

http.Response err(int status, String code) => http.Response(jsonEncode({'success': false, 'error': {'code': code, 'message': code, 'messageAr': 'خطأ'}}), status, headers: {'content-type': 'application/json'});

final fix = Fix(lat: 30.0566, lng: 31.3302, accuracyM: 8, isMocked: false, recordedAt: DateTime.utc(2026, 12, 4, 10));
final key = List<int>.generate(32, (i) => i);

void main() {
  late FakeServer server;
  late MemoryStore store;
  late MemSecure secure;
  late FieldRepository repo;
  late SyncEngine sync;

  Future<SubmitResult> stock(double q, {String? path = '/stock'}) => repo.submit(
      type: 'STOCK', onlinePath: path, onlineBody: {'visitId': 'v1', 'skuId': 's1', 'quantity': q, 'unitCode': 'PCS'},
      offlinePayload: {'visitId': 'v1', 'skuId': 's1', 'quantity': q, 'unitCode': 'PCS'}, fix: fix, signals: {'isRooted': false});

  setUp(() async {
    server = FakeServer();
    store = MemoryStore();
    secure = MemSecure();
    final api = ApiClient('http://test/api/v1', secure, client: server.client);
    repo = FieldRepository(api, store, secure);
    sync = SyncEngine(api, store, repo);
    await repo.saveOfflineAuthorization({'id': 'auth-1', 'signingKey': base64Encode(key), 'expiresAt': DateTime.now().add(const Duration(hours: 4)).toIso8601String()}, 'session-1');
  });

  test('online: valid stock is accepted immediately and nothing is queued', () async {
    final r = await stock(5);
    expect(r.state, SubmitState.accepted);
    expect(await store.pendingCount(), 0);
  });

  test('business rejection (e.g. negative quantity) is shown, not queued', () async {
    server.onOnline = (_) => err(400, 'NEGATIVE_QUANTITY');
    final r = await stock(-1);
    expect(r.state, SubmitState.rejected);
    expect(r.code, 'NEGATIVE_QUANTITY');
    expect(await store.pendingCount(), 0);
  });

  test('offline: events are signed into a hash chain and stored (acceptance #10)', () async {
    server.offline = true;
    expect((await stock(5)).state, SubmitState.queued);
    expect((await stock(7)).state, SubmitState.queued);
    final items = await store.pendingEvents();
    final a = SignedEvent.fromJson(jsonDecode(items[0].eventJson)), b = SignedEvent.fromJson(jsonDecode(items[1].eventJson));
    expect([a.seq, b.seq], [1, 2]);
    expect(a.prevHash, 'GENESIS');
    expect(b.prevHash, a.hash);
    expect(a.signature, signHash(key, a.hash));
    expect(computeEventHash(prevHash: b.prevHash, seq: b.seq, clientEventId: b.clientEventId, type: b.type, eventAt: b.eventAt, payload: b.payload), b.hash);
    expect(b.payload['location']['lat'], 30.0566);
  });

  test('server 5xx keeps the record offline instead of losing it', () async {
    server.onOnline = (_) => err(503, 'UNAVAILABLE');
    expect((await stock(5)).state, SubmitState.queued);
  });

  test('expired offline authorization blocks offline capture', () async {
    await repo.saveOfflineAuthorization({'id': 'auth-old', 'signingKey': base64Encode(key), 'expiresAt': DateTime.now().subtract(const Duration(minutes: 1)).toIso8601String()}, 'session-1');
    server.offline = true;
    expect(() => stock(5), throwsA(isA<OfflineNotAllowed>().having((e) => e.code, 'code', 'OFFLINE_AUTH_EXPIRED')));
  });

  test('reconnection syncs photos first, then events in chain order (acceptance #11, #12)', () async {
    server.offline = true;
    final photo = await repo.savePhoto(Uint8List.fromList(List.filled(100, 7)), DateTime.now());
    await repo.submit(type: 'OOS', onlinePath: null, onlineBody: {}, offlinePayload: {'visitClientId': 'vc', 'skuId': 's1', 'reason': 'EMPTY_SHELF', 'oosType': 'ZERO_PHYSICAL_STOCK', 'clientAttachmentId': photo.clientAttachmentId},
        fix: fix, signals: {}, attachmentClientId: photo.clientAttachmentId);
    await stock(3);
    server.offline = false;
    final rep = await sync.flush();
    expect(rep.uploaded, 1);
    expect(rep.accepted, 2);
    expect(server.calls.first, 'POST /attachments');
    expect(server.calls.where((c) => c == 'POST /sync/events').length, 1);
    expect(await store.pendingCount(), 0);
    expect((await store.attachment(photo.clientAttachmentId))!.bytes, isNull, reason: 'photo removed from device after confirmed upload');
  });

  test('RETRY keeps the event pending and later events wait (order preserved, nothing lost)', () async {
    server.offline = true;
    await stock(1);
    await stock(2);
    final first = (await store.pendingEvents()).first.clientEventId;
    server.offline = false;
    server.syncResults[first] = 'RETRY';
    final rep = await sync.flush();
    expect(rep.retry, 1);
    expect(await store.pendingCount(), 1, reason: 'only the RETRY item stays pending');
    server.syncResults.clear();
    await sync.flush();
    expect(await store.pendingCount(), 0);
  });

  test('duplicates and rejections are final (acceptance #13, #14)', () async {
    server.offline = true;
    await stock(1);
    await stock(2);
    final ids = (await store.pendingEvents()).map((e) => e.clientEventId).toList();
    server.offline = false;
    server.syncResults[ids[0]] = 'DUPLICATE';
    server.syncResults[ids[1]] = 'REJECTED';
    final rep = await sync.flush();
    expect([rep.duplicate, rep.rejected], [1, 1]);
    expect(await store.pendingCount(), 0);
    expect(store.events.map((e) => e.status), [OutboxStatus.duplicate, OutboxStatus.rejected]);
  });

  test('new events queue behind pending ones even when back online', () async {
    server.offline = true;
    await stock(1);
    server.offline = false;
    expect((await stock(2)).state, SubmitState.queued, reason: 'no trySync configured → keeps order');
    expect(await store.pendingCount(), 2);
  });

  test('network failure during sync leaves everything pending', () async {
    server.offline = true;
    await stock(1);
    final rep = await sync.flush();
    expect(rep.networkError, isTrue);
    expect(await store.pendingCount(), 1);
  });

  test('tracking points are uploaded and removed locally', () async {
    for (var i = 0; i < 3; i++) {
      await store.addTrackPoint(TrackPoint('p$i', 'session-1', {'clientEventId': 'p$i', 'lat': 30.0, 'lng': 31.0, 'recordedAt': '2026-12-04T10:0$i:00.000Z'}));
    }
    final rep = await sync.flush();
    expect(rep.points, 3);
    expect(await store.trackPointCount(), 0);
  });
}
