import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mafaza_field/core/api/api_client.dart';
import 'package:mafaza_field/core/db/local_store.dart';
import 'package:mafaza_field/core/device/device_signals.dart';
import 'package:mafaza_field/core/location/location_service.dart';
import 'package:mafaza_field/core/storage/secure_store.dart';
import 'package:mafaza_field/core/tracking/tracking_service.dart';
import 'package:mafaza_field/state/services.dart';

class MemSecure extends SecureStore {
  final m = <String, String>{};
  MemSecure() : super();
  @override
  Future<String?> read(String k) async => m[k];
  @override
  Future<void> write(String k, String? v) async => v == null ? m.remove(k) : m[k] = v;
}

class FakeLocation extends LocationService {
  Fix fix = Fix(lat: 30.0566, lng: 31.3302, accuracyM: 8, isMocked: false, recordedAt: DateTime.now().toUtc());
  @override
  Future<void> ensurePermission({bool background = false}) async {}
  @override
  Future<Fix> current({Duration timeout = const Duration(seconds: 25)}) async => fix;
}

class FakeTracking extends TrackingService {
  bool on = false;
  String? session;
  FakeTracking(LocalStore store) : super(store, () async {});
  @override
  bool get running => on;
  @override
  Future<void> start(String sessionId, {int intervalSeconds = 90, int distanceFilterM = 0}) async { on = true; session = sessionId; this.intervalSeconds = intervalSeconds; }
  @override
  Future<void> stop() async { on = false; session = null; }
}

/// 1×1 transparent PNG (a real image, so Image.memory can decode it in tests).
final onePixelPng = Uint8List.fromList(base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));

/// Stateful fake of the Mafaza API, covering the endpoints the app uses.
class FakeBackend {
  bool offline = false;
  final calls = <String>[];
  final bodies = <String, Map<String, dynamic>>{};
  Map<String, dynamic>? session;
  String visitStatus = 'PLANNED';
  String? visitId;
  final records = <Map<String, dynamic>>[];

  static http.Response ok(Object? d) => http.Response(jsonEncode({'success': true, 'data': d}), 200, headers: {'content-type': 'application/json; charset=utf-8'});
  static http.Response err(int status, String code, [String ar = 'خطأ']) =>
      http.Response(jsonEncode({'success': false, 'error': {'code': code, 'message': code, 'messageAr': ar}}), status, headers: {'content-type': 'application/json; charset=utf-8'});

  late final client = MockClient((req) async {
    if (offline) throw http.ClientException('no network');
    final path = req.url.path.replaceFirst('/api/v1', '');
    calls.add('${req.method} $path');
    final body = req.headers['content-type']?.contains('json') == true && req.bodyBytes.isNotEmpty ? jsonDecode(utf8.decode(req.bodyBytes)) as Map<String, dynamic> : <String, dynamic>{};
    bodies[path] = body;
    switch ('${req.method} $path') {
      case 'POST /auth/login':
        if (body['username'] == 'pending') return err(403, 'DEVICE_PENDING_APPROVAL', 'الجهاز بانتظار الموافقة');
        if (body['location'] == null || body['device']?['deviceUid'] == null) return err(400, 'VALIDATION_FAILED');
        return ok({'accessToken': 'a1', 'refreshToken': 'r1', 'expiresIn': 900, 'user': {'id': 'u-${body['username']}', 'username': body['username'], 'fullNameAr': 'أحمد', 'fullNameEn': 'Ahmed'},
          'riskLevel': 'NORMAL', 'mustChangePassword': body['username'] == 'newbie'});
      case 'POST /auth/change-password': return ok({'changed': true});
      case 'POST /auth/logout': return ok({});
      case 'GET /mobile/bootstrap': return ok(bootstrap());
      case 'GET /mobile/summary':
        return ok({'plannedVisits': 1, 'completedVisits': visitStatus == 'COMPLETED' ? 1 : 0, 'stockRecords': records.where((r) => r['type'] == 'STOCK').length, 'oosRecords': records.where((r) => r['type'] == 'OOS').length, 'underReview': 0, 'rejected': 0});
      case 'GET /mobile/history': return ok(records);
      case 'POST /sessions/start':
        session = {'id': 's1', 'status': 'ACTIVE', 'expiresAt': DateTime.now().add(const Duration(hours: 10)).toUtc().toIso8601String()};
        return ok({'session': session, 'offlineAuthorization': {'id': 'auth-1', 'token': 't', 'signingKey': base64Encode(List.generate(32, (i) => i)), 'issuedAt': DateTime.now().toUtc().toIso8601String(),
          'expiresAt': DateTime.now().add(const Duration(hours: 4)).toUtc().toIso8601String(), 'chain': {'genesis': 'GENESIS', 'nextSeq': 1}}, 'tracking': {'intervalSeconds': 90, 'distanceFilterM': 0}});
      case 'POST /sessions/s1/end': session = null; return ok({'status': 'ENDED', 'stopTracking': true});
      case 'POST /visits/start': visitStatus = 'IN_PROGRESS'; visitId = 'visit-1'; return ok({'status': 'ACCEPTED', 'entityId': 'visit-1'});
      case 'POST /visits/visit-1/complete': visitStatus = 'COMPLETED'; return ok({'status': 'ACCEPTED', 'entityId': 'visit-1'});
      case 'POST /stock':
        if ((body['quantity'] as num) < 0) return err(400, 'NEGATIVE_QUANTITY');
        records.add({'type': 'STOCK', 'status': 'ACCEPTED', 'skuCode': 'SKU-1', 'quantity': body['quantity'], 'unitCode': body['unitCode'], 'eventAt': body['eventAt']});
        return ok({'status': 'ACCEPTED', 'entityId': 'st-${records.length}'});
      case 'POST /attachments': return ok({'id': 'att-1'});
      case 'POST /oos':
        if (body['attachmentId'] == null) return err(400, 'PHOTO_REQUIRED');
        records.add({'type': 'OOS', 'status': 'ACCEPTED', 'skuCode': 'SKU-1', 'reason': body['reason'], 'eventAt': body['eventAt']});
        return ok({'status': 'ACCEPTED', 'entityId': 'oos-1'});
      case 'POST /sync/events':
        return ok({'results': [for (final e in body['events']) {'clientEventId': e['clientEventId'], 'seq': e['seq'], 'status': 'ACCEPTED', 'entityId': 'sync-${e['seq']}'}]});
      case 'POST /tracking/locations': return ok({'accepted': (body['points'] as List).length});
    }
    return err(404, 'NOT_FOUND');
  });

  Map<String, dynamic> bootstrap() {
    final today = DateTime.now().toIso8601String().substring(0, 10);
    return {
      'serverTime': DateTime.now().toUtc().toIso8601String(), 'localDate': today,
      'profile': {'id': 'u1', 'username': 'coord1', 'fullNameAr': 'أحمد', 'fullNameEn': 'Ahmed'},
      'session': session,
      'visits': [{'id': 'sv-1', 'branchId': 'b1', 'scheduledDate': today, 'startTime': '09:00:00', 'endTime': '10:00:00', 'visitOrder': 1, 'status': visitStatus, 'visitId': visitId}],
      'branches': [{'id': 'b1', 'code': 'BR-001', 'nameAr': 'فرع مدينة نصر', 'nameEn': 'Nasr City', 'lat': 30.0566, 'lng': 31.3302, 'geofenceRadiusM': 150, 'assortmentSkuIds': ['k1']}],
      'skus': [
        {'id': 'k1', 'skuCode': 'SKU-1', 'barcode': '622000', 'unitCode': 'PCS', 'allowsDecimal': false, 'nameAr': 'أرز ١ كجم', 'nameEn': 'Rice 1kg', 'categoryNameAr': 'أرز', 'categoryNameEn': 'Rice'},
        {'id': 'k2', 'skuCode': 'SKU-2', 'unitCode': 'PCS', 'allowsDecimal': false, 'nameAr': 'سكر', 'nameEn': 'Sugar', 'categoryNameAr': 'سكر', 'categoryNameEn': 'Sugar'},
      ],
      'units': [{'code': 'PCS', 'nameAr': 'قطعة', 'nameEn': 'Piece', 'allowsDecimal': false}, {'code': 'KG', 'nameAr': 'كجم', 'nameEn': 'Kg', 'allowsDecimal': true}],
      'oosReasons': ['NOT_AVAILABLE', 'EMPTY_SHELF', 'OTHER'], 'oosTypes': ['ZERO_PHYSICAL_STOCK', 'NOT_AVAILABLE_FOR_SALE'],
      'config': {'intervalSeconds': 90, 'distanceFilterM': 0, 'maxAccuracyM': 100, 'offlineValidityHours': 4},
      'schedule': {'today': [], 'exceptions': []},
    };
  }
}

class Harness {
  final backend = FakeBackend();
  final store = MemoryStore();
  final secure = MemSecure();
  final location = FakeLocation();
  final net = StreamController<bool>.broadcast();
  late final FakeTracking tracking = FakeTracking(store);
  late final Services services = Services(
    secure: secure, store: store, api: ApiClient('http://test/api/v1', secure, client: backend.client), tracking: tracking, location: location,
    deviceSignals: () async => const DeviceSignals(platform: 'android', model: 'Test', osVersion: '15', isEmulator: false, isRooted: false),
    takePhoto: () async => onePixelPng, connectivity: net.stream, appVersion: '1.0.0-test',
  );
}
