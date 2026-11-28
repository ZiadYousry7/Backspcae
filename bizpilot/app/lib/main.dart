import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'cloud/app_update.dart';
import 'cloud/cloud.dart';
import 'core/router.dart';
import 'core/theme.dart';
import 'l10n/app_localizations.dart';
import 'shared/update_gate.dart';
import 'state/providers.dart';
import 'state/storage.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting();
  final storage = await AppStorage.open();
  // Local error log ("More → Report a problem"); a crash reporter such as
  // Sentry plugs in here once an account exists.
  final previousOnError = FlutterError.onError;
  FlutterError.onError = (details) {
    storage.logError(details.exceptionAsString());
    previousOnError?.call(details);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    storage.logError('$error');
    return false;
  };
  // Cloud sync is on only in builds made with SUPABASE_URL / SUPABASE_KEY.
  CloudService? cloud;
  if (cloudConfigured) {
    try {
      cloud = await SupabaseCloud.init();
    } catch (e) {
      storage.logError('cloud init: $e');
    }
  }
  final container = ProviderContainer(overrides: [
    storageProvider.overrideWithValue(storage),
    cloudProvider.overrideWithValue(cloud),
  ]);
  // Shareable demo link: https://<host>/?demo=en or ?demo=ar opens the demo
  // business directly (local data only; nothing is sent anywhere).
  final demo = Uri.base.queryParameters['demo'];
  if (demo == 'en' || demo == 'ar') {
    container.read(settingsProvider.notifier).setLocale(Locale(demo!));
    container.read(ledgerProvider.notifier).loadDemo(arabic: demo == 'ar');
  } else {
    container.read(settingsProvider.notifier).restore(storage.loadSettings());
    final linked = storage.loadCloud();
    final saved = storage.loadLedger();
    if (cloud != null && linked != null && cloud.email != null) {
      try {
        container.read(ledgerProvider.notifier).restoreCloud(cloud, linked);
      } catch (e) {
        storage.logError('restore cloud: $e');
      }
    } else if (saved != null) {
      container.read(ledgerProvider.notifier).restore(saved);
    }
  }
  runApp(UncontrolledProviderScope(container: container, child: const BizPilotApp()));
}

class BizPilotApp extends ConsumerStatefulWidget {
  const BizPilotApp({super.key});
  @override
  ConsumerState<BizPilotApp> createState() => _BizPilotAppState();
}

class _BizPilotAppState extends ConsumerState<BizPilotApp> {
  late final AppLifecycleListener _lifecycle;
  StreamSubscription<String>? _signIns;

  @override
  void initState() {
    super.initState();
    // Back in the foreground: sync now and look for app updates.
    _lifecycle = AppLifecycleListener(onResume: () {
      ref.read(ledgerProvider.notifier).syncNow();
      ref.read(appUpdateProvider.notifier).check();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) => ref.read(appUpdateProvider.notifier).check());
    // Tapping the sign-in link in the email opens the app signed in: take
    // the user straight to choosing their business.
    _signIns = ref.read(cloudProvider)?.signedIn.listen(
      (_) {
        if (ref.read(ledgerProvider).cloud != null) return;
        final router = ref.read(routerProvider);
        if (router.routerDelegate.currentConfiguration.uri.path != '/account') router.push('/account');
      },
      onError: (Object e) => ref.read(storageProvider).logError('sign-in link: $e'),
    );
  }

  @override
  void dispose() {
    _signIns?.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'BizPilot',
      debugShowCheckedModeBanner: false,
      // One deliberate light-blue look for every viewer.
      theme: buildTheme(),
      darkTheme: buildTheme(),
      themeMode: ThemeMode.light,
      locale: settings.locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
      ],
      routerConfig: router,
      builder: (context, child) => UpdateGate(child: child ?? const SizedBox.shrink()),
    );
  }
}
