import 'dart:async';
import 'dart:typed_data';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:image_picker/image_picker.dart';
import '../core/api/api_client.dart';
import '../core/config.dart';
import '../core/db/local_store.dart';
import '../core/db/sqlcipher_store.dart';
import '../core/device/device_signals.dart';
import '../core/location/location_service.dart';
import '../core/storage/secure_store.dart';
import '../core/sync/field_repository.dart';
import '../core/sync/sync_engine.dart';
import '../core/tracking/tracking_service.dart';

/// Everything the app talks to. Platform pieces (GPS, camera, device info, connectivity) are
/// injectable so the whole app flow can be exercised in widget tests without a phone.
class Services {
  final SecureStore secure;
  final LocalStore store;
  final ApiClient api;
  late final FieldRepository repo;
  late final SyncEngine sync;
  final TrackingService tracking;
  final LocationService location;
  final Future<DeviceSignals> Function() deviceSignals;
  final Future<Uint8List?> Function() takePhoto;
  final Stream<bool> connectivity;
  final String appVersion;

  Services({
    required this.secure,
    required this.store,
    required this.api,
    required this.tracking,
    required this.location,
    required this.deviceSignals,
    required this.takePhoto,
    required this.connectivity,
    this.appVersion = AppConfig.appVersion,
  }) {
    repo = FieldRepository(api, store, secure, trySync: () async { await sync.flush(); });
    sync = SyncEngine(api, store, repo);
  }

  /// Production wiring: SQLCipher database keyed by a random passphrase kept in the Keychain / Keystore.
  static Future<Services> create() async {
    final secure = SecureStore();
    final store = await SqlCipherStore.open(await secure.dbPassphrase());
    final api = ApiClient(AppConfig.apiUrl, secure);
    late final Services s;
    final tracking = TrackingService(store, () async { await s.sync.flush(); });
    s = Services(
      secure: secure, store: store, api: api, tracking: tracking, location: LocationService(),
      deviceSignals: DeviceSignals.collect,
      takePhoto: _camera,
      connectivity: Connectivity().onConnectivityChanged.map((r) => r.any((c) => c != ConnectivityResult.none)),
    );
    return s;
  }

  /// Camera only (no gallery): OOS evidence must be captured at the shelf.
  static Future<Uint8List?> _camera() async {
    final x = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 70, maxWidth: 1600, maxHeight: 1600, preferredCameraDevice: CameraDevice.rear);
    return x == null ? null : await x.readAsBytes();
  }
}
