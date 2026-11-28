import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'ledger.dart';
import 'models.dart';
import 'ops.dart';

/// One Purchase Advisor line: deterministic engine output + context.
class AdvisorItem {
  AdvisorItem({required this.product, required this.supplier, required this.onHand, required this.inbound, required this.result, required this.windowDays});
  final Product product;
  final Supplier? supplier;
  final Decimal onHand;
  final Decimal inbound;
  final ReorderResult result;
  final int windowDays;
}

const int demandWindowDays = 56;

/// Builds daily net units sold (sales − returns) and in-stock flags for the
/// last [days] days, oldest first. Data source: confirmed invoices, returns
/// and the stock ledger.
({List<double> units, List<bool> inStock, int historyDays}) demandSeries(
    Ledger l, String productId, DateTime now,
    {int days = demandWindowDays}) {
  final today = dateOnly(now);
  final start = today.subtract(Duration(days: days - 1));
  final units = List<double>.filled(days, 0);
  DateTime? first;
  for (final inv in l.invoices.values) {
    if (inv.status != InvoiceStatus.confirmed) continue;
    for (final line in inv.lines) {
      if (line.productId != productId) continue;
      if (first == null || inv.date.isBefore(first)) first = inv.date;
      final idx = inv.date.difference(start).inDays;
      if (idx >= 0 && idx < days) units[idx] += line.qty.toDouble();
    }
  }
  for (final r in l.returns) {
    if (r.productId != productId) continue;
    final idx = r.date.difference(start).inDays;
    if (idx >= 0 && idx < days) units[idx] -= r.qty.toDouble();
  }
  // End-of-day stock: walk the ledger forward.
  final moves = l.movements.where((m) => m.productId == productId).toList()
    ..sort((a, b) => a.date.compareTo(b.date));
  final inStock = List<bool>.filled(days, true);
  var bal = 0.0;
  var mi = 0;
  for (var k = 0; k < days; k++) {
    final dayEnd = start.add(Duration(days: k + 1));
    while (mi < moves.length && moves[mi].date.isBefore(dayEnd)) {
      bal += moves[mi].qty.toDouble();
      mi++;
    }
    // A day with zero stock at close and no sales is treated as a stock-out day.
    inStock[k] = !(bal <= 0 && units[k] <= 0);
  }
  final history = first == null ? 0 : today.difference(first).inDays + 1;
  return (units: units, inStock: inStock, historyDays: history);
}

List<AdvisorItem> purchaseRecommendations(Ledger l, DateTime now) {
  final items = <AdvisorItem>[];
  for (final p in l.products.values.where((p) => p.active)) {
    final s = demandSeries(l, p.id, now);
    final supplier = p.supplierId == null ? null : l.suppliers[p.supplierId];
    final onHand = l.onHand(p.id);
    final inbound = l.inboundQty(p.id);
    final r = recommendReorder(ReorderInput(
      dailyNetUnits: s.units,
      inStock: s.inStock,
      historyDays: s.historyDays,
      onHand: onHand.toDouble(),
      inbound: inbound.toDouble(),
      leadTimeDays: (p.leadTimeDays ?? supplier?.leadTimeDays)?.toDouble(),
      packSize: p.caseSize.toDouble(),
      moqQty: p.moq.toDouble(),
      shelfLifeDays: p.shelfLifeDays?.toDouble(),
      maxStock: p.maxStock?.toDouble(),
      unitCost: p.avgCost > Decimal.zero ? p.avgCost : null,
      hasSupplier: supplier != null,
    ));
    items.add(AdvisorItem(
        product: p, supplier: supplier, onHand: onHand, inbound: inbound, result: r, windowDays: demandWindowDays));
  }
  int rank(Urgency u) => switch (u) { Urgency.critical => 0, Urgency.high => 1, Urgency.normal => 2, Urgency.none => 3 };
  items.sort((a, b) {
    final c = rank(a.result.urgency).compareTo(rank(b.result.urgency));
    if (c != 0) return c;
    return (a.result.daysOfCover ?? 1e9).compareTo(b.result.daysOfCover ?? 1e9);
  });
  return items;
}

/// Creates draft purchase orders (one per supplier) from selected advisor
/// items. Drafts require approval; nothing is sent to suppliers.
/// Draft purchase orders (one per supplier) for the chosen advice, as ops.
List<Op> poOpsFromAdvice(List<AdvisorItem> selected, DateTime now) {
  final bySupplier = <String, List<PoLine>>{};
  for (final it in selected) {
    if (it.supplier == null || it.result.recommendedQty <= 0) continue;
    bySupplier.putIfAbsent(it.supplier!.id, () => []).add(PoLine(
          productId: it.product.id,
          qty: Decimal.fromInt(it.result.recommendedQty),
          unitCost: it.product.avgCost,
        ));
  }
  return [
    for (final e in bySupplier.entries) Op.poCreate(supplierId: e.key, lines: e.value, date: now, fromAdvisor: true),
  ];
}

List<PurchaseOrder> draftOrdersFromAdvice(Ledger l, List<AdvisorItem> selected, DateTime now) => [
      for (final op in poOpsFromAdvice(selected, now)) applyOp(l, op).purchaseOrders[op.args['id']]!,
    ];
