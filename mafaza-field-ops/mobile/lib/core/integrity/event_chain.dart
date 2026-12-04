import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'canonical_json.dart';

const genesis = 'GENESIS';

/// A signed, hash-chained offline field event (matches backend SyncEventDto).
class SignedEvent {
  final String clientEventId;
  final int seq;
  final String type;
  final String eventAt;
  final String prevHash;
  final String hash;
  final String signature;
  final Map<String, dynamic> payload;
  const SignedEvent({required this.clientEventId, required this.seq, required this.type, required this.eventAt, required this.prevHash, required this.hash, required this.signature, required this.payload});

  Map<String, dynamic> toJson() => {'clientEventId': clientEventId, 'seq': seq, 'type': type, 'eventAt': eventAt, 'prevHash': prevHash, 'hash': hash, 'signature': signature, 'payload': payload};
  factory SignedEvent.fromJson(Map<String, dynamic> j) => SignedEvent(
      clientEventId: j['clientEventId'], seq: j['seq'], type: j['type'], eventAt: j['eventAt'], prevHash: j['prevHash'], hash: j['hash'], signature: j['signature'], payload: Map<String, dynamic>.from(j['payload']));
}

String computeEventHash({required String prevHash, required int seq, required String clientEventId, required String type, required String eventAt, required Map<String, dynamic> payload}) =>
    sha256.convert(utf8.encode('$prevHash|$seq|$clientEventId|$type|$eventAt|${canonicalJson(payload)}')).toString();

String signHash(List<int> key, String hash) => Hmac(sha256, key).convert(utf8.encode(hash)).toString();

/// Tamper-evident chain for one offline authorization. The signing key comes from the server
/// (per session, stored only in the platform keystore) — it proves the events were produced by this
/// session on this device and were not altered or re-ordered. It does NOT prove where or when they happened.
class EventChain {
  final List<int> key;
  String lastHash;
  int lastSeq;
  EventChain({required this.key, this.lastHash = genesis, this.lastSeq = 0});

  SignedEvent append({required String clientEventId, required String type, required DateTime eventAt, required Map<String, dynamic> payload}) {
    final seq = lastSeq + 1;
    final at = isoUtc(eventAt);
    final hash = computeEventHash(prevHash: lastHash, seq: seq, clientEventId: clientEventId, type: type, eventAt: at, payload: payload);
    final e = SignedEvent(clientEventId: clientEventId, seq: seq, type: type, eventAt: at, prevHash: lastHash, hash: hash, signature: signHash(key, hash), payload: payload);
    lastHash = hash;
    lastSeq = seq;
    return e;
  }
}
