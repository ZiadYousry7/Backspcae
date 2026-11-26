import 'package:decimal/decimal.dart';

import 'money.dart';

/// How a business enters prices relative to VAT.
enum TaxMode { none, exclusive, inclusive }

class InvoiceLineInput {
  InvoiceLineInput({
    required this.qty,
    required this.unitPrice,
    required this.unitCost,
    Decimal? discount,
    Decimal? taxRate,
  })  : discount = discount ?? _zero,
        taxRate = taxRate ?? _zero;

  static final Decimal _zero = Decimal.zero;

  /// Quantity in the entered unit; [unitPrice] and [unitCost] are per that unit.
  final Decimal qty;
  final Decimal unitPrice;
  final Decimal unitCost;

  /// Line discount as a fraction (0.05 = 5%).
  final Decimal discount;

  /// VAT rate as a fraction (0.14 = 14%).
  final Decimal taxRate;
}

class InvoiceLineTotals {
  const InvoiceLineTotals({
    required this.gross,
    required this.lineDiscount,
    required this.invoiceDiscount,
    required this.net,
    required this.tax,
    required this.total,
    required this.cost,
  });

  /// Gross value before discounts, excluding tax.
  final Decimal gross;
  final Decimal lineDiscount;

  /// This line's share of the invoice-level discount (excluding tax).
  final Decimal invoiceDiscount;

  /// Net sales value (after all discounts, excluding tax). This is revenue.
  final Decimal net;
  final Decimal tax;
  final Decimal total;

  /// Cost snapshot (COGS) for the line.
  final Decimal cost;

  Decimal get grossProfit => net - cost;
}

class InvoiceTotals {
  const InvoiceTotals(this.lines);

  final List<InvoiceLineTotals> lines;

  Decimal get gross => sumDecimals(lines.map((l) => l.gross));
  Decimal get discount =>
      sumDecimals(lines.map((l) => l.lineDiscount + l.invoiceDiscount));
  Decimal get net => sumDecimals(lines.map((l) => l.net));
  Decimal get tax => sumDecimals(lines.map((l) => l.tax));
  Decimal get total => sumDecimals(lines.map((l) => l.total));
  Decimal get cost => sumDecimals(lines.map((l) => l.cost));
  Decimal get grossProfit => net - cost;
  Decimal? get margin => safeDiv(grossProfit, net);
}

/// Computes invoice totals with documented rounding:
/// line amounts rounded half-away to 2 dp, invoice discount allocated
/// pro-rata by largest remainder, tax rounded per line.
///
/// In [TaxMode.inclusive] the entered prices include VAT; all returned
/// `gross`, `discount` and `net` figures are converted to tax-exclusive values
/// so KPIs are always comparable.
InvoiceTotals computeInvoice(
  List<InvoiceLineInput> lines, {
  Decimal? invoiceDiscount,
  TaxMode taxMode = TaxMode.none,
}) {
  if (lines.isEmpty) return const InvoiceTotals([]);

  final entered = <Decimal>[];
  final lineDisc = <Decimal>[];
  for (final l in lines) {
    final g = roundHalfAway(l.qty * l.unitPrice);
    final ld = roundHalfAway(g * l.discount);
    entered.add(g);
    lineDisc.add(ld);
  }
  final afterLine = [
    for (var i = 0; i < lines.length; i++) entered[i] - lineDisc[i],
  ];
  final afterLineSum = sumDecimals(afterLine);
  var invDisc = invoiceDiscount ?? Decimal.zero;
  if (invDisc < Decimal.zero) invDisc = Decimal.zero;
  if (invDisc > afterLineSum) invDisc = afterLineSum;
  final alloc = allocateProRata(invDisc, afterLine);

  final out = <InvoiceLineTotals>[];
  for (var i = 0; i < lines.length; i++) {
    final l = lines[i];
    final amount = afterLine[i] - alloc[i];
    final cost = roundHalfAway(l.qty * l.unitCost);
    switch (taxMode) {
      case TaxMode.none:
        out.add(InvoiceLineTotals(
          gross: entered[i],
          lineDiscount: lineDisc[i],
          invoiceDiscount: alloc[i],
          net: amount,
          tax: Decimal.zero,
          total: amount,
          cost: cost,
        ));
      case TaxMode.exclusive:
        final tax = roundHalfAway(amount * l.taxRate);
        out.add(InvoiceLineTotals(
          gross: entered[i],
          lineDiscount: lineDisc[i],
          invoiceDiscount: alloc[i],
          net: amount,
          tax: tax,
          total: amount + tax,
          cost: cost,
        ));
      case TaxMode.inclusive:
        final divisor = Decimal.one + l.taxRate;
        final net = roundHalfAway(safeDiv(amount, divisor)!);
        final grossEx = roundHalfAway(safeDiv(entered[i], divisor)!);
        final lineDiscEx =
            roundHalfAway(safeDiv(entered[i] - lineDisc[i], divisor)!);
        out.add(InvoiceLineTotals(
          gross: grossEx,
          lineDiscount: grossEx - lineDiscEx,
          invoiceDiscount: lineDiscEx - net,
          net: net,
          tax: amount - net,
          total: amount,
          cost: cost,
        ));
    }
  }
  return InvoiceTotals(out);
}
