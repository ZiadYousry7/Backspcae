import 'dart:convert' show jsonEncode, jsonDecode;
import 'dart:typed_data';
import 'package:path/path.dart' as p;
import 'package:sqflite_sqlcipher/sqflite.dart';
import 'local_store.dart';

/// SQLCipher (AES-256) database. The passphrase is random per install and kept in the platform
/// keystore (Android Keystore / iOS Keychain) — see SecureStore.dbPassphrase().
class SqlCipherStore implements LocalStore {
  final Database db;
  SqlCipherStore._(this.db);

  static Future<SqlCipherStore> open(String passphrase) async {
    final path = p.join(await getDatabasesPath(), 'mafaza_field.db');
    final db = await openDatabase(path, password: passphrase, version: 1, onCreate: (db, v) async {
      await db.execute('''CREATE TABLE outbox (client_event_id TEXT PRIMARY KEY, authorization_id TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL,
        event_json TEXT NOT NULL, attachment_client_id TEXT, created_at INTEGER NOT NULL, status TEXT NOT NULL, code TEXT, message TEXT, entity_id TEXT, attempts INTEGER NOT NULL DEFAULT 0,
        UNIQUE (authorization_id, seq))''');
      await db.execute('CREATE INDEX outbox_status ON outbox (status, created_at)');
      await db.execute('CREATE TABLE chain_state (authorization_id TEXT PRIMARY KEY, last_hash TEXT NOT NULL, last_seq INTEGER NOT NULL)');
      await db.execute('CREATE TABLE attachments (client_attachment_id TEXT PRIMARY KEY, bytes BLOB, sha256 TEXT NOT NULL, captured_at INTEGER NOT NULL, server_id TEXT)');
      await db.execute('CREATE TABLE track_points (client_event_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, json TEXT NOT NULL, created_at INTEGER NOT NULL)');
      await db.execute('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    });
    return SqlCipherStore._(db);
  }

  static const _st = {OutboxStatus.pending: 'PENDING', OutboxStatus.accepted: 'ACCEPTED', OutboxStatus.review: 'REQUIRES_REVIEW', OutboxStatus.duplicate: 'DUPLICATE', OutboxStatus.rejected: 'REJECTED'};
  static OutboxStatus _parse(String s) => _st.entries.firstWhere((e) => e.value == s).key;

  OutboxItem _item(Map<String, Object?> r) => OutboxItem(
        clientEventId: r['client_event_id'] as String, authorizationId: r['authorization_id'] as String, seq: r['seq'] as int, type: r['type'] as String,
        eventJson: r['event_json'] as String, attachmentClientId: r['attachment_client_id'] as String?, createdAt: DateTime.fromMillisecondsSinceEpoch(r['created_at'] as int),
        status: _parse(r['status'] as String), code: r['code'] as String?, message: r['message'] as String?, entityId: r['entity_id'] as String?, attempts: r['attempts'] as int);

  @override
  Future<void> appendEvent(OutboxItem i, ChainState next) => db.transaction((tx) async {
        await tx.insert('outbox', {
          'client_event_id': i.clientEventId, 'authorization_id': i.authorizationId, 'seq': i.seq, 'type': i.type, 'event_json': i.eventJson,
          'attachment_client_id': i.attachmentClientId, 'created_at': i.createdAt.millisecondsSinceEpoch, 'status': _st[i.status], 'attempts': 0,
        });
        await tx.insert('chain_state', {'authorization_id': next.authorizationId, 'last_hash': next.lastHash, 'last_seq': next.lastSeq}, conflictAlgorithm: ConflictAlgorithm.replace);
      });

  @override
  Future<ChainState?> chainState(String id) async {
    final r = await db.query('chain_state', where: 'authorization_id = ?', whereArgs: [id]);
    return r.isEmpty ? null : ChainState(id, r.first['last_hash'] as String, r.first['last_seq'] as int);
  }

  @override
  Future<List<OutboxItem>> pendingEvents() async => (await db.query('outbox', where: 'status = ?', whereArgs: ['PENDING'], orderBy: 'created_at, seq')).map(_item).toList();
  @override
  Future<List<OutboxItem>> recentEvents({int limit = 200}) async => (await db.query('outbox', orderBy: 'created_at DESC', limit: limit)).map(_item).toList();
  @override
  Future<void> updateEvent(OutboxItem i) => db.update('outbox', {'status': _st[i.status], 'code': i.code, 'message': i.message, 'entity_id': i.entityId, 'attempts': i.attempts},
      where: 'client_event_id = ?', whereArgs: [i.clientEventId]);
  @override
  Future<int> pendingCount() async => Sqflite.firstIntValue(await db.rawQuery("SELECT count(*) FROM outbox WHERE status = 'PENDING'")) ?? 0;

  @override
  Future<void> saveAttachment(LocalAttachment a) => db.insert('attachments', {'client_attachment_id': a.clientAttachmentId, 'bytes': a.bytes, 'sha256': a.sha256, 'captured_at': a.capturedAt.millisecondsSinceEpoch, 'server_id': a.serverId},
      conflictAlgorithm: ConflictAlgorithm.replace);
  LocalAttachment _att(Map<String, Object?> r) => LocalAttachment(clientAttachmentId: r['client_attachment_id'] as String, bytes: r['bytes'] as Uint8List?, sha256: r['sha256'] as String,
      capturedAt: DateTime.fromMillisecondsSinceEpoch(r['captured_at'] as int), serverId: r['server_id'] as String?);
  @override
  Future<LocalAttachment?> attachment(String id) async {
    final r = await db.query('attachments', where: 'client_attachment_id = ?', whereArgs: [id]);
    return r.isEmpty ? null : _att(r.first);
  }
  @override
  Future<List<LocalAttachment>> pendingAttachments() async => (await db.query('attachments', where: 'server_id IS NULL', orderBy: 'captured_at')).map(_att).toList();
  /// The photo bytes are dropped from the device once the server confirms the upload.
  @override
  Future<void> markAttachmentUploaded(String id, String serverId) => db.update('attachments', {'server_id': serverId, 'bytes': null}, where: 'client_attachment_id = ?', whereArgs: [id]);

  @override
  Future<void> addTrackPoint(TrackPoint t) => db.insert('track_points', {'client_event_id': t.clientEventId, 'session_id': t.sessionId, 'json': _enc(t.json), 'created_at': DateTime.now().millisecondsSinceEpoch},
      conflictAlgorithm: ConflictAlgorithm.ignore);
  @override
  Future<List<TrackPoint>> trackPoints(String sessionId, {int limit = 500}) async =>
      (await db.query('track_points', where: 'session_id = ?', whereArgs: [sessionId], orderBy: 'created_at', limit: limit)).map((r) => TrackPoint(r['client_event_id'] as String, sessionId, _dec(r['json'] as String))).toList();
  @override
  Future<List<String>> trackSessions() async => (await db.rawQuery('SELECT DISTINCT session_id FROM track_points')).map((r) => r['session_id'] as String).toList();
  @override
  Future<void> deleteTrackPoints(List<String> ids) async {
    if (ids.isEmpty) return;
    await db.delete('track_points', where: 'client_event_id IN (${List.filled(ids.length, '?').join(',')})', whereArgs: ids);
  }
  @override
  Future<int> trackPointCount() async => Sqflite.firstIntValue(await db.rawQuery('SELECT count(*) FROM track_points')) ?? 0;

  @override
  Future<String?> getKv(String key) async => (await db.query('kv', where: 'key = ?', whereArgs: [key])).firstOrNull?['value'] as String?;
  @override
  Future<void> setKv(String key, String? value) async => value == null ? await db.delete('kv', where: 'key = ?', whereArgs: [key]) : await db.insert('kv', {'key': key, 'value': value}, conflictAlgorithm: ConflictAlgorithm.replace);

  @override
  Future<void> purgeFinished(Duration age) => db.delete('outbox', where: "status IN ('ACCEPTED','DUPLICATE','REJECTED') AND created_at < ?", whereArgs: [DateTime.now().subtract(age).millisecondsSinceEpoch]);
}

String _enc(Map<String, dynamic> m) => jsonEncode(m);
Map<String, dynamic> _dec(String s) => Map<String, dynamic>.from(jsonDecode(s));
