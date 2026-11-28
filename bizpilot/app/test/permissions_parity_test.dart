import 'dart:io';

import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/ops.dart';
import 'package:flutter_test/flutter_test.dart';

/// The app refuses actions early using the same tables the server enforces.
/// If either side changes alone, this fails.
void main() {
  final sql = Directory('../supabase/migrations')
      .listSync()
      .whereType<File>()
      .where((f) => f.path.endsWith('.sql'))
      .map((f) => f.readAsStringSync())
      .join('\n');

  test('op kind → permission matches the server', () {
    final server = {
      for (final m in RegExp(r"when '([a-z.]+)' then '([a-z.]+)'").allMatches(sql)) m[1]!: m[2]!,
    };
    expect(server, opPermissions);
  });

  test('role → permissions matches the server', () {
    final server = <TeamRole, Set<String>>{};
    for (final m in RegExp(r"\('(owner|admin|manager|sales|inventory|finance|merchandiser)', '([a-z.*]+)'\)").allMatches(sql)) {
      server.putIfAbsent(TeamRole.values.byName(m[1]!), () => {}).add(m[2]!);
    }
    expect(server, rolePermissions);
  });
}
