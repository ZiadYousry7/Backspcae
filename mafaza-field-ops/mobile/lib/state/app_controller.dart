import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api/api_client.dart';
import '../core/db/local_store.dart';
import '../core/i18n.dart';
import '../core/location/location_service.dart';
import '../core/sync/field_repository.dart';
import 'services.dart';

enum Phase { starting, loggedOut, mustChangePassword, ready }

const _rank = {'PLANNED': 0, 'IN_PROGRESS': 1, 'COMPLETED': 2, 'BRANCH_CLOSED': 2, 'MISSED': 2};

class AppState {
  final Phase phase;
  final String lang;
  final bool online, syncing;
  final int pending, points;
  final DateTime? lastSync, cachedAt;
  final Map<String, dynamic>? boot, summary;
  final OfflineAuthorization? offlineAuth;
  final List<OutboxItem> outbox;
  final Map<String, Map<String, dynamic>> visitLocal;

  const AppState({this.phase = Phase.starting, this.lang = 'ar', this.online = true, this.syncing = false, this.pending = 0, this.points = 0, this.lastSync, this.cachedAt,
      this.boot, this.summary, this.offlineAuth, this.outbox = const [], this.visitLocal = const {}});

  AppState copy({Phase? phase, String? lang, bool? online, bool? syncing, int? pending, int? points, DateTime? lastSync, DateTime? cachedAt, Map<String, dynamic>? boot,
          Map<String, dynamic>? summary, OfflineAuthorization? offlineAuth, bool clearAuth = false, List<OutboxItem>? outbox, Map<String, Map<String, dynamic>>? visitLocal}) =>
      AppState(
        phase: phase ?? this.phase, lang: lang ?? this.lang, online: online ?? this.online, syncing: syncing ?? this.syncing, pending: pending ?? this.pending, points: points ?? this.points,
        lastSync: lastSync ?? this.lastSync, cachedAt: cachedAt ?? this.cachedAt, boot: boot ?? this.boot, summary: summary ?? this.summary,
        offlineAuth: clearAuth ? null : (offlineAuth ?? this.offlineAuth), outbox: outbox ?? this.outbox, visitLocal: visitLocal ?? this.visitLocal,
      );

  Map<String, dynamic>? get profile => boot?['profile'];
  Map<String, dynamic>? get session {
    final s = boot?['session'] as Map<String, dynamic>?;
    if (s == null || s['status'] != 'ACTIVE') return null;
    final exp = DateTime.tryParse('${s['expiresAt']}');
    return exp != null && exp.isBefore(DateTime.now()) ? null : s;
  }
  Map<String, dynamic> get config => (boot?['config'] as Map<String, dynamic>?) ?? const {};
  List<Map<String, dynamic>> get branches => ((boot?['branches'] as List?) ?? const []).cast<Map<String, dynamic>>();
  List<Map<String, dynamic>> get skus => ((boot?['skus'] as List?) ?? const []).cast<Map<String, dynamic>>();
  /// Unit name in the current language (falls back to the code).
  String unitName(Object? code, S s) { final u = units.where((x) => x['code'] == code).firstOrNull; return u == null ? '${code ?? ''}' : s.n(u); }
  List<Map<String, dynamic>> get units => ((boot?['units'] as List?) ?? const []).cast<Map<String, dynamic>>();
  Map<String, dynamic>? branch(String id) => branches.where((b) => b['id'] == id).firstOrNull;

  OutboxItem? _event(String? cid) => cid == null ? null : outbox.where((e) => e.clientEventId == cid).firstOrNull;

  /// Today's scheduled visits, with locally recorded (not yet confirmed) progress merged in.
  List<Map<String, dynamic>> get todayVisits {
    final today = boot?['localDate'];
    return ((boot?['visits'] as List?) ?? const []).cast<Map<String, dynamic>>().where((v) => '${v['scheduledDate']}'.startsWith('$today')).map(visit).toList();
  }

  Map<String, dynamic> visit(Map<String, dynamic> v) {
    final o = visitLocal[v['id']];
    if (o == null || _event(o['cid'])?.status == OutboxStatus.rejected) return v;
    if ((_rank[o['status']] ?? 0) <= (_rank[v['status']] ?? 0)) return v;
    return {...v, 'status': o['status'], 'visitId': v['visitId'] ?? o['visitId'], 'visitClientId': v['visitClientId'] ?? o['visitClientId'], 'local': true};
  }

  /// Server visit id if known (directly, or from the outbox once an offline start was accepted).
  String? visitId(Map<String, dynamic> v) => v['visitId'] ?? _event(v['visitClientId'])?.entityId;
}

class AppController extends Notifier<AppState> {
  late final Services s;
  final List<StreamSubscription> _subs = [];
  Timer? _timer;

  @override
  AppState build() {
    s = ref.read(servicesProvider);
    ref.onDispose(() { for (final x in _subs) { x.cancel(); } _timer?.cancel(); });
    return const AppState();
  }

  // ───────────────────────── lifecycle ─────────────────────────
  Future<void> init() async {
    final lang = await s.store.getKv('lang') ?? 'ar';
    final cached = await s.store.getKv('bootstrap');
    final cachedAt = await s.store.getKv('bootstrap_at');
    final local = await s.store.getKv('visit_local');
    state = state.copy(
      lang: lang,
      boot: cached == null ? null : jsonDecode(cached),
      cachedAt: cachedAt == null ? null : DateTime.parse(cachedAt),
      offlineAuth: await s.repo.offlineAuthorization(),
      visitLocal: local == null ? {} : (jsonDecode(local) as Map).map((k, v) => MapEntry(k as String, (v as Map).cast<String, dynamic>())),
    );
    s.api.onSessionExpired = _onAuthLost;
    await s.api.loadTokens();
    _subs.add(s.sync.changes.listen((_) => _counts()));
    _subs.add(s.connectivity.listen((up) { state = state.copy(online: up); if (up) unawaited(refresh()); }));
    _timer = Timer.periodic(const Duration(minutes: 2), (_) => _tick());
    await _counts();
    if (!s.api.hasToken) { state = state.copy(phase: Phase.loggedOut); return; }
    state = state.copy(phase: (await s.store.getKv('must_change')) == '1' ? Phase.mustChangePassword : Phase.ready);
    await _resumeTracking();
    unawaited(refresh());
  }

  Future<void> onResume() async { if (state.phase == Phase.ready) await refresh(); }

  Future<void> _tick() async {
    if (state.session == null && s.tracking.running) await s.tracking.stop(); // session expired → stop recording
    if (state.phase == Phase.ready) await syncNow(quiet: true);
  }

  void _onAuthLost() { unawaited(_signedOut()); }

  Future<void> _signedOut() async {
    await s.tracking.stop();
    await s.store.setKv('must_change', null);
    state = state.copy(phase: Phase.loggedOut);
  }

  Future<void> setLang(String lang) async { await s.store.setKv('lang', lang); state = state.copy(lang: lang); }

  // ───────────────────────── auth ─────────────────────────
  Future<void> login(String username, String password) async {
    final fix = await s.location.current();
    final sig = await s.deviceSignals();
    final r = await s.api.login({
      'username': username.trim(), 'password': password, 'client': 'MOBILE',
      'device': sig.device(await s.secure.deviceUid(), s.appVersion), 'location': fix.toJson(), 'signals': sig.signals(),
    });
    final uid = r['user']?['id'] as String?;
    final owner = await s.store.getKv('owner');
    // Offline records belong to the user who signed them; never let another account submit (and lose) them.
    if (owner != null && owner != uid && await s.store.pendingCount() > 0) {
      await s.api.logout();
      throw ApiException(409, 'PENDING_OTHER_USER', 'Another user has unsynced records on this device.');
    }
    if (owner != uid) {
      await s.store.setKv('bootstrap', null);
      await s.store.setKv('visit_local', null);
      await s.repo.clearOfflineAuthorization();
      state = AppState(lang: state.lang, online: true);
    }
    await s.store.setKv('owner', uid);
    final must = r['mustChangePassword'] == true;
    await s.store.setKv('must_change', must ? '1' : null);
    state = state.copy(phase: must ? Phase.mustChangePassword : Phase.ready, online: true);
    if (!must) await refresh();
  }

  Future<void> changePassword(String current, String next) async {
    await s.api.post('/auth/change-password', {'currentPassword': current, 'newPassword': next});
    await s.store.setKv('must_change', null);
    state = state.copy(phase: Phase.ready);
    await refresh();
  }

  Future<void> logout() async {
    if (state.session != null) { try { await endSession(); } catch (_) {/* still sign out locally */} }
    await s.tracking.stop();
    await s.api.logout();
    await _signedOut();
  }

  // ───────────────────────── data ─────────────────────────
  Future<void> refresh() async {
    if (!s.api.hasToken || state.phase != Phase.ready) return;
    await syncNow(quiet: true);
    try {
      final pendingEnd = await s.store.getKv('end_pending');
      if (pendingEnd != null) {
        await s.api.post('/sessions/$pendingEnd/end', {});
        await s.store.setKv('end_pending', null);
      }
      final boot = (await s.api.get('/mobile/bootstrap') as Map).cast<String, dynamic>();
      final summary = (await s.api.get('/mobile/summary') as Map).cast<String, dynamic>();
      await s.store.setKv('bootstrap', jsonEncode(boot));
      final now = DateTime.now();
      await s.store.setKv('bootstrap_at', now.toIso8601String());
      state = state.copy(boot: boot, summary: summary, cachedAt: now, online: true);
      await _pruneLocal();
      await _renewOfflineAuthIfNeeded();
      await _resumeTracking();
    } on NetworkException {
      state = state.copy(online: false);
    }
  }

  Future<void> syncNow({bool quiet = false}) async {
    if (!s.api.hasToken) return;
    state = state.copy(syncing: true);
    try {
      final r = await s.sync.flush();
      state = state.copy(online: !r.networkError, lastSync: r.networkError ? null : DateTime.now());
    } finally {
      state = state.copy(syncing: false);
      await _counts();
    }
  }

  Future<void> _counts() async {
    state = state.copy(pending: await s.store.pendingCount() + (await s.store.pendingAttachments()).length, points: await s.store.trackPointCount(), outbox: await s.store.recentEvents());
  }

  /// Drops local visit progress once the server reflects it.
  Future<void> _pruneLocal() async {
    final server = {for (final v in ((state.boot?['visits'] as List?) ?? const [])) v['id']: v['status']};
    final next = Map.of(state.visitLocal)..removeWhere((id, o) => !server.containsKey(id) || (_rank[server[id]] ?? 0) >= (_rank[o['status']] ?? 0));
    await _saveLocal(next);
  }

  Future<void> _saveLocal(Map<String, Map<String, dynamic>> m) async {
    await s.store.setKv('visit_local', m.isEmpty ? null : jsonEncode(m));
    state = state.copy(visitLocal: m);
  }

  // ───────────────────────── work session ─────────────────────────
  Future<void> startSession() async {
    await s.location.ensurePermission(background: true);
    final fix = await s.location.current();
    final sig = await s.deviceSignals();
    final r = (await s.api.post('/sessions/start', {'location': fix.toJson(), 'signals': sig.signals()}) as Map).cast<String, dynamic>();
    final session = (r['session'] as Map).cast<String, dynamic>();
    await s.repo.saveOfflineAuthorization((r['offlineAuthorization'] as Map).cast<String, dynamic>(), session['id']);
    state = state.copy(boot: {...?state.boot, 'session': session}, offlineAuth: await s.repo.offlineAuthorization());
    await _resumeTracking(tracking: (r['tracking'] as Map?)?.cast<String, dynamic>());
    await refresh();
  }

  Future<void> endSession() async {
    final sess = state.session;
    if (sess == null) return;
    Fix? fix;
    try { fix = await s.location.current(timeout: const Duration(seconds: 10)); } catch (_) {}
    await s.tracking.stop(); // stop recording first, whatever happens next
    await syncNow(quiet: true); // upload remaining points / records while the session is still active
    try {
      await s.api.post('/sessions/${sess['id']}/end', {'location': ?fix?.toJson()});
    } on NetworkException {
      await s.store.setKv('end_pending', sess['id']); // completed on next connection
    }
    await s.repo.clearOfflineAuthorization();
    state = state.copy(boot: {...?state.boot, 'session': null}, clearAuth: true);
    await refresh();
  }

  Future<void> _resumeTracking({Map<String, dynamic>? tracking}) async {
    final sess = state.session;
    if (sess == null) { if (s.tracking.running) await s.tracking.stop(); return; }
    final c = tracking ?? state.config;
    try {
      await s.tracking.start(sess['id'], intervalSeconds: (c['intervalSeconds'] as num?)?.toInt() ?? 90, distanceFilterM: (c['distanceFilterM'] as num?)?.toInt() ?? 0);
    } catch (_) {/* permission revoked: shown on the home screen; the server marks the session stale */}
  }

  /// Offline window is renewed while online (only with an empty outbox, so no signed event is orphaned).
  Future<void> _renewOfflineAuthIfNeeded() async {
    final sess = state.session;
    if (sess == null) { if (state.offlineAuth != null) { await s.repo.clearOfflineAuthorization(); state = state.copy(clearAuth: true); } return; }
    final a = state.offlineAuth;
    final soon = a == null || a.sessionId != sess['id'] || a.expiresAt.difference(DateTime.now()) < const Duration(minutes: 60);
    if (!soon || await s.store.pendingCount() > 0) return;
    final exp = DateTime.tryParse('${sess['expiresAt']}');
    if (a != null && a.sessionId == sess['id'] && exp != null && !a.expiresAt.isBefore(exp)) return;
    try {
      final r = (await s.api.post('/sessions/${sess['id']}/offline-authorization') as Map).cast<String, dynamic>();
      await s.repo.saveOfflineAuthorization((r['offlineAuthorization'] as Map).cast<String, dynamic>(), sess['id']);
      state = state.copy(offlineAuth: await s.repo.offlineAuthorization());
    } on ApiException {/* session not active anymore: next bootstrap clears it */}
  }

  // ───────────────────────── field actions ─────────────────────────
  Future<SubmitResult> _submit(String type, String? path, Map<String, dynamic> online, Map<String, dynamic> offline, {String? attachment}) async {
    final fix = await s.location.current();
    final sig = (await s.deviceSignals()).signals();
    final r = await s.repo.submit(type: type, onlinePath: path, onlineBody: online, offlinePayload: offline, fix: fix, signals: sig, attachmentClientId: attachment);
    if (r.state == SubmitState.queued) {
      unawaited(syncNow(quiet: true)); // uploads at once if the outage was momentary; updates the online flag
    } else {
      state = state.copy(online: true);
    }
    await _counts();
    return r;
  }

  Future<SubmitResult> startVisit(Map<String, dynamic> v) async {
    final r = await _submit('VISIT_START', '/visits/start', {'scheduledVisitId': v['id']}, {'scheduledVisitId': v['id']});
    if (r.ok && r.state != SubmitState.duplicate) {
      final cid = r.state == SubmitState.queued ? r.entityId : null;
      await _saveLocal({...state.visitLocal, v['id']: {'status': 'IN_PROGRESS', 'visitId': cid == null ? r.entityId : null, 'visitClientId': cid, 'cid': cid}});
    }
    return r;
  }

  Map<String, dynamic> _visitRef(Map<String, dynamic> v) {
    final id = state.visitId(v);
    return id != null ? {'visitId': id} : {'visitClientId': v['visitClientId']};
  }

  Future<SubmitResult> completeVisit(Map<String, dynamic> v, String notes) async {
    final id = state.visitId(v);
    final n = notes.trim().isEmpty ? null : notes.trim();
    final r = await _submit('VISIT_COMPLETE', id == null ? null : '/visits/$id/complete', {'notes': ?n}, {..._visitRef(v), 'notes': ?n});
    if (r.ok) await _saveLocal({...state.visitLocal, v['id']: {...?state.visitLocal[v['id']], 'status': 'COMPLETED', 'cid': r.state == SubmitState.queued ? r.entityId : state.visitLocal[v['id']]?['cid']}});
    return r;
  }

  Future<SubmitResult> branchClosed(Map<String, dynamic> v, String reason) async {
    final body = {'scheduledVisitId': v['id'], 'reason': reason.trim()};
    final r = await _submit('BRANCH_CLOSED', '/visits/branch-closed', body, body);
    if (r.ok) await _saveLocal({...state.visitLocal, v['id']: {'status': 'BRANCH_CLOSED', 'cid': r.state == SubmitState.queued ? r.entityId : null}});
    return r;
  }

  Future<SubmitResult> recordStock(Map<String, dynamic> v, Map<String, dynamic> sku, num qty, String unit) async {
    final id = state.visitId(v);
    final base = {'skuId': sku['id'], 'quantity': qty, 'unitCode': unit};
    return _submit('STOCK', id == null ? null : '/stock', {'visitId': id, ...base}, {..._visitRef(v), ...base});
  }

  /// The photo is stored encrypted first, so it can never be separated from its record.
  Future<SubmitResult> recordOos(Map<String, dynamic> v, Map<String, dynamic> sku, String reason, String oosType, Uint8List photo, String notes) async {
    final att = await s.repo.savePhoto(photo, DateTime.now());
    String? serverAtt;
    if (state.online && await s.store.pendingCount() == 0) {
      try {
        serverAtt = await s.repo.uploadAttachment(att);
      } on NetworkException {
        // offline → the photo syncs before the record
      } on ApiException catch (e) {
        if (e.status < 500) return SubmitResult(SubmitState.rejected, code: e.code, message: e.message, messageAr: e.messageAr);
      }
    }
    final id = state.visitId(v);
    final n = notes.trim().isEmpty ? null : notes.trim();
    final base = {'skuId': sku['id'], 'reason': reason, 'oosType': oosType, 'notes': ?n};
    return _submit('OOS', id == null || serverAtt == null ? null : '/oos', {'visitId': id, ...base, 'attachmentId': serverAtt}, {..._visitRef(v), ...base, 'clientAttachmentId': att.clientAttachmentId},
        attachment: att.clientAttachmentId);
  }

  Future<List<Map<String, dynamic>>> serverHistory() async => ((await s.api.get('/mobile/history?days=7')) as List).cast<Map<String, dynamic>>();
}

final servicesProvider = Provider<Services>((_) => throw UnimplementedError('Services must be provided at startup'));
final appProvider = NotifierProvider<AppController, AppState>(AppController.new);
