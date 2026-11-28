import '../data/models.dart';
import '../data/ops.dart';
import 'engine.dart';

/// In-memory stand-in for the server's op log (same rules as `push_ops`:
/// one order per business, idempotent by op id, permission per op kind).
/// Used by tests and by the offline demo of the sync screen.
class MemoryServer {
  final List<RemoteOp> log = [];
  bool online = true;
  final List<void Function()> _listeners = [];

  void Function() watch(void Function() onChange) {
    _listeners.add(onChange);
    return () => _listeners.remove(onChange);
  }

  /// Simulates "push reached the server but the reply was lost".
  bool dropNextPushReply = false;

  PushResult push(List<Op> ops, TeamRole role) {
    if (!online) throw StateError('offline');
    final rejected = <String, String>{};
    for (final o in ops) {
      if (log.any((r) => r.op.id == o.id)) continue;
      final perm = opPermissions[o.kind];
      if (perm == null) {
        rejected[o.id] = 'unknown_kind';
      } else if (!roleAllows(role, perm)) {
        rejected[o.id] = 'forbidden';
      } else {
        // Stored as JSON, like the real server.
        log.add(RemoteOp(log.length + 1, Op.fromJson(o.toJson())));
      }
    }
    if (ops.isNotEmpty) {
      for (final l in List.of(_listeners)) {
        l();
      }
    }
    if (dropNextPushReply) {
      dropNextPushReply = false;
      throw StateError('reply lost');
    }
    return PushResult(rejected: rejected);
  }

  List<RemoteOp> pull(int afterSeq, int limit) {
    if (!online) throw StateError('offline');
    return log.where((r) => r.seq > afterSeq).take(limit).toList();
  }
}

class MemoryBackend implements SyncBackend {
  MemoryBackend(this.server, {this.role = TeamRole.owner});
  final MemoryServer server;
  TeamRole role;

  @override
  Future<PushResult> push(List<Op> ops) async => server.push(ops, role);

  @override
  Future<List<RemoteOp>> pull(int afterSeq, {int limit = 500}) async => server.pull(afterSeq, limit);

  @override
  void Function() watch(void Function() onChange) => server.watch(onChange);
}
