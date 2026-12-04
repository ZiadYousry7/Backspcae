import 'package:geolocator/geolocator.dart';
import '../integrity/canonical_json.dart';

class LocationUnavailable implements Exception {
  final String reason; // SERVICE_DISABLED | PERMISSION_DENIED | PERMISSION_DENIED_FOREVER | TIMEOUT
  LocationUnavailable(this.reason);
}

/// GPS fix as sent to the server. The client reading is never trusted on its own: the server
/// re-checks accuracy, geofences, speed, clock skew and mock indicators.
class Fix {
  final double lat, lng, accuracyM;
  final double? speedMps, heading, altitude;
  final bool isMocked;
  final DateTime recordedAt;
  const Fix({required this.lat, required this.lng, required this.accuracyM, this.speedMps, this.heading, this.altitude, required this.isMocked, required this.recordedAt});
  factory Fix.fromPosition(Position p) => Fix(lat: p.latitude, lng: p.longitude, accuracyM: p.accuracy, speedMps: p.speed >= 0 ? p.speed : null, heading: p.heading >= 0 ? p.heading : null,
      altitude: p.altitude, isMocked: p.isMocked, recordedAt: p.timestamp.toUtc());
  Map<String, dynamic> toJson() => {
        'lat': lat, 'lng': lng, 'accuracyM': double.parse(accuracyM.toStringAsFixed(1)), 'isMocked': isMocked, 'recordedAt': isoUtc(recordedAt),
        if (speedMps != null) 'speedMps': double.parse(speedMps!.toStringAsFixed(2)),
        if (heading != null) 'heading': double.parse(heading!.toStringAsFixed(1)),
      };
  double distanceTo(double lat2, double lng2) => Geolocator.distanceBetween(lat, lng, lat2, lng2);
}

class LocationService {
  Future<void> ensurePermission({bool background = false}) async {
    if (!await Geolocator.isLocationServiceEnabled()) throw LocationUnavailable('SERVICE_DISABLED');
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.deniedForever) throw LocationUnavailable('PERMISSION_DENIED_FOREVER');
    if (p == LocationPermission.denied) throw LocationUnavailable('PERMISSION_DENIED');
    // "Always" lets tracking continue with the screen off during an active session. If the user only
    // grants "while in use", tracking still runs while the app (or its foreground service) is active.
    if (background && p == LocationPermission.whileInUse) await Geolocator.requestPermission();
  }

  /// Fresh high-accuracy fix; never a cached last-known position (it could be stale or replayed).
  Future<Fix> current({Duration timeout = const Duration(seconds: 25)}) async {
    await ensurePermission();
    try {
      final p = await Geolocator.getCurrentPosition(locationSettings: LocationSettings(accuracy: LocationAccuracy.best, timeLimit: timeout));
      return Fix.fromPosition(p);
    } on Exception {
      throw LocationUnavailable('TIMEOUT');
    }
  }
}
