import 'dart:convert';
import 'dart:typed_data';
import 'package:crypto/crypto.dart';
import 'package:uuid/uuid.dart';
import '../api/api_client.dart';
import '../db/local_store.dart';
import '../integrity/event_chain.dart';
import '../location/location_service.dart';
import '../storage/secure_store.dart';

enum SubmitState { accepted, review, duplicate, rejected, queued }

class SubmitResult {
  final SubmitState state;
  final String? code, message, messageAr, entityId;
  const SubmitResult(this.state, {this.code, this.message, this.messageAr, this.entityId});
  bool get ok => state != SubmitState.rejected;
}

/// The offline authorization issued with the work session (default 4 h, never beyond session expiry).
class OfflineAuthorization {
  final String id, sessionId;
  final DateTime expiresAt;
  const OfflineAuthorization(this.id, this.sessionId, this.expiresAt);
  bool get valid => DateTime.now().isBefore(expiresAt);
  Map<String, dynamic> toJson() => {'id': id, 'sessionId': sessionId, 'expiresAt': expiresAt.toIso8601String()};
  factory OfflineAuthorization.fromJson(Map<String, dynamic> j) => OfflineAuthorization(j['id'], j['sessionId'], DateTime.parse(j['expiresAt']));
}

class OfflineNotAllowed implements Exception {
  final String code; // OFFLINE_AUTH_EXPIRED | SESSION_REQUIRED
  OfflineNotAllowed(this.code);
}

/// Records field events. Online first (immediate server validation and feedback); if the server can't
/// be reached the event is signed into the tamper-evident offline chain and stored encrypted until sync.
/// Every event carries a client UUID so a retry after a lost response can never create a duplicate.
class FieldRepository {
  final ApiClient api;
  final LocalStore store;
  final SecureStore secure;
  final Future<void> Function()? trySync;
  final Uuid _uuid = const Uuid();
  FieldRepository(this.api, this.store, this.secure, {this.trySync});

  String newId() => _uuid.v4();

  Future<OfflineAuthorization?> offlineAuthorization() async {
    final s = await store.getKv('offline_auth');
    return s == null ? null : OfflineAuthorization.fromJson(jsonDecode(s));
  }

  Future<void> saveOfflineAuthorization(Map<String, dynamic> a, String sessionId) async {
    await secure.saveSigningKey(a['id'], a['signingKey']);
    await store.setKv('offline_auth', jsonEncode(OfflineAuthorization(a['id'], sessionId, DateTime.parse(a['expiresAt'])).toJson()));
  }

  Future<void> clearOfflineAuthorization() => store.setKv('offline_auth', null);

  /// Stores a camera photo (encrypted DB) and returns its client id + checksum.
  Future<LocalAttachment> savePhoto(Uint8List bytes, DateTime capturedAt) async {
    final a = LocalAttachment(clientAttachmentId: newId(), bytes: bytes, sha256: sha256.convert(bytes).toString(), capturedAt: capturedAt.toUtc());
    await store.saveAttachment(a);
    return a;
  }

  Future<String?> uploadAttachment(LocalAttachment a) async {
    if (a.serverId != null) return a.serverId;
    final r = await api.upload('/attachments', a.bytes!, {'clientAttachmentId': a.clientAttachmentId, 'sha256': a.sha256, 'capturedAt': a.capturedAt.toIso8601String(), 'captureSource': 'CAMERA'});
    await store.markAttachmentUploaded(a.clientAttachmentId, r['id']);
    return r['id'];
  }

  /// [type] is the sync event type; [onlinePath] null forces the offline path (e.g. the visit has no server id yet).
  Future<SubmitResult> submit({
    required String type,
    required String? onlinePath,
    required Map<String, dynamic> onlineBody,
    required Map<String, dynamic> offlinePayload,
    required Fix fix,
    required Map<String, dynamic> signals,
    String? attachmentClientId,
  }) async {
    final clientEventId = newId();
    final eventAt = DateTime.now().toUtc(); // capture time (device clock; the server checks skew)
    final common = {'clientEventId': clientEventId, 'location': fix.toJson(), 'signals': signals, 'eventAt': eventAt.toIso8601String()};

    // Keep order: never jump ahead of events still waiting in the outbox.
    if (onlinePath != null && await store.pendingCount() > 0 && trySync != null) {
      try { await trySync!(); } catch (_) {}
    }
    if (onlinePath != null && await store.pendingCount() == 0) {
      try {
        final r = await api.post(onlinePath, {...onlineBody, ...common}) as Map<String, dynamic>;
        return _fromOutcome(r);
      } on ApiException catch (e) {
        if (e.status < 500 && e.status != 429 && e.status != 408) {
          return SubmitResult(SubmitState.rejected, code: e.code, message: e.message, messageAr: e.messageAr);
        }
        // Server temporarily unavailable: keep the record offline instead of losing it.
      } on NetworkException {
        // fall through to the offline outbox
      }
    }
    return _enqueue(clientEventId, type, eventAt, {...offlinePayload, 'location': fix.toJson(), 'signals': signals}, attachmentClientId);
  }

  Future<SubmitResult> _enqueue(String clientEventId, String type, DateTime eventAt, Map<String, dynamic> payload, String? attachmentClientId) async {
    final auth = await offlineAuthorization();
    if (auth == null) throw OfflineNotAllowed('SESSION_REQUIRED');
    if (!auth.valid) throw OfflineNotAllowed('OFFLINE_AUTH_EXPIRED');
    final key = await secure.signingKey(auth.id);
    if (key == null) throw OfflineNotAllowed('SESSION_REQUIRED');
    final st = await store.chainState(auth.id);
    final chain = EventChain(key: key, lastHash: st?.lastHash ?? genesis, lastSeq: st?.lastSeq ?? 0);
    final e = chain.append(clientEventId: clientEventId, type: type, eventAt: eventAt, payload: payload);
    await store.appendEvent(
      OutboxItem(clientEventId: clientEventId, authorizationId: auth.id, seq: e.seq, type: type, eventJson: jsonEncode(e.toJson()), attachmentClientId: attachmentClientId, createdAt: DateTime.now()),
      ChainState(auth.id, chain.lastHash, chain.lastSeq),
    );
    return SubmitResult(SubmitState.queued, entityId: clientEventId);
  }

  static SubmitResult _fromOutcome(Map<String, dynamic> o) {
    final s = switch (o['status']) { 'ACCEPTED' => SubmitState.accepted, 'REQUIRES_REVIEW' => SubmitState.review, 'DUPLICATE' => SubmitState.duplicate, _ => SubmitState.rejected };
    return SubmitResult(s, code: o['code'], message: o['message'], entityId: o['entityId']);
  }
}
