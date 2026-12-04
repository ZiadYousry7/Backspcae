import 'dart:async';
import 'dart:convert';
import '../api/api_client.dart';
import '../db/local_store.dart';
import 'field_repository.dart';

class SyncReport {
  int uploaded = 0, accepted = 0, review = 0, duplicate = 0, rejected = 0, retry = 0, points = 0;
  bool networkError = false;
  String? error;
  @override
  String toString() => 'uploaded=$uploaded accepted=$accepted review=$review duplicate=$duplicate rejected=$rejected retry=$retry points=$points net=$networkError';
}

/// Uploads, in order: OOS photos → signed events (per authorization, in chain order) → GPS points.
/// Runs on reconnection, on app resume, after each capture and periodically. Safe to call concurrently.
class SyncEngine {
  final ApiClient api;
  final LocalStore store;
  final FieldRepository repo;
  Future<SyncReport>? _running;
  final _changes = StreamController<SyncReport>.broadcast();
  Stream<SyncReport> get changes => _changes.stream;
  SyncEngine(this.api, this.store, this.repo);

  Future<SyncReport> flush() => _running ??= _flush().whenComplete(() => _running = null);

  Future<SyncReport> _flush() async {
    final rep = SyncReport();
    try {
      await _attachments(rep);
      await _events(rep);
      await _points(rep);
      await store.purgeFinished(const Duration(days: 30));
    } on NetworkException {
      rep.networkError = true;
    } on ApiException catch (e) {
      rep.error = e.code;
    }
    _changes.add(rep);
    return rep;
  }

  Future<void> _attachments(SyncReport rep) async {
    for (final a in await store.pendingAttachments()) {
      if (a.bytes == null) continue;
      try {
        await repo.uploadAttachment(a);
        rep.uploaded++;
      } on ApiException catch (e) {
        // A photo the server refuses (type / checksum) can never succeed; the OOS event will then be
        // rejected with a clear code instead of blocking the queue forever.
        if (e.status >= 500) rethrow;
        await store.markAttachmentUploaded(a.clientAttachmentId, 'REFUSED:${e.code}');
      }
    }
  }

  Future<void> _events(SyncReport rep) async {
    final pending = await store.pendingEvents();
    final byAuth = <String, List<OutboxItem>>{};
    for (final e in pending) { byAuth.putIfAbsent(e.authorizationId, () => []).add(e); }
    for (final entry in byAuth.entries) {
      final items = entry.value..sort((a, b) => a.seq.compareTo(b.seq));
      for (var i = 0; i < items.length; i += 100) {
        final batch = items.sublist(i, i + 100 > items.length ? items.length : i + 100);
        final r = await api.post('/sync/events', {
          'authorizationId': entry.key,
          'events': batch.map((b) => jsonDecode(b.eventJson)).toList(),
          'pendingCount': pending.length,
        }) as Map<String, dynamic>;
        final results = {for (final x in (r['results'] as List)) x['clientEventId'] as String: x as Map<String, dynamic>};
        var stop = false;
        for (final item in batch) {
          final res = results[item.clientEventId];
          item.attempts++;
          final status = res?['status'];
          item.code = res?['code'];
          item.message = res?['message'];
          item.entityId = res?['entityId'] ?? item.entityId;
          switch (status) {
            case 'ACCEPTED': item.status = OutboxStatus.accepted; rep.accepted++;
            case 'REQUIRES_REVIEW': item.status = OutboxStatus.review; rep.review++;
            case 'DUPLICATE': item.status = OutboxStatus.duplicate; rep.duplicate++;
            case 'REJECTED': item.status = OutboxStatus.rejected; rep.rejected++;
            default: rep.retry++; stop = true; // RETRY / NOT_PROCESSED: keep pending, preserve order
          }
          await store.updateEvent(item);
        }
        if (stop) break;
      }
    }
  }

  Future<void> _points(SyncReport rep) async {
    for (final sid in await store.trackSessions()) {
      while (true) {
        final pts = await store.trackPoints(sid, limit: 500);
        if (pts.isEmpty) break;
        try {
          await api.post('/tracking/locations', {'sessionId': sid, 'points': pts.map((p) => p.json).toList(), 'pendingSyncCount': await store.pendingCount(), 'appState': 'FOREGROUND'});
        } on ApiException catch (e) {
          if (e.status >= 500) rethrow;
          // Session unknown to the server / not ours: points can never be accepted.
        }
        await store.deleteTrackPoints(pts.map((p) => p.clientEventId).toList());
        rep.points += pts.length;
        if (pts.length < 500) break;
      }
    }
  }
}
