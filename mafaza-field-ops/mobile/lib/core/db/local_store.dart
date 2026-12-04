import 'dart:typed_data';

/// Status of a locally captured field event. Items are never deleted until the server has given a
/// final answer — offline transactions must not be lost.
enum OutboxStatus { pending, accepted, review, duplicate, rejected }

class OutboxItem {
  final String clientEventId;
  final String authorizationId;
  final int seq;
  final String type;
  final String eventJson; // the signed event exactly as created (hash covers it)
  final String? attachmentClientId;
  final DateTime createdAt;
  OutboxStatus status;
  String? code;
  String? message;
  String? entityId;
  int attempts;
  OutboxItem({required this.clientEventId, required this.authorizationId, required this.seq, required this.type, required this.eventJson, this.attachmentClientId, required this.createdAt,
      this.status = OutboxStatus.pending, this.code, this.message, this.entityId, this.attempts = 0});
}

class LocalAttachment {
  final String clientAttachmentId;
  final Uint8List? bytes; // removed once uploaded
  final String sha256;
  final DateTime capturedAt;
  final String? serverId;
  const LocalAttachment({required this.clientAttachmentId, required this.bytes, required this.sha256, required this.capturedAt, this.serverId});
}

class TrackPoint {
  final String clientEventId;
  final String sessionId;
  final Map<String, dynamic> json;
  const TrackPoint(this.clientEventId, this.sessionId, this.json);
}

class ChainState {
  final String authorizationId;
  final String lastHash;
  final int lastSeq;
  const ChainState(this.authorizationId, this.lastHash, this.lastSeq);
}

/// Encrypted on-device storage (SQLCipher in the app; in-memory in tests).
abstract class LocalStore {
  /// Appends an outbox item and advances the chain state atomically.
  Future<void> appendEvent(OutboxItem item, ChainState next);
  Future<ChainState?> chainState(String authorizationId);
  Future<List<OutboxItem>> pendingEvents();
  Future<List<OutboxItem>> recentEvents({int limit = 200});
  Future<void> updateEvent(OutboxItem item);
  Future<int> pendingCount();

  Future<void> saveAttachment(LocalAttachment a);
  Future<LocalAttachment?> attachment(String clientAttachmentId);
  Future<List<LocalAttachment>> pendingAttachments();
  Future<void> markAttachmentUploaded(String clientAttachmentId, String serverId);

  Future<void> addTrackPoint(TrackPoint p);
  Future<List<TrackPoint>> trackPoints(String sessionId, {int limit = 500});
  Future<List<String>> trackSessions();
  Future<void> deleteTrackPoints(List<String> clientEventIds);
  Future<int> trackPointCount();

  Future<String?> getKv(String key);
  Future<void> setKv(String key, String? value);

  /// Removes finished items older than [age] (accepted / duplicate / rejected), never pending ones.
  Future<void> purgeFinished(Duration age);
}

class MemoryStore implements LocalStore {
  final events = <OutboxItem>[];
  final chains = <String, ChainState>{};
  final atts = <String, LocalAttachment>{};
  final points = <TrackPoint>[];
  final kv = <String, String>{};

  @override
  Future<void> appendEvent(OutboxItem item, ChainState next) async {
    if (events.any((e) => e.clientEventId == item.clientEventId)) throw StateError('duplicate clientEventId');
    events.add(item);
    chains[next.authorizationId] = next;
  }
  @override
  Future<ChainState?> chainState(String id) async => chains[id];
  @override
  Future<List<OutboxItem>> pendingEvents() async => events.where((e) => e.status == OutboxStatus.pending).toList()..sort((a, b) => a.createdAt.compareTo(b.createdAt) != 0 ? a.createdAt.compareTo(b.createdAt) : a.seq.compareTo(b.seq));
  @override
  Future<List<OutboxItem>> recentEvents({int limit = 200}) async => events.reversed.take(limit).toList();
  @override
  Future<void> updateEvent(OutboxItem item) async {}
  @override
  Future<int> pendingCount() async => events.where((e) => e.status == OutboxStatus.pending).length;
  @override
  Future<void> saveAttachment(LocalAttachment a) async => atts[a.clientAttachmentId] = a;
  @override
  Future<LocalAttachment?> attachment(String id) async => atts[id];
  @override
  Future<List<LocalAttachment>> pendingAttachments() async => atts.values.where((a) => a.serverId == null).toList();
  @override
  Future<void> markAttachmentUploaded(String id, String serverId) async {
    final a = atts[id]!;
    atts[id] = LocalAttachment(clientAttachmentId: id, bytes: null, sha256: a.sha256, capturedAt: a.capturedAt, serverId: serverId);
  }
  @override
  Future<void> addTrackPoint(TrackPoint p) async => points.add(p);
  @override
  Future<List<TrackPoint>> trackPoints(String sessionId, {int limit = 500}) async => points.where((p) => p.sessionId == sessionId).take(limit).toList();
  @override
  Future<List<String>> trackSessions() async => points.map((p) => p.sessionId).toSet().toList();
  @override
  Future<void> deleteTrackPoints(List<String> ids) async => points.removeWhere((p) => ids.contains(p.clientEventId));
  @override
  Future<int> trackPointCount() async => points.length;
  @override
  Future<String?> getKv(String key) async => kv[key];
  @override
  Future<void> setKv(String key, String? value) async => value == null ? kv.remove(key) : kv[key] = value;
  @override
  Future<void> purgeFinished(Duration age) async {
    final cut = DateTime.now().subtract(age);
    events.removeWhere((e) => e.status != OutboxStatus.pending && e.status != OutboxStatus.review && e.createdAt.isBefore(cut));
  }
}
