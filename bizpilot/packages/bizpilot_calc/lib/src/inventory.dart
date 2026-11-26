import 'package:decimal/decimal.dart';

import 'money.dart';

/// Moving weighted-average cost after a receipt.
///
/// `WAC_new = (max(onHand,0) × WAC + q × c) / (max(onHand,0) + q)`;
/// when on-hand is zero or negative the new average is the receipt cost.
/// Result is rounded to 4 dp (matches `numeric(18,4)`).
Decimal weightedAverageCost({
  required Decimal onHand,
  required Decimal currentAverage,
  required Decimal receivedQty,
  required Decimal receivedUnitCost,
}) {
  if (receivedQty <= Decimal.zero) return currentAverage;
  if (onHand <= Decimal.zero) return roundHalfAway(receivedUnitCost, 4);
  final value = onHand * currentAverage + receivedQty * receivedUnitCost;
  return roundHalfAway(safeDiv(value, onHand + receivedQty)!, 4);
}

/// Converts an entered quantity to the product's base unit
/// (e.g. 2 cases × 24 = 48 pieces). Conversions are always explicit.
Decimal toBaseQty(Decimal enteredQty, Decimal factorToBase) =>
    enteredQty * factorToBase;

enum StockStatus { out, low, ok, over }

/// Classifies stock for badges and alerts.
StockStatus classifyStock({
  required Decimal available,
  required Decimal reorderPoint,
  Decimal? maxStock,
}) {
  if (available <= Decimal.zero) return StockStatus.out;
  if (available <= reorderPoint) return StockStatus.low;
  if (maxStock != null && maxStock > Decimal.zero && available > maxStock) {
    return StockStatus.over;
  }
  return StockStatus.ok;
}

/// Allocates landed cost (freight, clearing…) to receipt lines by line value.
List<Decimal> allocateLandedCost(Decimal landedCost, List<Decimal> lineValues) =>
    allocateProRata(landedCost, lineValues);

/// Inventory position used for reordering: available + inbound,
/// where available = on hand − reserved.
Decimal inventoryPosition({
  required Decimal onHand,
  Decimal? reserved,
  Decimal? inbound,
}) =>
    onHand - (reserved ?? Decimal.zero) + (inbound ?? Decimal.zero);
