import 'dart:async';
import 'dart:io';
import 'package:geolocator/geolocator.dart';
import 'package:uuid/uuid.dart';
import '../db/local_store.dart';
import '../location/location_service.dart';

/// Periodic location recording — only while a work session is active.
///
/// Android: runs as a foreground service with a persistent notification, so it continues when the
/// app is in the background. iOS: background location updates with the blue status indicator.
/// Neither OS guarantees continuous GPS (battery saver, force-stop, permission downgrade, no fix
/// indoors); gaps are expected and are shown to supervisors as "stale", never hidden.
class TrackingService {
  final LocalStore store;
  final Future<void> Function() onPointStored;
  StreamSubscription<Position>? _sub;
  String? _sessionId;
  DateTime? _last;
  int intervalSeconds = 90;
  TrackingService(this.store, this.onPointStored);

  bool get running => _sub != null;

  Future<void> start(String sessionId, {int intervalSeconds = 90, int distanceFilterM = 0}) async {
    if (_sessionId == sessionId && running) return;
    await stop();
    _sessionId = sessionId;
    this.intervalSeconds = intervalSeconds.clamp(60, 120); // policy: every 1–2 minutes
    final interval = Duration(seconds: this.intervalSeconds);
    final LocationSettings settings = Platform.isAndroid
        ? AndroidSettings(
            accuracy: LocationAccuracy.high, distanceFilter: distanceFilterM, intervalDuration: interval,
            foregroundNotificationConfig: const ForegroundNotificationConfig(
              notificationTitle: 'Mafaza Field — جلسة عمل نشطة', notificationText: 'Location is recorded during your work session only / يتم تسجيل الموقع أثناء الجلسة فقط',
              enableWakeLock: true, setOngoing: true),
          )
        : AppleSettings(
            accuracy: LocationAccuracy.high, distanceFilter: distanceFilterM, activityType: ActivityType.otherNavigation,
            pauseLocationUpdatesAutomatically: false, allowBackgroundLocationUpdates: true, showBackgroundLocationIndicator: true,
          );
    _sub = Geolocator.getPositionStream(locationSettings: settings).listen(_onPosition, onError: (_) {});
  }

  Future<void> _onPosition(Position p) async {
    final sid = _sessionId;
    if (sid == null) return;
    final now = DateTime.now();
    // iOS ignores the interval and reports on movement; throttle to the configured cadence.
    if (_last != null && now.difference(_last!).inSeconds < intervalSeconds - 5) return;
    _last = now;
    final fix = Fix.fromPosition(p);
    final id = const Uuid().v4();
    await store.addTrackPoint(TrackPoint(id, sid, {...fix.toJson(), 'clientEventId': id, 'source': 'PERIODIC', if (fix.altitude != null) 'altitude': fix.altitude}));
    unawaited(onPointStored());
  }

  /// Called on session end / expiry / logout / device revocation: no further points are recorded.
  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
    _sessionId = null;
    _last = null;
  }
}
