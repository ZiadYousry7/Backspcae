import 'package:bizpilot/cloud/cloud.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/main.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'fake_cloud.dart';

void main() {
  setUpAll(() async => initializeDateFormatting());

  Future<void> boot(WidgetTester tester, CloudService cloud) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      key: UniqueKey(),
      overrides: [cloudProvider.overrideWithValue(cloud)],
      child: const BizPilotApp(),
    ));
    await tester.pumpAndSettle();
  }

  Future<void> signIn(WidgetTester tester, String email, {String code = '123456'}) async {
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, email);
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    expect(find.textContaining('We emailed $email'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(1), code);
    await tester.tap(find.text('Verify'));
    await tester.pumpAndSettle();
  }

  testWidgets('owner signs in, creates a cloud business; a salesperson joins on another phone', (tester) async {
    final world = FakeCloudWorld();

    // ---- Phone 1: owner
    final owner = FakeCloud(world);
    await boot(tester, owner);
    await signIn(tester, 'owner@shop.test', code: '000000');
    expect(find.text('Wrong or expired code.'), findsOneWidget, reason: 'a wrong code is refused');
    await tester.enterText(find.byType(TextField).at(1), '123456');
    await tester.tap(find.text('Verify'));
    await tester.pumpAndSettle();
    expect(find.text('Signed in as owner@shop.test'), findsOneWidget);
    expect(find.textContaining('No businesses yet'), findsOneWidget);

    await tester.tap(find.text('Create a new business'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Cloud Shop');
    await tester.tap(find.text('Create business'));
    await tester.pumpAndSettle();
    expect(find.text('Cloud Shop'), findsWidgets, reason: 'home opens on the new business');
    expect(find.text('Synced'), findsOneWidget);

    // Work: record an expense; it reaches the server after a moment.
    await tester.tap(find.text('Expense').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '250');
    await tester.tap(find.text('Save'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    final log = world.logs.values.single.log;
    expect(log.map((r) => r.op.kind), ['ledger.snapshot', 'expense.record']);

    // Invite a salesperson by email.
    final biz = world.members.keys.single;
    await owner.invite(biz, 'seller@shop.test', TeamRole.sales);

    // ---- Phone 2: salesperson
    final seller = FakeCloud(world);
    await boot(tester, seller);
    await signIn(tester, 'seller@shop.test');
    expect(find.text('Cloud Shop'), findsOneWidget);
    expect(find.text('Your role: Salesperson'), findsOneWidget);
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(find.text('Cloud Shop'), findsWidgets, reason: 'same business on the second phone');

    // A salesperson cannot change business settings: refused at once.
    GoRouter.of(tester.element(find.byType(Scaffold).last)).push('/settings');
    await tester.pumpAndSettle();
    await tester.tap(find.byType(Switch).last);
    await tester.pumpAndSettle();
    expect(find.text("Your role doesn't allow this."), findsOneWidget);
    expect(log, hasLength(2), reason: 'nothing was sent');

    await tester.pumpWidget(const SizedBox()); // closes the app (stops sync timers)
  });

  testWidgets('tapping the link in the sign-in email opens the app signed in (no code needed)', (tester) async {
    final cloud = FakeCloud(FakeCloudWorld());
    await boot(tester, cloud);
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'owner@shop.test');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    await tester.pageBack(); // the user leaves to open their email
    await tester.pumpAndSettle();
    expect(find.text('Signed in as owner@shop.test'), findsNothing);

    cloud.openEmailLink(); // ...taps the link: the phone opens BizPilot
    await tester.pumpAndSettle();
    expect(find.text('Signed in as owner@shop.test'), findsOneWidget, reason: 'taken straight to the business list');
    expect(find.text('Create a new business'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('an expired sign-in link says so and keeps the user on the sign-in screen', (tester) async {
    final cloud = FakeCloud(FakeCloudWorld());
    await boot(tester, cloud);
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    cloud.openExpiredLink();
    await tester.pumpAndSettle();
    expect(find.text('Wrong or expired code.'), findsOneWidget);
    expect(find.text('Send code'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
