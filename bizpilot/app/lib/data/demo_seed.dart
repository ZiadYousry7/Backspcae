import 'dart:math';

import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'ledger.dart';
import 'models.dart';

class _Spec {
  const _Spec(this.en, this.ar, this.sku, this.catEn, this.catAr, this.price, this.cost, this.caseSize,
      this.supplier, this.shelfLife, this.weight, {this.maxCases = 3});
  final String en, ar, sku, catEn, catAr;
  final String price, cost;
  final int caseSize;
  final int supplier;
  final int? shelfLife;
  final int weight;
  final int maxCases;
}

const _specs = <_Spec>[
  _Spec('UHT Milk 1L', 'حليب طويل الأجل ١ لتر', 'DAI-001', 'Dairy', 'ألبان', '38', '31.5', 12, 0, 90, 10),
  _Spec('Orange Juice 1L', 'عصير برتقال ١ لتر', 'BEV-002', 'Beverages', 'مشروبات', '42', '33', 12, 0, 180, 6),
  _Spec('Basmati Rice 5kg', 'أرز بسمتي ٥ كجم', 'GRN-003', 'Grains', 'حبوب', '310', '252', 4, 1, null, 5, maxCases: 2),
  _Spec('Sunflower Oil 1.8L', 'زيت عباد الشمس ١٫٨ لتر', 'OIL-004', 'Oils', 'زيوت', '145', '121', 6, 1, 365, 7),
  _Spec('Pasta 400g', 'مكرونة ٤٠٠ جم', 'GRN-005', 'Grains', 'حبوب', '16', '12.2', 20, 1, 540, 8),
  _Spec('Black Tea 100 bags', 'شاي أسود ١٠٠ فتلة', 'BEV-006', 'Beverages', 'مشروبات', '95', '77', 12, 1, 720, 5),
  _Spec('White Sugar 1kg', 'سكر أبيض ١ كجم', 'GRN-007', 'Grains', 'حبوب', '36', '31.2', 10, 1, null, 9),
  _Spec('Laundry Powder 3kg', 'مسحوق غسيل ٣ كجم', 'HOM-008', 'Home care', 'منظفات', '220', '172', 4, 2, null, 4, maxCases: 2),
  _Spec('Tomato Paste 360g', 'صلصة طماطم ٣٦٠ جم', 'CAN-009', 'Canned food', 'معلبات', '22', '16.4', 24, 1, 540, 6),
  _Spec('Mineral Water 1.5L', 'مياه معدنية ١٫٥ لتر', 'BEV-010', 'Beverages', 'مشروبات', '9', '6.6', 6, 0, 365, 8),
];

/// Builds a realistic, deterministic demo business by running ~75 days of
/// activity through the real posting engine (so every number reconciles).
Ledger buildDemoLedger({required bool arabic, DateTime? now}) {
  String t(String en, String ar) => arabic ? ar : en;
  final today = dateOnly(now ?? DateTime.now());
  final rnd = Random(42);
  const historyDays = 75;
  final start = today.subtract(const Duration(days: historyDays));

  final l = Ledger(Business(
    id: 'demo',
    name: t('Delta Food Distribution', 'دلتا لتوزيع المواد الغذائية'),
    type: BusinessType.distribution,
    monthlySalesTarget: Decimal.fromInt(650000),
    isDemo: true,
  ));

  final cash = l.addAccount(t('Cash box', 'الخزينة'), AccountKind.cash, opening: Decimal.fromInt(150000), date: start);
  final bank = l.addAccount(t('Bank account', 'الحساب البنكي'), AccountKind.bank, opening: Decimal.fromInt(650000), date: start);
  final wallet = l.addAccount(t('Mobile wallet', 'المحفظة الإلكترونية'), AccountKind.wallet,
      opening: Decimal.fromInt(20000), date: start);

  final suppliers = [
    l.addSupplier(t('Nile Dairy Co.', 'شركة النيل للألبان'), phone: '+20 100 000 0001', leadTimeDays: 2, termsDays: 21),
    l.addSupplier(t('Golden Grain Trading', 'الحبوب الذهبية للتجارة'), phone: '+20 100 000 0002', leadTimeDays: 5, termsDays: 30),
    l.addSupplier(t('CleanHome Industries', 'كلين هوم للصناعات'), phone: '+20 100 000 0003', leadTimeDays: 7, termsDays: 45),
  ];

  final customers = [
    l.addCustomer(t('Al Nour Market', 'سوبر ماركت النور'), phone: '+20 111 000 1001'),
    l.addCustomer(t('Fresh Corner', 'ركن الطازج'), phone: '+20 111 000 1002', termsDays: 30),
    l.addCustomer(t('Hassan Grocery', 'بقالة حسن'), phone: '+20 111 000 1003', termsDays: 7),
    l.addCustomer(t('El Salam Hypermarket', 'هايبر السلام'), phone: '+20 111 000 1004', termsDays: 30),
    l.addCustomer(t('Family Mart Nasr City', 'فاميلي مارت مدينة نصر'), phone: '+20 111 000 1005'),
    l.addCustomer(t('Om Ali Kiosk', 'كشك أم علي'), phone: '+20 111 000 1006', termsDays: 0),
    l.addCustomer(t('Green Valley Store', 'متجر الوادي الأخضر'), phone: '+20 111 000 1007'),
    l.addCustomer(t('Cairo Mini Market', 'ميني ماركت القاهرة'), phone: '+20 111 000 1008', termsDays: 30),
  ];

  const invoicesPerDay = 7.0;
  final totalWeight = _specs.fold<int>(0, (a, s) => a + s.weight);
  final products = <Product>[];
  final expectedDaily = <String, double>{};
  for (final s in _specs) {
    final exp = invoicesPerDay * 3 * s.weight / totalWeight * ((1 + s.maxCases) / 2) * s.caseSize;
    final supplier = suppliers[s.supplier];
    final p = l.addProduct(
      name: t(s.en, s.ar),
      sku: s.sku,
      category: t(s.catEn, s.catAr),
      price: Decimal.parse(s.price),
      cost: Decimal.parse(s.cost),
      caseSize: s.caseSize,
      openingQty: Decimal.fromInt(((exp * 20) / s.caseSize).ceil() * s.caseSize),
      reorderPoint: Decimal.fromInt(((exp * (supplier.leadTimeDays + 2)) / s.caseSize).ceil() * s.caseSize),
      supplierId: supplier.id,
      shelfLifeDays: s.shelfLife,
      date: start,
    );
    products.add(p);
    expectedDaily[p.id] = exp;
  }
  // Explicit gaps so the demo shows "missing input" handling.
  products[7].leadTimeDays = null; // detergent: falls back to supplier lead time
  products[9].moq = 60;

  // Products the simulation stops replenishing near the end (to show alerts).
  final stopReplenishing = {products[2].id, products[5].id, products[8].id};
  final pendingReceipts = <(DateTime, String)>[]; // (receive date, poId)
  final pendingCustomerPayments = <(DateTime, String, PayMethod)>[];

  for (var day = 0; day <= historyDays; day++) {
    final date = start.add(Duration(days: day));
    final isToday = date == today;

    // 1. Receive goods due today.
    for (final pr in pendingReceipts.where((r) => !r.$1.isAfter(date)).toList()) {
      l.receivePurchaseOrder(pr.$2, date: date);
      pendingReceipts.remove(pr);
      final po = l.purchaseOrders[pr.$2]!;
      final supplier = l.suppliers[po.supplierId]!;
      final payDate = date.add(Duration(days: supplier.termsDays));
      if (!payDate.isAfter(today)) {
        l.paySupplier(poId: po.id, amount: po.payable, accountId: bank.id, date: payDate);
      } else if (rnd.nextDouble() < 0.4) {
        l.paySupplier(
            poId: po.id, amount: roundHalfAway(po.payable * Decimal.parse('0.5')), accountId: bank.id, date: date);
      }
    }

    // 2. Replenishment policy (simulated buyer).
    if (!isToday) {
      final bySupplier = <String, List<PoLine>>{};
      for (final p in products) {
        if (stopReplenishing.contains(p.id) && day > historyDays - 22) continue;
        final supplier = l.suppliers[p.supplierId]!;
        final exp = expectedDaily[p.id]!;
        final position = l.onHand(p.id) + l.inboundQty(p.id);
        if (position.toDouble() < exp * (supplier.leadTimeDays + 7)) {
          final qty = ((exp * 21) / p.caseSize).ceil() * p.caseSize;
          final drift = day > historyDays - 30 && p.sku == 'OIL-004' ? 1.06 : 1 + (rnd.nextDouble() - 0.5) * 0.04;
          final base = Decimal.parse(_specs[products.indexOf(p)].cost);
          final unitCost = roundHalfAway(base * Decimal.parse(drift.toStringAsFixed(4)), 2);
          bySupplier.putIfAbsent(supplier.id, () => []).add(
              PoLine(productId: p.id, qty: Decimal.fromInt(qty), unitCost: unitCost));
        }
      }
      for (final e in bySupplier.entries) {
        final po = l.createPurchaseOrder(supplierId: e.key, lines: e.value, date: date);
        l.approvePurchaseOrder(po.id);
        final lead = l.suppliers[e.key]!.leadTimeDays;
        pendingReceipts.add((date.add(Duration(days: lead)), po.id));
      }
    }

    // 3. Collect scheduled customer payments.
    for (final cp in pendingCustomerPayments.where((c) => !c.$1.isAfter(date)).toList()) {
      pendingCustomerPayments.remove(cp);
      final inv = l.invoices[cp.$2]!;
      if (inv.isOpen) {
        l.receivePayment(
            amount: inv.balance,
            accountId: cp.$3 == PayMethod.cash ? cash.id : bank.id,
            method: cp.$3,
            invoiceId: inv.id,
            date: date);
      }
    }

    // 4. Sales. Friday is the weekend in Egypt: fewer orders.
    final weekdayFactor = date.weekday == DateTime.friday ? 0.35 : 1.0;
    final count = ((invoicesPerDay * weekdayFactor) + rnd.nextInt(3) - 1).round().clamp(1, 12);
    final todayCount = isToday ? 3 : count;
    for (var n = 0; n < todayCount; n++) {
      final walkIn = rnd.nextDouble() < 0.15;
      final customer = walkIn ? null : customers[rnd.nextInt(customers.length)];
      final lines = <InvoiceLine>[];
      final used = <String>{};
      final lineCount = 1 + rnd.nextInt(4);
      for (var k = 0; k < lineCount; k++) {
        var pick = rnd.nextInt(totalWeight);
        var idx = 0;
        while (pick >= _specs[idx].weight) {
          pick -= _specs[idx].weight;
          idx++;
        }
        final p = products[idx];
        if (!used.add(p.id)) continue;
        final cases = 1 + rnd.nextInt(_specs[idx].maxCases);
        var qty = cases * p.caseSize;
        final available = l.onHand(p.id).toDouble().floor();
        if (qty > available) qty = (available ~/ p.caseSize) * p.caseSize;
        if (qty <= 0) continue;
        final discount = customer != null && rnd.nextDouble() < 0.2 ? Decimal.parse('0.03') : Decimal.zero;
        lines.add(InvoiceLine(productId: p.id, qty: Decimal.fromInt(qty), unitPrice: p.price, discount: discount));
      }
      if (lines.isEmpty) continue;
      final inv = l.createDraftInvoice(customerId: customer?.id, date: date, lines: lines);
      l.confirmInvoice(inv.id);
      final r = rnd.nextDouble();
      if (walkIn || r < 0.5) {
        final m = rnd.nextDouble();
        final method = m < 0.6 ? PayMethod.cash : (m < 0.85 ? PayMethod.wallet : PayMethod.card);
        final account = method == PayMethod.cash ? cash : (method == PayMethod.wallet ? wallet : bank);
        l.receivePayment(amount: inv.total, accountId: account.id, method: method, invoiceId: inv.id, date: date);
      } else if (r < 0.88) {
        final delay = customer!.termsDays + rnd.nextInt(10) - 3;
        pendingCustomerPayments.add((
          date.add(Duration(days: delay < 1 ? 1 : delay)),
          inv.id,
          rnd.nextBool() ? PayMethod.bank : PayMethod.cash,
        ));
      } // else: stays unpaid → receivables / overdue
    }

    // 5. Operating expenses.
    if (date.day == 1) {
      l.recordExpense(category: 'rent', amount: Decimal.fromInt(15000), accountId: bank.id, date: date,
          note: t('Warehouse rent', 'إيجار المخزن'));
    }
    if (date.day == 28) {
      l.recordExpense(category: 'salaries', amount: Decimal.fromInt(42000), accountId: bank.id, date: date,
          note: t('Monthly payroll', 'رواتب الشهر'));
    }
    if (date.day == 10) {
      l.recordExpense(category: 'utilities', amount: Decimal.fromInt(3200), accountId: cash.id, date: date,
          note: t('Electricity & water', 'كهرباء ومياه'));
    }
    if (date.weekday == DateTime.saturday) {
      l.recordExpense(
          category: 'fuel',
          amount: Decimal.fromInt(1500 + rnd.nextInt(600)),
          accountId: cash.id,
          date: date,
          note: t('Delivery van fuel', 'وقود سيارة التوزيع'));
    }
    if (day == 20) {
      l.recordExpense(category: 'marketing', amount: Decimal.fromInt(6000), accountId: wallet.id, date: date,
          note: t('Retailer display incentives', 'حوافز عرض لدى التجار'));
    }

    // 6. A few realistic exceptions.
    if (day == historyDays - 12) {
      l.adjustStock(products[0].id, Decimal.fromInt(-6), t('Damaged in transit', 'تالف أثناء النقل'), date: date);
    }
    if (day == historyDays - 5) {
      l.adjustStock(products[9].id, Decimal.fromInt(-12), t('Leaking bottles', 'زجاجات مسربة'), date: date);
    }
  }

  // Returns: one restocked, one damaged (not restocked).
  final confirmed = l.invoices.values.where((i) => i.status == InvoiceStatus.confirmed).toList();
  final r1 = confirmed[confirmed.length - 30];
  final half = r1.lines.first.qty.toBigInt().toInt() ~/ 2;
  l.returnItems(
      invoiceId: r1.id,
      productId: r1.lines.first.productId,
      qty: Decimal.fromInt(half < 1 ? 1 : half),
      restock: true,
      reason: t('Customer over-ordered', 'طلب زائد من العميل'),
      refundAccountId: cash.id,
      date: r1.date.add(const Duration(days: 2)));
  final r2 = confirmed[confirmed.length - 12];
  l.returnItems(
      invoiceId: r2.id,
      productId: r2.lines.first.productId,
      qty: Decimal.one,
      restock: false,
      reason: t('Damaged packaging', 'عبوة تالفة'),
      refundAccountId: cash.id,
      date: r2.date.add(const Duration(days: 1)));

  // Today's open work: drafts awaiting action.
  l.createDraftInvoice(customerId: customers[3].id, date: today, lines: [
    InvoiceLine(productId: products[3].id, qty: Decimal.fromInt(24), unitPrice: products[3].price),
    InvoiceLine(productId: products[6].id, qty: Decimal.fromInt(50), unitPrice: products[6].price),
  ]);
  l.createPurchaseOrder(
    supplierId: suppliers[2].id,
    lines: [PoLine(productId: products[7].id, qty: Decimal.fromInt(40), unitCost: products[7].avgCost)],
    date: today,
  );
  return l;
}

/// An empty business with sensible default accounts.
Ledger buildEmptyLedger({required String name, required BusinessType type, required String currency, required bool arabic}) {
  String t(String en, String ar) => arabic ? ar : en;
  final l = Ledger(Business(id: 'local', name: name, type: type, currency: currency));
  l.addAccount(t('Cash box', 'الخزينة'), AccountKind.cash);
  l.addAccount(t('Bank account', 'الحساب البنكي'), AccountKind.bank);
  l.addAccount(t('Mobile wallet', 'المحفظة الإلكترونية'), AccountKind.wallet);
  return l;
}
