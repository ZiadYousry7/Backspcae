import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:test/test.dart';

void main() {
  group('rounding & allocation', () {
    test('half away from zero', () {
      expect(roundHalfAway(d('2.345')), d('2.35'));
      expect(roundHalfAway(d('-2.345')), d('-2.35'));
      expect(roundHalfAway(d('2.344')), d('2.34'));
      expect(roundHalfAway(d('0.005')), d('0.01'));
      expect(roundHalfAway(d('1.23456'), 4), d('1.2346'));
    });

    test('safeDiv returns null on zero', () {
      expect(safeDiv(d('1'), Decimal.zero), isNull);
      expect(safeDiv(d('1'), d('4')), d('0.25'));
    });

    test('pro-rata allocation always sums exactly', () {
      final shares = allocateProRata(d('10'), [d('1'), d('1'), d('1')]);
      expect(sumDecimals(shares), d('10'));
      expect(shares, [d('3.34'), d('3.33'), d('3.33')]);
      final s2 = allocateProRata(d('0.05'), [d('33.33'), d('33.33'), d('33.34')]);
      expect(sumDecimals(s2), d('0.05'));
    });

    test('allocation with zero weights puts amount on first line', () {
      expect(allocateProRata(d('5'), [Decimal.zero, Decimal.zero]),
          [d('5'), Decimal.zero]);
    });
  });

  group('pricing (doc §2 examples: P=100, C=70, d=10%)', () {
    final p = Pricing.discountedPrice(d('100'), d('0.10'));
    test('discounted price', () => expect(p, d('90')));
    test('unit gross profit', () => expect(Pricing.unitGrossProfit(p, d('70')), d('20')));
    test('margin is not markup', () {
      expect(roundHalfAway(Pricing.grossMargin(p, d('70'))!, 4), d('0.2222'));
      expect(roundHalfAway(Pricing.markup(p, d('70'))!, 4), d('0.2857'));
    });
    test('price for target margin / markup / floor', () {
      expect(Pricing.priceForTargetMargin(d('70'), d('0.30')), d('100'));
      expect(Pricing.priceForTargetMarkup(d('70'), d('0.30')), d('91'));
      expect(roundHalfAway(Pricing.priceFloor(d('70'), d('0.15'))!), d('82.35'));
      expect(Pricing.priceForTargetMargin(d('70'), d('1')), isNull);
    });
    test('zero price / zero cost give null, not 0', () {
      expect(Pricing.grossMargin(Decimal.zero, d('5')), isNull);
      expect(Pricing.markup(d('5'), Decimal.zero), isNull);
    });
  });

  group('discount scenario (doc §3)', () {
    test('required uplift and break-even', () {
      final r = evaluateDiscount(DiscountScenarioInput(
        listPrice: d('100'),
        unitCost: d('70'),
        discount: d('0.10'),
        baselineQty: d('100'),
        fixedCampaignCost: d('200'),
        expectedPromoQty: d('170'),
        minMargin: d('0.15'),
      ));
      expect(r.volumeMultiplier, d('1.5'));
      expect(r.requiredUplift, d('0.5'));
      expect(r.breakEvenQty, d('160'));
      expect(r.baselineProfit, d('3000'));
      expect(r.promoProfit, d('3200')); // 170×20 − 200
      expect(r.incrementalProfit, d('200'));
      expect(r.belowCost, isFalse);
      expect(r.belowFloor, isFalse);
    });

    test('discount below cost cannot be recovered by volume', () {
      final r = evaluateDiscount(DiscountScenarioInput(
          listPrice: d('100'), unitCost: d('70'), discount: d('0.30')));
      expect(r.belowCost, isTrue);
      expect(r.volumeMultiplier, isNull);
      expect(r.breakEvenQty, isNull);
    });

    test('floor warning', () {
      final r = evaluateDiscount(DiscountScenarioInput(
          listPrice: d('100'), unitCost: d('70'), discount: d('0.20'), minMargin: d('0.15')));
      expect(r.belowFloor, isTrue); // 80 < 82.35
    });

    test('buy 2 get 1', () {
      expect(roundHalfAway(buyXGetYEffectiveDiscount(2, 1), 4), d('0.3333'));
    });
  });

  group('invoice totals', () {
    test('no tax, line + invoice discount, cost snapshot', () {
      final t = computeInvoice([
        InvoiceLineInput(qty: d('3'), unitPrice: d('10'), unitCost: d('6'), discount: d('0.10')),
        InvoiceLineInput(qty: d('1'), unitPrice: d('15'), unitCost: d('9')),
      ], invoiceDiscount: d('5'));
      expect(t.gross, d('45'));
      expect(t.lines[0].lineDiscount, d('3'));
      expect(t.net, d('37')); // 45 − 3 − 5
      expect(t.discount, d('8'));
      expect(t.cost, d('27'));
      expect(t.grossProfit, d('10'));
      expect(t.total, t.net);
    });

    test('exclusive tax 14%', () {
      final t = computeInvoice(
        [InvoiceLineInput(qty: d('2'), unitPrice: d('50'), unitCost: d('30'), taxRate: d('0.14'))],
        taxMode: TaxMode.exclusive,
      );
      expect(t.net, d('100'));
      expect(t.tax, d('14'));
      expect(t.total, d('114'));
    });

    test('inclusive tax 14% keeps KPIs tax-exclusive', () {
      final t = computeInvoice(
        [InvoiceLineInput(qty: d('1'), unitPrice: d('114'), unitCost: d('60'), taxRate: d('0.14'))],
        taxMode: TaxMode.inclusive,
      );
      expect(t.total, d('114'));
      expect(t.net, d('100'));
      expect(t.tax, d('14'));
      expect(t.grossProfit, d('40'));
    });

    test('invoice discount larger than invoice is capped', () {
      final t = computeInvoice(
          [InvoiceLineInput(qty: d('1'), unitPrice: d('10'), unitCost: d('5'))],
          invoiceDiscount: d('50'));
      expect(t.net, Decimal.zero);
    });
  });

  group('inventory', () {
    test('weighted average cost', () {
      expect(
        weightedAverageCost(
            onHand: d('10'), currentAverage: d('5'), receivedQty: d('10'), receivedUnitCost: d('7')),
        d('6'),
      );
    });
    test('WAC resets on zero/negative stock', () {
      expect(
        weightedAverageCost(
            onHand: d('-2'), currentAverage: d('5'), receivedQty: d('10'), receivedUnitCost: d('7')),
        d('7'),
      );
    });
    test('unit conversion and status', () {
      expect(toBaseQty(d('2'), d('24')), d('48'));
      expect(classifyStock(available: Decimal.zero, reorderPoint: d('5')), StockStatus.out);
      expect(classifyStock(available: d('5'), reorderPoint: d('5')), StockStatus.low);
      expect(classifyStock(available: d('50'), reorderPoint: d('5'), maxStock: d('40')),
          StockStatus.over);
    });
  });

  group('reorder engine', () {
    test('steady demand: ROP, order-up-to, pack rounding', () {
      final r = recommendReorder(ReorderInput(
        dailyNetUnits: List.filled(56, 10),
        onHand: 50,
        inbound: 20,
        leadTimeDays: 5,
        packSize: 12,
        unitCost: d('20'),
      ));
      expect(r.avgDailyDemand, 10);
      expect(r.safetyStock, 0); // no variability
      expect(r.reorderPoint, 50);
      expect(r.orderUpTo, 120);
      expect(r.rawQty, 50); // 120 − (50 + 20)
      expect(r.recommendedQty, 60); // rounded up to pack of 12
      expect(r.orderValue, d('1200'));
      expect(r.urgency, Urgency.high); // cover 5 days == lead → not < lead
      expect(r.confidence.wape, 0);
      expect(r.confidence.label, ConfidenceLabel.high);
    });

    test('critical when cover below lead time; missing lead time flagged', () {
      final r = recommendReorder(ReorderInput(
          dailyNetUnits: List.filled(30, 4), onHand: 8, unitCost: d('3')));
      expect(r.urgency, Urgency.critical);
      expect(r.missingInputs, contains('lead_time'));
      expect(r.assumptions, contains('lead_time_default:7'));
    });

    test('stock-out days excluded from demand', () {
      final r = recommendReorder(ReorderInput(
        dailyNetUnits: [10, 10, 0, 0, 10, 10],
        inStock: [true, true, false, false, true, true],
        onHand: 0,
        leadTimeDays: 2,
      ));
      expect(r.avgDailyDemand, 10);
      expect(r.assumptions.any((a) => a.startsWith('stockout_days_excluded')), isTrue);
      expect(r.missingInputs, contains('unit_cost'));
      expect(r.confidence.label, ConfidenceLabel.low);
    });

    test('MOQ and shelf-life cap', () {
      final r = recommendReorder(ReorderInput(
        dailyNetUnits: List.filled(60, 2),
        onHand: 0,
        leadTimeDays: 3,
        moqQty: 100,
        shelfLifeDays: 30,
        unitCost: d('1'),
      ));
      // raw 20 → MOQ 100 → capped by shelf life 2×(30−7)=46
      expect(r.recommendedQty, 46);
      expect(r.assumptions, contains('shelf_life_cap'));
    });

    test('inbound already covering demand → no urgency', () {
      final r = recommendReorder(ReorderInput(
          dailyNetUnits: List.filled(56, 10), onHand: 40, inbound: 200, leadTimeDays: 5, unitCost: d('1')));
      expect(r.recommendedQty, 0);
      expect(r.urgency, Urgency.none);
    });

    test('no demand → no order', () {
      final r = recommendReorder(
          ReorderInput(dailyNetUnits: List.filled(30, 0), onHand: 5, leadTimeDays: 3));
      expect(r.recommendedQty, 0);
      expect(r.urgency, Urgency.none);
    });
  });

  group('receivables', () {
    test('aging buckets', () {
      final asOf = DateTime(2026, 6, 30);
      expect(agingBucket(DateTime(2026, 7, 1), asOf), AgingBucket.current);
      expect(agingBucket(DateTime(2026, 6, 20), asOf), AgingBucket.d1to30);
      expect(agingBucket(DateTime(2026, 5, 15), asOf), AgingBucket.d31to60);
      expect(agingBucket(DateTime(2026, 1, 1), asOf), AgingBucket.over90);
    });
    test('payment status and FIFO allocation', () {
      expect(paymentStatus(d('100'), Decimal.zero), PaymentStatus.unpaid);
      expect(paymentStatus(d('100'), d('40')), PaymentStatus.partiallyPaid);
      expect(paymentStatus(d('100'), d('100')), PaymentStatus.paid);
      final a = allocatePaymentFifo(d('150'), [d('100'), d('80')]);
      expect(a.applied, [d('100'), d('50')]);
      expect(a.credit, Decimal.zero);
      final b = allocatePaymentFifo(d('200'), [d('100'), d('80')]);
      expect(b.credit, d('20'));
    });
  });
}
