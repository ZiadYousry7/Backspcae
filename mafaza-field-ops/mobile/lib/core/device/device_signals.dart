import 'dart:io';
import 'package:device_info_plus/device_info_plus.dart';

/// Device description sent at login, and integrity indicators attached to field events.
///
/// These are risk *signals* evaluated by the server together with other evidence; none of them is
/// treated as proof of fraud, and determined attackers can hide them. Play Integrity / App Attest
/// tokens are not configured in V1 (integrityVerdict = UNVERIFIED on the server).
class DeviceSignals {
  final String platform, model, osVersion;
  final bool isEmulator, isRooted;
  const DeviceSignals({required this.platform, required this.model, required this.osVersion, required this.isEmulator, required this.isRooted});

  static Future<DeviceSignals> collect() async {
    final info = DeviceInfoPlugin();
    if (Platform.isAndroid) {
      final a = await info.androidInfo;
      return DeviceSignals(platform: 'android', model: '${a.manufacturer} ${a.model}', osVersion: a.version.release, isEmulator: !a.isPhysicalDevice, isRooted: _androidRootHints(a.tags));
    }
    final i = await info.iosInfo;
    return DeviceSignals(platform: 'ios', model: i.utsname.machine, osVersion: i.systemVersion, isEmulator: !i.isPhysicalDevice, isRooted: _iosJailbreakHints());
  }

  static bool _androidRootHints(String tags) {
    if (tags.contains('test-keys')) return true;
    const paths = ['/system/xbin/su', '/system/bin/su', '/sbin/su', '/system/app/Superuser.apk', '/data/local/xbin/su', '/data/local/bin/su'];
    return paths.any((p) => File(p).existsSync());
  }

  static bool _iosJailbreakHints() {
    const paths = ['/Applications/Cydia.app', '/Library/MobileSubstrate/MobileSubstrate.dylib', '/bin/bash', '/usr/sbin/sshd', '/etc/apt', '/private/var/lib/apt/'];
    return paths.any((p) => File(p).existsSync());
  }

  Map<String, dynamic> device(String uid, String appVersion) => {'deviceUid': uid, 'platform': platform, 'model': model, 'osVersion': osVersion, 'appVersion': appVersion};
  Map<String, dynamic> signals() => {'isRooted': isRooted, 'isEmulator': isEmulator, 'deviceTime': DateTime.now().toUtc().toIso8601String()};
}
