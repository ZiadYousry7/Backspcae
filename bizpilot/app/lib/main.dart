import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'core/router.dart';
import 'core/theme.dart';
import 'l10n/app_localizations.dart';
import 'state/providers.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting();
  final container = ProviderContainer();
  // Shareable demo link: https://<host>/?demo=en or ?demo=ar opens the demo
  // business directly (local data only; nothing is sent anywhere).
  final demo = Uri.base.queryParameters['demo'];
  if (demo == 'en' || demo == 'ar') {
    container.read(settingsProvider.notifier).setLocale(Locale(demo!));
    container.read(ledgerProvider.notifier).loadDemo(arabic: demo == 'ar');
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
      // One deliberate midnight-blue look for every viewer.
      theme: buildTheme(),
      darkTheme: buildTheme(),
      themeMode: ThemeMode.dark,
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
