import 'package:bizpilot/main.dart';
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
    expect(find.text('Leave this business'), findsOneWidget);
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
