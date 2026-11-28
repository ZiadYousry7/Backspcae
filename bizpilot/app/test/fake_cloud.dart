import 'dart:async';

import 'package:bizpilot/cloud/app_update.dart';
import 'package:bizpilot/cloud/cloud.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/ops.dart';
import 'package:bizpilot/sync/engine.dart';
import 'package:bizpilot/sync/memory_backend.dart';

/// The "Supabase project" shared by several fake phones.
class FakeCloudWorld {
  final Map<String, String> names = {};
  final Map<String, Map<String, TeamRole>> members = {}; // business -> email -> role
  final Map<String, Map<String, TeamRole>> invites = {};
  final Map<String, MemoryServer> logs = {};
  AppConfig? config;
}

/// One phone's view of the cloud. Code "123456" always works.
class FakeCloud implements CloudService {
  FakeCloud(this.world);
  final FakeCloudWorld world;
  String? _email;
  String? _pending;
  final _signedIn = StreamController<String>.broadcast();

  @override
  Stream<String> get signedIn => _signedIn.stream;

  /// The user taps an expired or already-used sign-in link.
  void openExpiredLink() => _signedIn.addError(CloudException('bad_code'));

  /// The user taps the link in the sign-in email on this phone.
  void openEmailLink() {
    _email = _pending;
    _signedIn.add(_email!);
  }

  @override
  String? get email => _email;

  @override
  Future<void> sendCode(String email) async => _pending = email.trim().toLowerCase();

  @override
  Future<void> verifyCode(String email, String code) async {
    if (code.trim() != '123456' || _pending != email.trim().toLowerCase()) throw CloudException('bad_code');
    _email = _pending;
    _signedIn.add(_email!);
  }

  @override
  Future<void> signOut() async => _email = null;

  TeamRole? _roleIn(String b) => world.members[b]?[_email];

  @override
  Future<List<CloudBusiness>> myBusinesses() async {
    for (final e in world.invites.entries) {
      final role = e.value.remove(_email);
      if (role != null) world.members[e.key]![_email!] = role;
    }
    return [
      for (final b in world.members.keys)
        if (_roleIn(b) != null) CloudBusiness(id: b, name: world.names[b]!, currency: 'EGP', role: _roleIn(b)!),
    ];
  }

  @override
  Future<String> createBusiness(String name, {required String type, required String currency}) async {
    final id = newUuid();
    world.names[id] = name;
    world.members[id] = {_email!: TeamRole.owner};
    world.invites[id] = {};
    world.logs[id] = MemoryServer();
    return id;
  }

  @override
  Future<List<CloudMember>> team(String businessId) async => [
        for (final e in world.members[businessId]!.entries) CloudMember(email: e.key, role: e.value, invited: false, isMe: e.key == _email),
        for (final e in world.invites[businessId]!.entries) CloudMember(email: e.key, role: e.value, invited: true, isMe: false),
      ];

  @override
  Future<void> invite(String businessId, String email, TeamRole role) async {
    if (!roleAllows(_roleIn(businessId)!, 'team.manage')) throw CloudException('forbidden');
    world.invites[businessId]![email] = role;
  }

  @override
  Future<void> removeMember(String businessId, String email) async {
    world.invites[businessId]!.remove(email);
    world.members[businessId]!.remove(email);
  }

  @override
  Future<void> deleteAccount() async {
    for (final b in world.members.keys.toList()) {
      if (_roleIn(b) == TeamRole.owner) {
        world.members.remove(b);
        world.logs.remove(b);
      }
    }
    _email = null;
  }

  @override
  SyncBackend backend(String businessId) => MemoryBackend(world.logs[businessId]!, role: _roleIn(businessId)!);

  @override
  Future<AppConfig?> appConfig(String platform) async => world.config;
}
