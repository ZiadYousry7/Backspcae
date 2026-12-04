import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mafaza_field/app.dart';
import 'package:mafaza_field/core/i18n.dart';
import 'package:mafaza_field/state/app_controller.dart';
import 'package:material_ui/material_ui.dart';
import 'support/fake_backend.dart';

const ar = S('ar');

Future<Harness> boot(WidgetTester tester) async {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 2.6;
  addTearDown(tester.view.reset);
  final h = Harness();
  await tester.pumpWidget(ProviderScope(overrides: [servicesProvider.overrideWithValue(h.services)], child: const MafazaApp()));
  await tester.pumpAndSettle();
  return h;
}

Future<void> login(WidgetTester tester, String user) async {
  await tester.enterText(find.byKey(const Key('username')), user);
  await tester.enterText(find.byKey(const Key('password')), 'Secret-Pass1!');
  await tester.tap(find.byKey(const Key('loginBtn')));
  await tester.pumpAndSettle();
}

Future<void> tapKey(WidgetTester tester, String key) async {
  await tester.ensureVisible(find.byKey(Key(key)));
  await tester.tap(find.byKey(Key(key)));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('Arabic RTL by default; English switch on the login screen', (tester) async {
    await boot(tester);
    expect(find.text(ar.t('login')), findsWidgets);
    expect(Directionality.of(tester.element(find.byKey(const Key('username')))), TextDirection.rtl);
    await tapKey(tester, 'lang');
    expect(find.text('Sign in'), findsWidgets);
    expect(Directionality.of(tester.element(find.byKey(const Key('username')))), TextDirection.ltr);
  });

  testWidgets('device pending approval: error shown with the device ID to give the supervisor', (tester) async {
    final h = await boot(tester);
    await login(tester, 'pending');
    expect(find.text('الجهاز بانتظار الموافقة'), findsOneWidget);
    expect(find.textContaining(await h.secure.deviceUid()), findsOneWidget);
    expect(h.backend.bodies['/auth/login']!['client'], 'MOBILE');
    expect(h.backend.bodies['/auth/login']!['location'], isNotNull);
  });

  testWidgets('temporary password must be changed before work', (tester) async {
    final h = await boot(tester);
    await login(tester, 'newbie');
    expect(find.text(ar.t('mustChange')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('curPw')), 'Temp-Pass1!x');
    await tester.enterText(find.byKey(const Key('newPw')), 'weak');
    await tester.enterText(find.byKey(const Key('confPw')), 'weak');
    await tapKey(tester, 'savePw');
    expect(find.text(ar.t('pwWeak')), findsOneWidget);
    expect(h.backend.calls, isNot(contains('POST /auth/change-password')));
    await tester.enterText(find.byKey(const Key('newPw')), 'Strong-Pass9!');
    await tester.enterText(find.byKey(const Key('confPw')), 'Strong-Pass9!');
    await tapKey(tester, 'savePw');
    expect(h.backend.calls, contains('POST /auth/change-password'));
    expect(find.byKey(const Key('startSession')), findsOneWidget);
  });

  testWidgets('full field day: session → visit → stock → OOS with photo → offline record → sync → complete → end session', (tester) async {
    final h = await boot(tester);
    await login(tester, 'coord1');
    expect(find.text(ar.t('noSession')), findsOneWidget);

    // Session start → tracking on, offline authorization stored.
    await tapKey(tester, 'startSession');
    expect(find.byKey(const Key('endSession')), findsOneWidget);
    expect(h.tracking.on, isTrue);
    expect(h.tracking.session, 's1');
    expect(h.secure.m['sk_auth-1'], isNotNull);

    // Open visit, start it.
    await tapKey(tester, 'visit-sv-1');
    expect(find.text('فرع مدينة نصر'), findsWidgets);
    await tapKey(tester, 'checkLocation');
    expect(find.textContaining(ar.t('inside')), findsOneWidget);
    await tapKey(tester, 'startVisit');
    expect(h.backend.bodies['/visits/start']!['scheduledVisitId'], 'sv-1');
    expect(h.backend.bodies['/visits/start']!['clientEventId'], isNotNull);

    // Only the branch assortment is listed.
    expect(find.byKey(const Key('sku-SKU-1')), findsOneWidget);
    expect(find.byKey(const Key('sku-SKU-2')), findsNothing);

    // Negative quantity is blocked on the phone (server re-checks anyway).
    await tapKey(tester, 'sku-SKU-1');
    await tester.enterText(find.byKey(const Key('qty')), '-3');
    await tapKey(tester, 'submitRecord');
    expect(find.text(ar.t('negative')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('qty')), '2.5');
    await tapKey(tester, 'submitRecord');
    expect(find.text(ar.t('decimal')), findsOneWidget);
    expect(h.backend.calls, isNot(contains('POST /stock')));
    await tester.enterText(find.byKey(const Key('qty')), '12');
    await tapKey(tester, 'submitRecord');
    expect(h.backend.bodies['/stock']!['visitId'], 'visit-1');
    expect(h.backend.bodies['/stock']!['quantity'], 12);
    expect(find.text(ar.t('accepted')), findsOneWidget);

    // OOS: submit disabled until reason, type and a camera photo are provided.
    await tapKey(tester, 'sku-SKU-1');
    await tapKey(tester, 'tabOos');
    expect(tester.widget<FilledButton>(find.byKey(const Key('submitRecord'))).onPressed, isNull);
    await tapKey(tester, 'reason');
    await tester.tap(find.text(ar.t('r.EMPTY_SHELF')).last);
    await tester.pumpAndSettle();
    await tapKey(tester, 'oosType');
    await tester.tap(find.text(ar.t('o.ZERO_PHYSICAL_STOCK')).last);
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(find.byKey(const Key('submitRecord'))).onPressed, isNull);
    await tapKey(tester, 'takePhoto');
    await tapKey(tester, 'submitRecord');
    final c = h.backend.calls;
    expect(c.indexOf('POST /attachments'), lessThan(c.indexOf('POST /oos')));
    expect(h.backend.bodies['/oos']!['attachmentId'], 'att-1');
    expect(h.backend.bodies['/oos']!['reason'], 'EMPTY_SHELF');

    // Connection lost: the record is signed and stored on the phone, nothing is lost.
    h.backend.offline = true;
    await tapKey(tester, 'sku-SKU-1');
    await tester.enterText(find.byKey(const Key('qty')), '7');
    await tapKey(tester, 'submitRecord');
    expect(find.text(ar.t('queued')), findsOneWidget);
    expect(await h.store.pendingCount(), 1);
    final queued = h.store.events.single;
    expect(queued.type, 'STOCK');
    expect(queued.eventJson, contains('"signature"'));
    expect(find.textContaining(ar.t('pending', {'n': 1})), findsOneWidget);

    // Back online → sync now uploads it.
    h.backend.offline = false;
    await tapKey(tester, 'syncNow');
    expect(h.backend.calls, contains('POST /sync/events'));
    expect(await h.store.pendingCount(), 0);
    expect(find.textContaining(ar.t('synced')), findsOneWidget);

    // Complete the visit.
    await tapKey(tester, 'completeVisit');
    await tester.enterText(find.byKey(const Key('askText')), 'تم');
    await tapKey(tester, 'askOk');
    expect(h.backend.calls, contains('POST /visits/visit-1/complete'));
    expect(find.byKey(const Key('endSession')), findsOneWidget); // back on home

    // End session → tracking stops (acceptance #15).
    await tapKey(tester, 'endSession');
    await tapKey(tester, 'confirmYes');
    expect(h.backend.calls, contains('POST /sessions/s1/end'));
    expect(h.tracking.on, isFalse);
    expect(find.byKey(const Key('startSession')), findsOneWidget);
    expect(h.secure.m.containsKey('sk_auth-1'), isTrue); // key kept until its chain is fully synced; authorization itself cleared
    expect(await h.services.repo.offlineAuthorization(), isNull);
  });

  testWidgets('logout keeps unsynced records; another user cannot sign in over them', (tester) async {
    final h = await boot(tester);
    await login(tester, 'coord1');
    await tapKey(tester, 'startSession');
    await tapKey(tester, 'visit-sv-1');
    await tapKey(tester, 'startVisit');
    h.backend.offline = true;
    await tapKey(tester, 'sku-SKU-1');
    await tester.enterText(find.byKey(const Key('qty')), '4');
    await tapKey(tester, 'submitRecord');
    expect(await h.store.pendingCount(), 1);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    await tester.tap(find.text(ar.t('settings')));
    await tester.pumpAndSettle();
    await tapKey(tester, 'logout');
    expect(find.text(ar.t('confirmLogoutPending', {'n': 1})), findsOneWidget);
    await tapKey(tester, 'confirmYes');
    expect(find.byKey(const Key('loginBtn')), findsOneWidget);
    expect(h.tracking.on, isFalse);
    expect(await h.store.pendingCount(), 1); // never deleted

    // A different user cannot sign in on top of someone else's unsynced records.
    h.backend.offline = false;
    await login(tester, 'other');
    expect(find.text(ar.t('PENDING_OTHER_USER')), findsOneWidget);
    expect(h.backend.calls.last, 'POST /auth/logout');
    expect(find.byKey(const Key('loginBtn')), findsOneWidget);
  });

  testWidgets('offline after the offline authorization expired: blocked with a clear message, nothing stored', (tester) async {
    final h = await boot(tester);
    await login(tester, 'coord1');
    await tapKey(tester, 'startSession');
    await tapKey(tester, 'visit-sv-1');
    await tapKey(tester, 'startVisit');
    await h.store.setKv('offline_auth', '{"id":"auth-1","sessionId":"s1","expiresAt":"${DateTime.now().subtract(const Duration(minutes: 1)).toIso8601String()}"}');
    h.backend.offline = true;
    await tapKey(tester, 'sku-SKU-1');
    await tester.enterText(find.byKey(const Key('qty')), '4');
    await tapKey(tester, 'submitRecord');
    expect(find.text(ar.t('OFFLINE_AUTH_EXPIRED')), findsOneWidget);
    expect(await h.store.pendingCount(), 0);
  });
}
