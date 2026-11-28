import 'dart:async';

import '../data/ledger.dart';
import '../data/ops.dart';

/// An op as stored by the server, with its position in the business's log.
class RemoteOp {
  RemoteOp(this.seq, this.op, {this.author});
  final int seq;
  final Op op;
  final String? author;
}

/// Result of sending ops: the server may refuse some (e.g. role not allowed).
class PushResult {
  const PushResult({this.rejected = const {}});
  final Map<String, String> rejected; // op id -> reason
}

/// What the engine needs from the server for one business.
abstract class SyncBackend {
  /// Appends ops in order. Must be idempotent: an op id already stored is skipped.
  Future<PushResult> push(List<Op> ops);

  /// Ops after [afterSeq], oldest first.
  Future<List<RemoteOp>> pull(int afterSeq, {int limit = 500});

  /// Calls [onChange] whenever another device adds ops (live sync).
  /// Returns a function that stops listening.
  void Function() watch(void Function() onChange);
}

/// An op of this device that was not accepted (by the server or on replay).
class RejectedOp {
  RejectedOp(this.op, this.reason);
  final Op op;
  final String reason;
  Map<String, dynamic> toJson() => {'op': op.toJson(), 'reason': reason};
  factory RejectedOp.fromJson(Map<String, dynamic> j) =>
      RejectedOp(Op.fromJson(Map<String, dynamic>.from(j['op'] as Map)), j['reason'] as String);
}

enum SyncPhase { idle, syncing, offline, needsUpdate }

/// Local-first sync for one business.
///
/// - [confirmed]: the books after every op the server has ordered (up to [confirmedSeq]).
/// - [pending]: this device's ops not yet seen back from the server.
/// - [ledger]: what the user sees = confirmed + pending, rebuilt whenever
///   either changes, so a device's own work shows instantly, offline too.
///
/// All devices apply the same ops in the same server order with the same
/// code, so they reach the same books. An op that fails on replay (e.g. two
/// phones sold the last carton) fails identically everywhere and is skipped
/// everywhere; if it was ours it is listed in [rejected] for the user.
class SyncEngine {
  SyncEngine({
    required this.backend,
    Ledger? confirmed,
    this.confirmedSeq = 0,
    List<Op>? pending,
    List<RejectedOp>? rejected,
    Set<String>? pushed,
  })  : _confirmed = confirmed, // ignore: prefer_initializing_formals
        pending = pending ?? [],
        rejected = rejected ?? [],
        _pushed = pushed ?? {} {
    _rebuild();
  }

  final SyncBackend backend;
  Ledger? _confirmed;
  int confirmedSeq;
  final List<Op> pending;
  final List<RejectedOp> rejected;
  Ledger? _current;

  /// Pending ops the server already has (sent, not yet fetched back). The
  /// server's order decides their fate, so they are never dropped locally.
  final Set<String> _pushed;

  SyncPhase phase = SyncPhase.idle;
  DateTime? lastSyncedAt;
  Object? lastError;
  Future<bool>? _running;

  Ledger? get ledger => _current;

  /// Ids of rows touched by ops still waiting to sync.
  Set<String> get pendingTargets => {for (final o in pending) ?o.targetId};

  /// Applies a user action now (offline OK) and queues it for the server.
  /// Throws [PostingException] (nothing queued) if the action is not valid.
  void submit(Op op) {
    try {
      _current = applyOp(_current, op);
    } catch (_) {
      _rebuild(); // drop any partial change
      rethrow;
    }
    pending.add(op);
  }

  /// One round: send what is waiting, then fetch and replay everything new.
  /// Returns true when something changed. Never throws: failures set [phase].
  Future<bool> sync() => _running ??= _sync().whenComplete(() => _running = null);

  Future<bool> _sync() async {
    if (phase == SyncPhase.needsUpdate) return false;
    phase = SyncPhase.syncing;
    var changed = false;
    try {
      if (pending.isNotEmpty) {
        final sent = List.of(pending);
        final res = await backend.push(sent);
        _pushed.addAll(sent.map((o) => o.id).where((id) => !res.rejected.containsKey(id)));
        if (res.rejected.isNotEmpty) {
          for (final o in sent.where((o) => res.rejected.containsKey(o.id))) {
            rejected.add(RejectedOp(o, res.rejected[o.id]!));
          }
          pending.removeWhere((o) => res.rejected.containsKey(o.id));
          changed = true;
        }
      }
      while (true) {
        final batch = await backend.pull(confirmedSeq);
        if (batch.isEmpty) break;
        _applyRemote(batch);
        changed = true;
        if (phase == SyncPhase.needsUpdate) return true;
      }
      if (changed) _rebuild();
      phase = SyncPhase.idle;
      lastSyncedAt = DateTime.now();
      lastError = null;
    } catch (e) {
      lastError = e;
      phase = SyncPhase.offline;
      if (changed) _rebuild();
    }
    return changed;
  }

  void _applyRemote(List<RemoteOp> batch) {
    // Rollback point: rebuilt from JSON only if an op fails midway.
    Map<String, dynamic>? before = _confirmed?.toJson();
    final applied = <Op>[];
    for (final r in batch) {
      final mine = pending.any((o) => o.id == r.op.id);
      try {
        _confirmed = applyOp(_confirmed, r.op);
        applied.add(r.op);
      } on UnsupportedOp {
        phase = SyncPhase.needsUpdate; // stop here; a newer app will continue
        return;
      } catch (e) {
        _confirmed = before == null ? null : Ledger.fromJson(before);
        for (final o in applied) {
          _confirmed = applyOp(_confirmed, o);
        }
        before = _confirmed?.toJson();
        applied.clear();
        if (mine) rejected.add(RejectedOp(r.op, e is PostingException ? e.code : 'error'));
      }
      confirmedSeq = r.seq;
      pending.removeWhere((o) => o.id == r.op.id);
      _pushed.remove(r.op.id);
    }
  }

  /// current = copy of confirmed + pending ops that still apply.
  void _rebuild() {
    Ledger? cur = _confirmed == null ? null : Ledger.fromJson(_confirmed!.toJson());
    final keep = <Op>[];
    for (final o in pending) {
      Map<String, dynamic>? snap = cur?.toJson();
      try {
        cur = applyOp(cur, o);
        keep.add(o);
      } on UnsupportedOp {
        keep.add(o);
      } catch (e) {
        cur = snap == null ? null : Ledger.fromJson(snap);
        if (_pushed.contains(o.id)) {
          keep.add(o); // the server's order will settle it
        } else {
          // Overtaken by another device (e.g. stock already sold): not sent.
          rejected.add(RejectedOp(o, e is PostingException ? e.code : 'error'));
        }
      }
      snap = null;
    }
    pending
      ..clear()
      ..addAll(keep);
    _current = cur;
  }

  void clearRejected() => rejected.clear();

  // ------------------------------------------------------------ persistence

  Map<String, dynamic> toJson() => {
        'confirmedSeq': confirmedSeq,
        'confirmed': _confirmed?.toJson(),
        'pending': [for (final o in pending) o.toJson()],
        'rejected': [for (final r in rejected) r.toJson()],
        'pushed': _pushed.toList(),
        'lastSyncedAt': lastSyncedAt?.toIso8601String(),
      };

  static SyncEngine fromJson(Map<String, dynamic> j, SyncBackend backend) {
    final e = SyncEngine(
      backend: backend,
      confirmed: j['confirmed'] == null ? null : Ledger.fromJson(Map<String, dynamic>.from(j['confirmed'] as Map)),
      confirmedSeq: (j['confirmedSeq'] as num).toInt(),
      pending: [for (final o in j['pending'] as List) Op.fromJson(Map<String, dynamic>.from(o as Map))],
      rejected: [for (final r in j['rejected'] as List? ?? const []) RejectedOp.fromJson(Map<String, dynamic>.from(r as Map))],
      pushed: {for (final id in j['pushed'] as List? ?? const []) id as String},
    );
    e.lastSyncedAt = j['lastSyncedAt'] == null ? null : DateTime.parse(j['lastSyncedAt'] as String);
    return e;
  }
}
