import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'core/router.dart';
import 'core/theme.dart';
import 'l10n/app_localizations.dart';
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
  final container = ProviderContainer(overrides: [storageProvider.overrideWithValue(storage)]);
  // Shareable demo link: https://<host>/?demo=en or ?demo=ar opens the demo
  // business directly (local data only; nothing is sent anywhere).
  final demo = Uri.base.queryParameters['demo'];
  if (demo == 'en' || demo == 'ar') {
    container.read(settingsProvider.notifier).setLocale(Locale(demo!));
    container.read(ledgerProvider.notifier).loadDemo(arabic: demo == 'ar');
  } else {
    container.read(settingsProvider.notifier).restore(storage.loadSettings());
    final saved = storage.loadLedger();
    if (saved != null) container.read(ledgerProvider.notifier).restore(saved);
  }
  runApp(UncontrolledProviderScope(container: container, child: const BizPilotApp()));
}

class BizPilotApp extends ConsumerWidget {
  const BizPilotApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
    );
  }
}
