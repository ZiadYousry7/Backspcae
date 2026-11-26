import 'package:decimal/decimal.dart';

import 'money.dart';

/// Price, margin and markup math. Margin and markup are deliberately
/// separate functions: margin divides by price, markup divides by cost.
class Pricing {
  const Pricing._();

  /// `P × (1 − d)`
  static Decimal discountedPrice(Decimal listPrice, Decimal discountFraction) =>
      listPrice * (Decimal.one - discountFraction);

  /// `p − C`
  static Decimal unitGrossProfit(Decimal netPrice, Decimal unitCost) =>
      netPrice - unitCost;

  /// `(p − C) / p`. Null when price is zero.
  static Decimal? grossMargin(Decimal netPrice, Decimal unitCost) =>
      safeDiv(netPrice - unitCost, netPrice);

  /// `(p − C) / C`. Null when cost is zero.
  static Decimal? markup(Decimal netPrice, Decimal unitCost) =>
      safeDiv(netPrice - unitCost, unitCost);

  /// `C / (1 − m)`. Null when the target margin is >= 100%.
  static Decimal? priceForTargetMargin(Decimal unitCost, Decimal margin) {
    if (margin >= Decimal.one) return null;
    return safeDiv(unitCost, Decimal.one - margin);
  }

  /// `C × (1 + u)`
  static Decimal priceForTargetMarkup(Decimal unitCost, Decimal markup) =>
      unitCost * (Decimal.one + markup);

  /// Minimum allowed price under a minimum-margin policy.
  static Decimal? priceFloor(Decimal unitCost, Decimal minMargin) =>
      priceForTargetMargin(unitCost, minMargin);
}

/// Inputs for a discount / promotion scenario on one SKU.
class DiscountScenarioInput {
  const DiscountScenarioInput({
    required this.listPrice,
    required this.unitCost,
    required this.discount,
    this.baselineQty,
    this.fixedCampaignCost,
    this.variableCostPerUnit,
    this.expectedPromoQty,
    this.minMargin,
  });

  final Decimal listPrice;
  final Decimal unitCost;

  /// Discount as a fraction (0.10 = 10%).
  final Decimal discount;

  /// Units expected over the period WITHOUT the promotion.
  final Decimal? baselineQty;
  final Decimal? fixedCampaignCost;
  final Decimal? variableCostPerUnit;

  /// User assumption: units expected WITH the promotion.
  final Decimal? expectedPromoQty;

  /// Minimum-margin policy used for the price-floor warning.
  final Decimal? minMargin;
}

class DiscountScenarioResult {
  const DiscountScenarioResult({
    required this.netPrice,
    required this.baseUnitProfit,
    required this.promoUnitProfit,
    required this.baseMargin,
    required this.promoMargin,
    required this.promoMarkup,
    required this.belowCost,
    required this.belowFloor,
    required this.priceFloor,
    required this.volumeMultiplier,
    required this.requiredUplift,
    required this.breakEvenQty,
    required this.baselineProfit,
    required this.promoProfit,
    required this.incrementalProfit,
  });

  final Decimal netPrice;
  final Decimal baseUnitProfit;
  final Decimal promoUnitProfit;
  final Decimal? baseMargin;
  final Decimal? promoMargin;
  final Decimal? promoMarkup;

  /// True when the discounted price does not cover unit cost (+ variable
  /// promo cost). No volume can recover the lost profit.
  final bool belowCost;
  final bool belowFloor;
  final Decimal? priceFloor;

  /// Units needed with the promo per unit sold without it, to keep the same
  /// gross profit. Null when [belowCost].
  final Decimal? volumeMultiplier;

  /// `volumeMultiplier − 1`.
  final Decimal? requiredUplift;

  /// `(Q_base × (P − C) + F) / (p − C − v)`. Needs [DiscountScenarioInput.baselineQty].
  final Decimal? breakEvenQty;

  final Decimal? baselineProfit;

  /// Contribution with the promo, from the user's expected promo quantity.
  final Decimal? promoProfit;
  final Decimal? incrementalProfit;
}

/// Evaluates one discount scenario. Pure and deterministic.
DiscountScenarioResult evaluateDiscount(DiscountScenarioInput i) {
  final variable = i.variableCostPerUnit ?? Decimal.zero;
  final fixed = i.fixedCampaignCost ?? Decimal.zero;
  final net = Pricing.discountedPrice(i.listPrice, i.discount);
  final baseUnit = i.listPrice - i.unitCost;
  final promoUnit = net - i.unitCost - variable;
  final belowCost = promoUnit <= Decimal.zero;
  final floor =
      i.minMargin == null ? null : Pricing.priceFloor(i.unitCost, i.minMargin!);

  Decimal? multiplier;
  Decimal? uplift;
  if (!belowCost) {
    multiplier = safeDiv(baseUnit, promoUnit);
    uplift = multiplier == null ? null : multiplier - Decimal.one;
  }

  Decimal? breakEven;
  Decimal? baselineProfit;
  if (i.baselineQty != null) {
    baselineProfit = i.baselineQty! * baseUnit;
    if (!belowCost) breakEven = safeDiv(baselineProfit + fixed, promoUnit);
  }

  Decimal? promoProfit;
  Decimal? incremental;
  if (i.expectedPromoQty != null) {
    promoProfit = i.expectedPromoQty! * promoUnit - fixed;
    if (baselineProfit != null) incremental = promoProfit - baselineProfit;
  }

  return DiscountScenarioResult(
    netPrice: net,
    baseUnitProfit: baseUnit,
    promoUnitProfit: promoUnit,
    baseMargin: Pricing.grossMargin(i.listPrice, i.unitCost),
    promoMargin: Pricing.grossMargin(net, i.unitCost),
    promoMarkup: Pricing.markup(net, i.unitCost),
    belowCost: belowCost,
    belowFloor: floor != null && net < floor,
    priceFloor: floor,
    volumeMultiplier: multiplier,
    requiredUplift: uplift,
    breakEvenQty: breakEven,
    baselineProfit: baselineProfit,
    promoProfit: promoProfit,
    incrementalProfit: incremental,
  );
}

/// Buy [buy] get [free] of the same item: effective discount `free / (buy + free)`.
Decimal buyXGetYEffectiveDiscount(int buy, int free) =>
    safeDiv(Decimal.fromInt(free), Decimal.fromInt(buy + free)) ?? Decimal.zero;
