import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'ledger.dart';
import 'models.dart';

enum RangePreset { today, last7, thisMonth, lastMonth }

class DateRange {
  const DateRange(this.start, this.endExclusive);
  final DateTime start;
  final DateTime endExclusive;
  bool contains(DateTime d) => !d.isBefore(start) && d.isBefore(endExclusive);
  int get days => endExclusive.difference(start).inDays;
}

DateRange rangeFor(RangePreset p, DateTime now) {
  final today = dateOnly(now);
  final tomorrow = today.add(const Duration(days: 1));
  switch (p) {
    case RangePreset.today:
      return DateRange(today, tomorrow);
    case RangePreset.last7:
      return DateRange(today.subtract(const Duration(days: 6)), tomorrow);
    case RangePreset.thisMonth:
      return DateRange(DateTime(now.year, now.month), tomorrow);
    case RangePreset.lastMonth:
      return DateRange(DateTime(now.year, now.month - 1), DateTime(now.year, now.month));
  }
}

/// All KPI numbers on the Command Center and P&L. Every figure is derived
/// from ledger documents, so the dashboard reconciles by construction.
class Kpis {
  Kpis({
    required this.range,
    required this.grossSales,
    required this.discounts,
    required this.returns,
    required this.netSales,
    required this.cogs,
    required this.inventoryLosses,
    required this.expenses,
    required this.collections,
    required this.invoiceCount,
    required this.costCompleteness,
    required this.cashBalance,
    required this.receivables,
    required this.overdueReceivables,
    required this.overdueCount,
    required this.payables,
    required this.inventoryValue,
    required this.lowStock,
    required this.outOfStock,
    required this.draftPos,
    required this.draftInvoices,
    required this.salesByDay,
    required this.topProducts,
    required this.expensesByCategory,
    required this.collectionsByMethod,
    required this.target,
  });

  final DateRange range;
  final Decimal grossSales;
  final Decimal discounts;
  final Decimal returns;
  final Decimal netSales;
  final Decimal cogs;
  final Decimal inventoryLosses;
  final Decimal expenses;
  final Decimal collections;
  final int invoiceCount;

  /// Share of net sales value whose cost snapshot is > 0.
  final Decimal costCompleteness;

  // Point-in-time (as of now).
  final Decimal cashBalance;
  final Decimal receivables;
  final Decimal overdueReceivables;
  final int overdueCount;
  final Decimal payables;
  final Decimal inventoryValue;
  final List<Product> lowStock;
  final List<Product> outOfStock;
  final int draftPos;
  final int draftInvoices;

  final List<(DateTime, Decimal)> salesByDay;
  final List<(Product, Decimal)> topProducts;
  final Map<String, Decimal> expensesByCategory;
  final Map<PayMethod, Decimal> collectionsByMethod;

  /// Pro-rated sales target for the range (null when no target set).
  final Decimal? target;

  Decimal get grossProfit => netSales - cogs;
  Decimal? get grossMargin => safeDiv(grossProfit, netSales);
  Decimal get operatingProfit => grossProfit - inventoryLosses - expenses;
  Decimal? get targetProgress => target == null ? null : safeDiv(netSales, target!);
  Decimal? get averageBasket =>
      invoiceCount == 0 ? null : safeDiv(netSales, Decimal.fromInt(invoiceCount));
  bool get costDataComplete => costCompleteness >= Decimal.parse('0.95');
}

Kpis computeKpis(Ledger l, DateRange r, DateTime now) {
  var gross = Decimal.zero, disc = Decimal.zero, net = Decimal.zero, cogs = Decimal.zero;
  var netWithCost = Decimal.zero;
  var count = 0;
  final byDay = <DateTime, Decimal>{};
  final byProduct = <String, Decimal>{};
  for (var d = r.start; d.isBefore(r.endExclusive); d = d.add(const Duration(days: 1))) {
    byDay[dateOnly(d)] = Decimal.zero;
  }
  for (final inv in l.invoices.values) {
    if (inv.status != InvoiceStatus.confirmed || !r.contains(inv.date)) continue;
    final t = inv.totals!;
    count++;
    gross += t.gross;
    disc += t.discount;
    net += t.net;
    cogs += t.cost;
    byDay[dateOnly(inv.date)] = (byDay[dateOnly(inv.date)] ?? Decimal.zero) + t.net;
    for (var k = 0; k < inv.lines.length; k++) {
      final lt = t.lines[k];
      byProduct[inv.lines[k].productId] = (byProduct[inv.lines[k].productId] ?? Decimal.zero) + lt.net;
      if (lt.cost > Decimal.zero) netWithCost += lt.net;
    }
  }
  var returns = Decimal.zero;
  for (final ret in l.returns) {
    if (!r.contains(ret.date)) continue;
    returns += ret.netValue;
    if (ret.restock) cogs -= ret.costValue;
    byDay[dateOnly(ret.date)] = (byDay[dateOnly(ret.date)] ?? Decimal.zero) - ret.netValue;
    byProduct[ret.productId] = (byProduct[ret.productId] ?? Decimal.zero) - ret.netValue;
  }
  net -= returns;

  var losses = Decimal.zero;
  for (final m in l.movements) {
    if (m.type == MovementType.adjustment && r.contains(m.date)) {
      losses -= roundHalfAway(m.qty * m.unitCost);
    }
  }

  final expByCat = <String, Decimal>{};
  var expenses = Decimal.zero;
  for (final e in l.expenses) {
    if (!r.contains(e.date)) continue;
    expenses += e.amount;
    expByCat[e.category] = (expByCat[e.category] ?? Decimal.zero) + e.amount;
  }

  var collections = Decimal.zero;
  final byMethod = <PayMethod, Decimal>{};
  for (final p in l.payments) {
    if (!p.inflow || !r.contains(p.date)) continue;
    collections += p.amount;
    byMethod[p.method] = (byMethod[p.method] ?? Decimal.zero) + p.amount;
  }

  var receivables = Decimal.zero, overdue = Decimal.zero;
  var overdueCount = 0;
  for (final inv in l.invoices.values) {
    if (!inv.isOpen) continue;
    receivables += inv.balance;
    if (inv.isOverdue(now)) {
      overdue += inv.balance;
      overdueCount++;
    }
  }

  var invValue = Decimal.zero;
  final low = <Product>[], out = <Product>[];
  for (final p in l.products.values.where((p) => p.active)) {
    final qty = l.onHand(p.id);
    if (qty > Decimal.zero) invValue += roundHalfAway(qty * p.avgCost);
    switch (classifyStock(available: qty, reorderPoint: p.reorderPoint, maxStock: p.maxStock)) {
      case StockStatus.out:
        out.add(p);
      case StockStatus.low:
        low.add(p);
      default:
        break;
    }
  }

  final payables = sumDecimals(l.purchaseOrders.values
      .where((p) => p.status == PoStatus.received)
      .map((p) => p.payable));

  Decimal? target;
  if (l.business.monthlySalesTarget > Decimal.zero) {
    target = roundHalfAway(
        safeDiv(l.business.monthlySalesTarget * Decimal.fromInt(r.days), Decimal.fromInt(30))!);
  }

  final top = byProduct.entries
      .where((e) => l.products.containsKey(e.key))
      .map((e) => (l.products[e.key]!, e.value))
      .toList()
    ..sort((a, b) => b.$2.compareTo(a.$2));

  return Kpis(
    range: r,
    grossSales: gross,
    discounts: disc,
    returns: returns,
    netSales: net,
    cogs: cogs,
    inventoryLosses: losses,
    expenses: expenses,
    collections: collections,
    invoiceCount: count,
    costCompleteness: safeDiv(netWithCost, net + returns) ?? Decimal.one,
    cashBalance: l.cashTotal,
    receivables: receivables,
    overdueReceivables: overdue,
    overdueCount: overdueCount,
    payables: payables,
    inventoryValue: invValue,
    lowStock: low,
    outOfStock: out,
    draftPos: l.purchaseOrders.values.where((p) => p.status == PoStatus.draft).length,
    draftInvoices: l.invoices.values.where((i) => i.status == InvoiceStatus.draft).length,
    salesByDay: [for (final e in byDay.entries) (e.key, e.value)]..sort((a, b) => a.$1.compareTo(b.$1)),
    topProducts: top.take(5).toList(),
    expensesByCategory: expByCat,
    collectionsByMethod: byMethod,
    target: target,
  );
}

Map<AgingBucket, Decimal> receivablesAging(Ledger l, DateTime now) {
  final out = {for (final b in AgingBucket.values) b: Decimal.zero};
  for (final inv in l.invoices.values.where((i) => i.isOpen)) {
    final b = agingBucket(inv.dueDate, now);
    out[b] = out[b]! + inv.balance;
  }
  return out;
}
