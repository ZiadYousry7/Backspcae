import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shorebird_code_push/shorebird_code_push.dart';

import '../core/app_info.dart';
import '../state/storage.dart';
import 'cloud.dart';

/// Which builds may run, as set by the owner in the cloud (`app_config`).
class AppConfig {
  const AppConfig({required this.minBuild, required this.latestBuild, this.storeUrl});
  final int minBuild;
  final int latestBuild;
  final String? storeUrl;
}

/// Over-the-air code updates (Shorebird). Only real in store builds made
/// with `shorebird release`; everywhere else it reports "unavailable".
abstract class CodePush {
  /// Downloads a newer patch if there is one. True when a patch is ready
  /// and will apply the next time the app opens.
  Future<bool> downloadUpdate();
}

class ShorebirdCodePush implements CodePush {
  @override
  Future<bool> downloadUpdate() async {
    // Debug/test runs and the web never contain the code-push engine.
    if (kIsWeb || !kReleaseMode) return false;
    final updater = ShorebirdUpdater();
    if (!updater.isAvailable) return false;
    var status = await updater.checkForUpdate();
    if (status == UpdateStatus.outdated) {
      await updater.update();
      status = await updater.checkForUpdate();
    }
    return status == UpdateStatus.restartRequired;
  }
}

final codePushProvider = Provider<CodePush>((ref) => ShorebirdCodePush());

String currentPlatform() => kIsWeb
    ? 'web'
    : defaultTargetPlatform == TargetPlatform.iOS
        ? 'ios'
        : 'android';

class AppUpdateState {
  const AppUpdateState({this.mustUpdate = false, this.newVersion = false, this.patchReady = false, this.storeUrl});

  /// This build is below the owner's minimum: block until updated.
  final bool mustUpdate;

  /// A newer store version exists (optional).
  final bool newVersion;

  /// A code-push patch is downloaded; applies on the next app start.
  final bool patchReady;
  final String? storeUrl;
}

/// Checks for updates at start-up and whenever the app comes back to the
/// foreground. Never throws; failures only go to the problem log.
class AppUpdateNotifier extends Notifier<AppUpdateState> {
  @override
  AppUpdateState build() => const AppUpdateState();

  Future<void> check() async {
    var must = state.mustUpdate, newer = state.newVersion, patch = state.patchReady;
    var url = state.storeUrl;
    final cloud = ref.read(cloudProvider);
    if (cloud != null) {
      try {
        final c = await cloud.appConfig(currentPlatform());
        if (c != null) {
          must = appBuild < c.minBuild;
          newer = appBuild < c.latestBuild;
          url = c.storeUrl;
        }
      } catch (e) {
        ref.read(storageProvider).logError('update check: $e');
      }
    }
    try {
      patch = patch || await ref.read(codePushProvider).downloadUpdate();
    } catch (e) {
      ref.read(storageProvider).logError('code push: $e');
    }
    state = AppUpdateState(mustUpdate: must, newVersion: newer, patchReady: patch, storeUrl: url);
  }
}

final appUpdateProvider = NotifierProvider<AppUpdateNotifier, AppUpdateState>(AppUpdateNotifier.new);
