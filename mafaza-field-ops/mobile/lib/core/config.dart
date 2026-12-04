import 'package:flutter/foundation.dart';

/// Build-time configuration: `flutter build apk --dart-define=API_URL=https://api.example.com/api/v1`.
class AppConfig {
  static const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:4000/api/v1');
  static const appVersion = String.fromEnvironment('APP_VERSION', defaultValue: '1.0.0');

  /// Release builds refuse plain HTTP: credentials, GPS and photos are only sent over TLS.
  static void assertSecureTransport() {
    if (kReleaseMode && !apiUrl.startsWith('https://')) {
      throw StateError('Release builds require an https:// API_URL');
    }
  }
}
