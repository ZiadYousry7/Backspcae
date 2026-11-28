// Smoke test of the app's cloud code against a REAL Supabase project.
// Skipped unless BIZPILOT_LIVE_URL and BIZPILOT_LIVE_KEY are set, e.g.:
//   BIZPILOT_LIVE_URL=https://<ref>.supabase.co BIZPILOT_LIVE_KEY=sb_publishable_... flutter test test/live_supabase_test.dart
// Read-only: it never signs in, sends email or writes data.
import 'dart:io';

import 'package:bizpilot/cloud/cloud.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/ops.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  final url = Platform.environment['BIZPILOT_LIVE_URL'];
  final key = Platform.environment['BIZPILOT_LIVE_KEY'];
  final skip = url == null || key == null ? 'set BIZPILOT_LIVE_URL / BIZPILOT_LIVE_KEY to run' : null;

  late SupabaseCloud cloud;
  setUpAll(() {
    if (skip == null) cloud = SupabaseCloud(SupabaseClient(url!, key!));
  });

  test('update rules are readable before sign-in and parse', () async {
    final c = await cloud.appConfig('android');
    expect(c, isNotNull);
    expect(c!.minBuild, greaterThanOrEqualTo(0));
    expect(c.storeUrl, contains('app.bizpilot.bizpilot'));
  }, skip: skip);

  test('signed-out phones can neither push nor read business data', () async {
    expect(cloud.email, isNull);
    final backend = cloud.backend('00000000-0000-0000-0000-000000000000');
    await expectLater(backend.push([Op.customerAdd('X')]), throwsA(isA<CloudException>().having((e) => e.code, 'code', 'forbidden')));
    expect(await backend.pull(0), isEmpty);
    await expectLater(cloud.invite('00000000-0000-0000-0000-000000000000', 'a@b.co', TeamRole.sales),
        throwsA(isA<CloudException>().having((e) => e.code, 'code', 'forbidden')));
  }, skip: skip);
}
