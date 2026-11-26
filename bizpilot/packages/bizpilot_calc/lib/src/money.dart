import 'package:decimal/decimal.dart';

/// Shorthand to build a [Decimal] from a string literal (tests, seed data).
Decimal d(String value) => Decimal.parse(value);

/// Shorthand to build a [Decimal] from an int.
Decimal di(int value) => Decimal.fromInt(value);

final Decimal _half = Decimal.parse('0.5');

/// Rounds [value] to [scale] decimal places, ties away from zero
/// (2.345 -> 2.35, -2.345 -> -2.35). This is the only rounding rule used
/// for money in BizPilot.
Decimal roundHalfAway(Decimal value, [int scale = 2]) {
  final factor = Decimal.fromBigInt(BigInt.from(10).pow(scale));
  final scaled = value * factor;
  final truncated = scaled.truncate();
  final fraction = (scaled - truncated).abs();
  var units = truncated.toBigInt();
  if (fraction >= _half) {
    units += value < Decimal.zero ? -BigInt.one : BigInt.one;
  }
  return (Decimal.fromBigInt(units) / factor).toDecimal();
}

/// Safe division. Returns `null` when [denominator] is zero so the UI can
/// show "—" instead of a misleading 0 or infinity.
Decimal? safeDiv(Decimal numerator, Decimal denominator, {int scale = 10}) {
  if (denominator == Decimal.zero) return null;
  return (numerator / denominator).toDecimal(scaleOnInfinitePrecision: scale);
}

/// Allocates [total] across [weights] pro-rata, rounding each share to
/// [scale] places and distributing the rounding residue by largest
/// remainder, so the shares always sum exactly to `roundHalfAway(total)`.
///
/// Used for invoice-level discounts and bundle revenue allocation.
List<Decimal> allocateProRata(
  Decimal total,
  List<Decimal> weights, {
  int scale = 2,
}) {
  if (weights.isEmpty) return const [];
  final target = roundHalfAway(total, scale);
  final weightSum = weights.fold(Decimal.zero, (a, b) => a + b);
  if (weightSum == Decimal.zero) {
    // Nothing to weight by: put everything on the first line.
    return [target, for (var i = 1; i < weights.length; i++) Decimal.zero];
  }
  final factor = Decimal.fromBigInt(BigInt.from(10).pow(scale));
  final targetUnits = (target * factor).toBigInt();
  final raw = <Decimal>[
    for (final w in weights)
      (target * factor * w / weightSum).toDecimal(scaleOnInfinitePrecision: 12),
  ];
  final floors = <BigInt>[
    for (final r in raw)
      r >= Decimal.zero ? r.floor().toBigInt() : r.ceil().toBigInt(),
  ];
  var residue = targetUnits - floors.fold(BigInt.zero, (a, b) => a + b);
  final order = List<int>.generate(raw.length, (i) => i)
    ..sort((a, b) {
      final ra = (raw[a] - Decimal.fromBigInt(floors[a])).abs();
      final rb = (raw[b] - Decimal.fromBigInt(floors[b])).abs();
      final cmp = rb.compareTo(ra);
      return cmp != 0 ? cmp : a.compareTo(b);
    });
  final step = residue.isNegative ? -BigInt.one : BigInt.one;
  var i = 0;
  while (residue != BigInt.zero) {
    final idx = order[i % order.length];
    floors[idx] += step;
    residue -= step;
    i++;
  }
  return [for (final f in floors) (Decimal.fromBigInt(f) / factor).toDecimal()];
}

/// Sum helper.
Decimal sumDecimals(Iterable<Decimal> values) =>
    values.fold(Decimal.zero, (a, b) => a + b);
