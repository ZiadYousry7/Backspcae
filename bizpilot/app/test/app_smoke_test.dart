import 'package:bizpilot/features/home/home_screen.dart';
import 'package:bizpilot/features/sales/sales_screen.dart';
import 'package:bizpilot/main.dart';
import 'package:flutter/rendering.dart' show RenderAnimatedOpacity;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  setUpAll(() async => initializeDateFormatting());

  Future<void> boot(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    // Reduce motion: looping ambient animations stop, so pumpAndSettle settles.
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const ProviderScope(child: BizPilotApp()));
    await tester.pumpAndSettle();
  }

  testWidgets('onboarding → demo → all tabs render (English, LTR)', (tester) async {
    await boot(tester);
    expect(find.text('Your business. One dashboard.'), findsOneWidget);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    expect(find.text('Delta Food Distribution'), findsOneWidget);
    expect(find.text('Net sales'), findsWidgets);
    for (final tab in ['Sales', 'Inventory', 'Finance', 'Home']) {
      await tester.tap(find.text(tab).last);
      await tester.pumpAndSettle();
    }
    // Easy Access: the centre "+" opens every quick action.
    await tester.tap(find.byTooltip('Quick access'));
    await tester.pumpAndSettle();
    expect(find.text('Purchase Advisor'), findsOneWidget);
    await tester.tap(find.text('More').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Leave this business'), 200, scrollable: find.byType(Scrollable).last);
    expect(find.text('Leave this business'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('switching tabs fully hides the previous tab (no overlap)', (tester) async {
    await boot(tester);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    double opacityOf(Type screen) => tester
        .renderObject<RenderAnimatedOpacity>(find.ancestor(of: find.byType(screen), matching: find.byType(AnimatedOpacity)).first)
        .opacity
        .value;
    await tester.tap(find.text('Sales').last);
    await tester.pumpAndSettle();
    expect(opacityOf(SalesScreen), 1);
    expect(opacityOf(HomeScreen), 0, reason: 'the tab you leave must fade out completely');
    await tester.tap(find.text('Home').last);
    await tester.pumpAndSettle();
    expect(opacityOf(HomeScreen), 1);
    expect(opacityOf(SalesScreen), 0);
  });

  testWidgets('new screens open: stock count, team, data & privacy, legal, support', (tester) async {
    await boot(tester);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Inventory').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Stock count'));
    await tester.pumpAndSettle();
    expect(find.text('Post count'), findsOneWidget);
    // A count no demo product can have, whatever today's simulated stock is.
    await tester.enterText(find.byType(TextField).at(1), '99999');
    await tester.pumpAndSettle();
    expect(find.textContaining('Difference: 1'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Home').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Quick access'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('More').last);
    await tester.pumpAndSettle();
    for (final (tile, expected) in [
      ('Team & roles', 'Invite member'),
      ('Data & privacy', 'Back up data'),
      ('Report a problem', 'Version 0.8.0'),
    ]) {
      await tester.scrollUntilVisible(find.text(tile).first, 200, scrollable: find.byType(Scrollable).last);
      await tester.tap(find.text(tile).first);
      await tester.pumpAndSettle();
      expect(find.text(expected), findsWidgets, reason: tile);
      await tester.pageBack();
      await tester.pumpAndSettle();
    }
    await tester.scrollUntilVisible(find.text('Privacy policy'), 200, scrollable: find.byType(Scrollable).last);
    await tester.tap(find.text('Privacy policy'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Last updated'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Arabic switches the whole app to RTL', (tester) async {
    await boot(tester);
    await tester.tap(find.text('العربية'));
    await tester.pumpAndSettle();
    expect(find.text('أعمالك. في لوحة واحدة.'), findsOneWidget);
    await tester.tap(find.text('جرّب نشاطًا تجريبيًا'));
    await tester.pumpAndSettle();
    expect(find.text('دلتا لتوزيع المواد الغذائية'), findsOneWidget);
    final dir = Directionality.of(tester.element(find.text('صافي المبيعات').first));
    expect(dir, TextDirection.rtl);
  });

  testWidgets('recommendation card opens the purchase advisor', (tester) async {
    await boot(tester);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    // Today's recommendation card leads straight to the Purchase Advisor.
    await tester.tap(find.text('Review'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Create draft orders'), findsOneWidget);
    expect(find.text('Order now'), findsWidgets);
  });

  testWidgets('recording an expense shows the success animation, then it clears', (tester) async {
    await boot(tester);
    await tester.tap(find.text('Explore a demo business'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Expense').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '250');
    await tester.tap(find.text('Save'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Saved'), findsOneWidget);
    await tester.pumpAndSettle();
    expect(find.text('Saved'), findsNothing);
  });
}
