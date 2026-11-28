import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/models.dart';
import '../data/ops.dart';
import '../sync/engine.dart';
import 'app_update.dart';

/// Cloud settings come from the build (`--dart-define`), never from the code:
///   flutter build apk --dart-define=SUPABASE_URL=https://xyz.supabase.co \
///                     --dart-define=SUPABASE_KEY=sb_publishable_...
/// The publishable (anon) key is designed to ship in apps; RLS protects data.
/// Without them the app runs in local mode exactly as before.
const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
const supabaseKey = String.fromEnvironment('SUPABASE_KEY');
bool get cloudConfigured => supabaseUrl.isNotEmpty && supabaseKey.isNotEmpty;

/// Where the sign-in link in the email sends the phone back to (must be in
/// Supabase → Authentication → URL Configuration → Redirect URLs).
const authRedirect = 'app.bizpilot.bizpilot://login-callback';

class CloudBusiness {
  const CloudBusiness({required this.id, required this.name, required this.currency, required this.role});
  final String id;
  final String name;
  final String currency;
  final TeamRole role;
}

class CloudMember {
  const CloudMember({required this.email, required this.role, required this.invited, required this.isMe});
  final String email;
  final TeamRole role;
  final bool invited;
  final bool isMe;
}

/// A cloud failure with a short code the UI translates
/// (network, bad_code, forbidden, already_member, error).
class CloudException implements Exception {
  CloudException(this.code, [this.detail]);
  final String code;
  final Object? detail;
  @override
  String toString() => 'CloudException($code${detail == null ? '' : ': $detail'})';
}

/// Everything the app needs from the cloud. [SupabaseCloud] is the real one;
/// tests use an in-memory fake.
abstract class CloudService {
  String? get email;

  /// Emits the email each time someone signs in, including by tapping the
  /// link in the sign-in email (the phone opens the app already signed in).
  Stream<String> get signedIn;

  /// Emails a sign-in link (and a 6-digit code when the template shows it).
  Future<void> sendCode(String email);
  Future<void> verifyCode(String email, String code);
  Future<void> signOut();

  /// Joins any business that invited this email, then lists mine.
  Future<List<CloudBusiness>> myBusinesses();
  Future<String> createBusiness(String name, {required String type, required String currency});
  Future<List<CloudMember>> team(String businessId);
  Future<void> invite(String businessId, String email, TeamRole role);
  Future<void> removeMember(String businessId, String email);
  Future<void> deleteAccount();
  SyncBackend backend(String businessId);

  /// The owner's update rules for this platform (readable before sign-in).
  Future<AppConfig?> appConfig(String platform);
}

/// Null when the build has no cloud settings (local mode).
final cloudProvider = Provider<CloudService?>((ref) => null);

class SupabaseCloud implements CloudService {
  SupabaseCloud(this._db);
  final SupabaseClient _db;

  static Future<SupabaseCloud> init() async {
    await Supabase.initialize(url: supabaseUrl, publishableKey: supabaseKey);
    return SupabaseCloud(Supabase.instance.client);
  }

  @override
  String? get email => _db.auth.currentUser?.email;

  Future<T> _guard<T>(Future<T> Function() f, {bool verifying = false}) async {
    try {
      return await f();
    } on AuthRetryableFetchException catch (e) {
      throw CloudException('network', e); // no connection / server unreachable
    } on AuthException catch (e) {
      if (e.statusCode == '429' || e.code == 'over_email_send_rate_limit') throw CloudException('rate_limited', e);
      if (e.statusCode == null) throw CloudException('network', e);
      throw CloudException(verifying ? 'bad_code' : 'error', e);
    } on PostgrestException catch (e) {
      final m = e.message;
      throw CloudException(
          m.contains('forbidden') || e.code == '42501'
              ? 'forbidden'
              : m.contains('already_member')
                  ? 'already_member'
                  : 'error',
          e);
    } on CloudException {
      rethrow;
    } catch (e) {
      throw CloudException('network', e);
    }
  }

  @override
  Future<void> sendCode(String email) =>
      _guard(() => _db.auth.signInWithOtp(
            email: email.trim().toLowerCase(),
            shouldCreateUser: true,
            emailRedirectTo: kIsWeb ? null : authRedirect,
          ));

  @override
  Stream<String> get signedIn => _db.auth.onAuthStateChange
      .where((s) => s.event == AuthChangeEvent.signedIn && s.session?.user.email != null)
      .map((s) => s.session!.user.email!);

  @override
  Future<void> verifyCode(String email, String code) => _guard(verifying: true, () async {
        await _db.auth.verifyOTP(email: email.trim().toLowerCase(), token: code.trim(), type: OtpType.email);
      });

  @override
  Future<void> signOut() => _guard(() => _db.auth.signOut());

  @override
  Future<List<CloudBusiness>> myBusinesses() => _guard(() async {
        await _db.rpc('accept_invitations');
        final rows = await _db.rpc('my_businesses') as List;
        return [
          for (final r in rows.cast<Map<String, dynamic>>())
            CloudBusiness(
              id: r['id'] as String,
              name: r['name'] as String,
              currency: r['currency'] as String,
              role: TeamRole.values.byName(r['role'] as String),
            ),
        ];
      });

  @override
  Future<String> createBusiness(String name, {required String type, required String currency}) => _guard(() async =>
      await _db.rpc('create_business', params: {'p_name': name, 'p_type': type, 'p_currency': currency}) as String);

  @override
  Future<List<CloudMember>> team(String businessId) => _guard(() async {
        final rows = await _db.rpc('business_team', params: {'p_business': businessId}) as List;
        return [
          for (final r in rows.cast<Map<String, dynamic>>())
            CloudMember(
              email: (r['email'] as String?) ?? '',
              role: TeamRole.values.byName(r['role'] as String),
              invited: r['status'] == 'invited',
              isMe: r['is_me'] == true,
            ),
        ];
      });

  @override
  Future<void> invite(String businessId, String email, TeamRole role) => _guard(() =>
      _db.rpc('invite_member', params: {'p_business': businessId, 'p_email': email.trim().toLowerCase(), 'p_role': role.name}));

  @override
  Future<void> removeMember(String businessId, String email) =>
      _guard(() => _db.rpc('remove_member', params: {'p_business': businessId, 'p_email': email}));

  @override
  Future<void> deleteAccount() => _guard(() async {
        await _db.rpc('delete_my_account');
        await _db.auth.signOut();
      });

  @override
  SyncBackend backend(String businessId) => _SupabaseBackend(_db, businessId, this);

  @override
  Future<AppConfig?> appConfig(String platform) => _guard(() async {
        final r = await _db.from('app_config').select().eq('platform', platform).maybeSingle();
        if (r == null) return null;
        return AppConfig(
          minBuild: (r['min_build'] as num).toInt(),
          latestBuild: (r['latest_build'] as num).toInt(),
          storeUrl: r['store_url'] as String?,
        );
      });
}

class _SupabaseBackend implements SyncBackend {
  _SupabaseBackend(this._db, this._business, this._cloud);
  final SupabaseClient _db;
  final String _business;
  final SupabaseCloud _cloud;

  @override
  Future<PushResult> push(List<Op> ops) => _cloud._guard(() async {
        final rejected = <String, String>{};
        // The server takes up to 200 ops per call.
        for (var i = 0; i < ops.length; i += 100) {
          final part = ops.sublist(i, i + 100 > ops.length ? ops.length : i + 100);
          final res = await _db.rpc('push_ops', params: {
            'p_business': _business,
            'p_ops': [for (final o in part) o.toJson()],
          }) as Map<String, dynamic>;
          for (final r in (res['rejected'] as List).cast<Map<String, dynamic>>()) {
            if (r['id'] != null) rejected[r['id'] as String] = r['reason'] as String;
          }
        }
        return PushResult(rejected: rejected);
      });

  /// Live sync: Realtime tells this phone the moment another device's op is
  /// stored (RLS limits it to my businesses). Returns the unsubscribe call.
  @override
  void Function() watch(void Function() onChange) {
    final channel = _db
        .channel('ops:$_business')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'ledger_ops',
          filter: PostgresChangeFilter(type: PostgresChangeFilterType.eq, column: 'business_id', value: _business),
          callback: (_) => onChange(),
        )
        .subscribe();
    return () => _db.removeChannel(channel);
  }

  @override
  Future<List<RemoteOp>> pull(int afterSeq, {int limit = 500}) => _cloud._guard(() async {
        final rows = await _db
            .from('ledger_ops')
            .select('seq, payload, author')
            .eq('business_id', _business)
            .gt('seq', afterSeq)
            .order('seq')
            .limit(limit);
        return [
          for (final r in rows)
            RemoteOp((r['seq'] as num).toInt(), Op.fromJson(Map<String, dynamic>.from(r['payload'] as Map)),
                author: r['author'] as String?),
        ];
      });
}
