import 'dart:io';

import 'package:bizpilot/cloud/app_update.dart';
import 'package:bizpilot/cloud/cloud.dart';
import 'package:bizpilot/core/app_info.dart';
import 'package:bizpilot/data/demo_seed.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/ops.dart';
import 'package:bizpilot/main.dart';
import 'package:bizpilot/state/providers.dart';
import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'fake_cloud.dart';

class FakeCodePush implements CodePush {
  FakeCodePush(this.ready);
  final bool ready;
  @override
  Future<bool> downloadUpdate() async => ready;
}

void main() {
  setUpAll(() async => initializeDateFormatting());

  test('version shown in the app matches pubspec (used for update checks)', () {
    final line = File('pubspec.yaml').readAsLinesSync().firstWhere((l) => l.startsWith('version:'));
    expect(line.trim(), 'version: $appVersion+$appBuild');
  });

  test('live sync: a sale on one phone reaches the other in about a second, not 30', () async {
    final world = FakeCloudWorld();
    Future<(ProviderContainer, FakeCloud)> phone(String email) async {
      final cloud = FakeCloud(world);
      await cloud.sendCode(email);
      await cloud.verifyCode(email, '123456');
      final c = ProviderContainer(overrides: [cloudProvider.overrideWithValue(cloud)]);
      addTearDown(c.dispose);
      return (c, cloud);
    }

    final (a, ownerCloud) = await phone('owner@shop.test');
    final id = await ownerCloud.createBusiness('Live Shop', type: 'retail', currency: 'EGP');
    final start = buildEmptyLedger(name: 'Live Shop', type: BusinessType.retail, currency: 'EGP', arabic: false);
    applyOp(start, Op('product.add', {
      'id': 'p_milk', 'name': 'Milk', 'sku': 'M', 'category': 'Dairy', 'price': '10', 'cost': '6',
      'caseSize': 1, 'openingQty': '20', 'moq': 0, 'date': DateTime(2026, 11, 28).toIso8601String(),
    }));
    final biz = CloudBusiness(id: id, name: 'Live Shop', currency: 'EGP', role: TeamRole.owner);
    expect(await a.read(ledgerProvider.notifier).attachCloud(ownerCloud, biz, upload: start), isTrue);

    await ownerCloud.invite(id, 'seller@shop.test', TeamRole.sales);
    final (b, sellerCloud) = await phone('seller@shop.test');
    final joined = (await sellerCloud.myBusinesses()).single;
    expect(await b.read(ledgerProvider.notifier).attachCloud(sellerCloud, joined), isTrue);

    final watch = Stopwatch()..start();
    b.read(ledgerProvider.notifier).submit(Op.saleSave(
        date: DateTime(2026, 11, 28, 12),
        confirm: true,
        lines: [InvoiceLine(productId: 'p_milk', qty: Decimal.fromInt(3), unitPrice: Decimal.fromInt(10))]));
    while (a.read(ledgerProvider).ledger!.invoices.isEmpty && watch.elapsed < const Duration(seconds: 5)) {
      await Future<void>.delayed(const Duration(milliseconds: 50));
    }
    expect(a.read(ledgerProvider).ledger!.invoices.values.single.number, 'INV-00001');
    expect(a.read(ledgerProvider).ledger!.onHand('p_milk'), Decimal.fromInt(17));
    expect(watch.elapsed, lessThan(const Duration(seconds: 3)), reason: 'pushed live, not the 30 s poll');
  });

  Future<void> boot(WidgetTester tester, FakeCloud cloud, {bool patchReady = false}) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        cloudProvider.overrideWithValue(cloud),
        codePushProvider.overrideWithValue(FakeCodePush(patchReady)),
      ],
      child: const BizPilotApp(),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('a build below the owner\'s minimum is blocked until updated', (tester) async {
    final world = FakeCloudWorld()..config = const AppConfig(minBuild: appBuild + 1, latestBuild: appBuild + 1, storeUrl: 'https://example.com/app');
    await boot(tester, FakeCloud(world));
    expect(find.text('Update required'), findsOneWidget);
    expect(find.text('Update now'), findsOneWidget);
  });

  testWidgets('a newer store version is suggested on Home, without blocking', (tester) async {
    final world = FakeCloudWorld()..config = const AppConfig(minBuild: 0, latestBuild: appBuild + 1, storeUrl: 'https://example.com/app');
    await boot(tester, FakeCloud(world));
    expect(find.text('Update required'), findsNothing);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    expect(find.text('A new version is available'), findsOneWidget);
  });

  testWidgets('a downloaded code update tells the user to reopen the app', (tester) async {
    await boot(tester, FakeCloud(FakeCloudWorld()), patchReady: true);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    expect(find.text('Update downloaded · reopen the app to apply it'), findsOneWidget);
  });

  testWidgets('up to date: no banner, no gate', (tester) async {
    final world = FakeCloudWorld()..config = const AppConfig(minBuild: appBuild, latestBuild: appBuild);
    await boot(tester, FakeCloud(world));
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    expect(find.text('Update required'), findsNothing);
    expect(find.text('A new version is available'), findsNothing);
  });
}
