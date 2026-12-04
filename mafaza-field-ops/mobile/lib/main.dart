import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'app.dart';
import 'core/config.dart';
import 'state/app_controller.dart';
import 'state/services.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  AppConfig.assertSecureTransport();
  final services = await Services.create();
  runApp(ProviderScope(overrides: [servicesProvider.overrideWithValue(services)], child: const MafazaApp()));
}
