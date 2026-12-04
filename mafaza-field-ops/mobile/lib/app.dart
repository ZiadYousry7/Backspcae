import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'state/app_controller.dart';
import 'ui/home_screen.dart';
import 'ui/login_screen.dart';

class MafazaApp extends ConsumerStatefulWidget {
  const MafazaApp({super.key});
  @override
  ConsumerState<MafazaApp> createState() => _MafazaAppState();
}

class _MafazaAppState extends ConsumerState<MafazaApp> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    Future.microtask(() => ref.read(appProvider.notifier).init());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) ref.read(appProvider.notifier).onResume();
  }

  @override
  Widget build(BuildContext context) {
    final st = ref.watch(appProvider);
    return MaterialApp(
      title: 'Mafaza Field',
      debugShowCheckedModeBanner: false,
      locale: Locale(st.lang), // Arabic (RTL) by default
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      theme: ThemeData(colorSchemeSeed: const Color(0xFF0F6E56), useMaterial3: true),
      home: switch (st.phase) {
        Phase.starting => const Scaffold(body: Center(child: CircularProgressIndicator())),
        Phase.loggedOut => const LoginScreen(),
        Phase.mustChangePassword => const ChangePasswordScreen(forced: true),
        Phase.ready => const HomeShell(),
      },
    );
  }
}
