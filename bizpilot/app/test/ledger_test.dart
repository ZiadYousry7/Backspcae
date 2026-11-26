import 'package:bizpilot/data/advisor.dart';
import 'package:bizpilot/data/demo_seed.dart';
import 'package:bizpilot/data/ledger.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/reports.dart';
import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_test/flutter_test.dart';

Decimal n(String v) => Decimal.parse(v);

void main() {
  final day = DateTime(2026, 6, 15);

  late Ledger l;
  late Product milk;
  late Customer shop;
  late CashAccount cash;
  late Supplier supplier;

  setUp(() {
    l = Ledger(Business(id: 'b', name: 'Test', type: BusinessType.distribution));
    cash = l.addAccount('Cash', AccountKind.cash, opening: n('1000'), date: day);
    supplier = l.addSupplier('Dairy', leadTimeDays: 2);
    shop = l.addCustomer('Shop', termsDays: 14);
    milk = l.addProduct(
        name: 'Milk', sku: 'M1', category: 'Dairy', price: n('10'), cost: n('6'),
        openingQty: n('100'), supplierId: supplier.id, date: day);
  });

  group('sales posting', () {
    test('draft does not touch stock; confirm does, once, with cost snapshot', () {
      final inv = l.createDraftInvoice(customerId: shop.id, date: day, lines: [
        InvoiceLine(productId: milk.id, qty: n('10'), unitPrice: n('10')),
      ]);
      expect(l.onHand(milk.id), n('100'));
      l.confirmInvoice(inv.id);
      expect(l.onHand(milk.id), n('90'));
      expect(inv.number, 'INV-00001');
      expect(inv.lines.first.unitCost, n('6'));
      expect(inv.total, n('100'));
      expect(() => l.confirmInvoice(inv.id), throwsA(isA<PostingException>()));
      expect(l.reconcileOnHand(milk.id), l.onHand(milk.id));
    });

    test('numbers are gapless and assigned on confirmation only', () {
      final a = l.createDraftInvoice(date: day, lines: [InvoiceLine(productId: milk.id, qty: n('1'), unitPrice: n('10'))]);
      final b = l.createDraftInvoice(date: day, lines: [InvoiceLine(productId: milk.id, qty: n('1'), unitPrice: n('10'))]);
      l.discardDraft(a.id);
      l.confirmInvoice(b.id);
      expect(b.number, 'INV-00001');
    });

    test('negative stock is blocked by default', () {
      final inv = l.createDraftInvoice(date: day, lines: [InvoiceLine(productId: milk.id, qty: n('101'), unitPrice: n('10'))]);
      expect(() => l.confirmInvoice(inv.id),
          throwsA(predicate((e) => e is PostingException && e.code == 'insufficient_stock')));
      expect(l.onHand(milk.id), n('100'));
    });

    test('payments settle receivables and never create revenue', () {
      final inv = l.createDraftInvoice(customerId: shop.id, date: day, lines: [
        InvoiceLine(productId: milk.id, qty: n('10'), unitPrice: n('10')),
      ]);
      l.confirmInvoice(inv.id);
      final range = DateRange(day, day.add(const Duration(days: 1)));
      final before = computeKpis(l, range, day).netSales;
      l.receivePayment(amount: n('40'), accountId: cash.id, method: PayMethod.cash, invoiceId: inv.id, date: day);
      expect(inv.balance, n('60'));
      l.receivePayment(amount: n('60'), accountId: cash.id, method: PayMethod.cash, customerId: shop.id, date: day);
      expect(inv.balance, Decimal.zero);
      final k = computeKpis(l, range, day);
      expect(k.netSales, before);
      expect(k.netSales, n('100'));
      expect(k.collections, n('100'));
      expect(l.accountBalance(cash.id), n('1100'));
      expect(() => l.receivePayment(amount: n('1'), accountId: cash.id, method: PayMethod.cash, invoiceId: inv.id),
          throwsA(isA<PostingException>()));
    });

    test('return reverses revenue, restocks at snapshot cost, refunds only the excess', () {
      final inv = l.createDraftInvoice(customerId: shop.id, date: day, lines: [
        InvoiceLine(productId: milk.id, qty: n('10'), unitPrice: n('10')),
      ]);
      l.confirmInvoice(inv.id);
      l.receivePayment(amount: n('100'), accountId: cash.id, method: PayMethod.cash, invoiceId: inv.id, date: day);
      l.returnItems(invoiceId: inv.id, productId: milk.id, qty: n('2'), restock: true, reason: 'x', refundAccountId: cash.id, date: day);
      expect(l.onHand(milk.id), n('92'));
      expect(inv.balance, Decimal.zero);
      expect(l.accountBalance(cash.id), n('1080')); // 1000 + 100 − 20 refund
      final k = computeKpis(l, DateRange(day, day.add(const Duration(days: 1))), day);
      expect(k.netSales, n('80'));
      expect(k.cogs, n('48')); // 60 − 12 restocked
      expect(() => l.returnItems(invoiceId: inv.id, productId: milk.id, qty: n('9'), restock: true, reason: 'x', refundAccountId: cash.id),
          throwsA(isA<PostingException>()));
    });

    test('void only when unpaid; stock comes back', () {
      final inv = l.createDraftInvoice(date: day, lines: [InvoiceLine(productId: milk.id, qty: n('5'), unitPrice: n('10'))]);
      l.confirmInvoice(inv.id);
      l.voidInvoice(inv.id);
      expect(inv.status, InvoiceStatus.voided);
      expect(l.onHand(milk.id), n('100'));
      expect(l.invoices.containsKey(inv.id), isTrue, reason: 'posted documents are never deleted');
    });
  });

  group('purchasing', () {
    test('approve → receive updates stock, WAC and payables; pay reduces them', () {
      final po = l.createPurchaseOrder(
          supplierId: supplier.id, lines: [PoLine(productId: milk.id, qty: n('100'), unitCost: n('8'))], date: day);
      expect(() => l.receivePurchaseOrder(po.id), throwsA(isA<PostingException>()), reason: 'needs approval');
      l.approvePurchaseOrder(po.id);
      expect(l.inboundQty(milk.id), n('100'));
      l.receivePurchaseOrder(po.id, date: day);
      expect(l.onHand(milk.id), n('200'));
      expect(milk.avgCost, n('7'));
      expect(l.supplierPayable(supplier.id), n('800'));
      l.paySupplier(poId: po.id, amount: n('300'), accountId: cash.id, date: day);
      expect(l.supplierPayable(supplier.id), n('500'));
      expect(l.accountBalance(cash.id), n('700'));
    });
  });

  group('inventory', () {
    test('adjustment needs a reason and counts as a loss', () {
      expect(() => l.adjustStock(milk.id, n('-3'), ''), throwsA(isA<PostingException>()));
      l.adjustStock(milk.id, n('-3'), 'damaged', date: day);
      expect(l.onHand(milk.id), n('97'));
      final k = computeKpis(l, DateRange(day, day.add(const Duration(days: 1))), day);
      expect(k.inventoryLosses, n('18'));
    });
  });

  group('demo business', () {
    final now = DateTime(2026, 11, 26, 10);
    final demo = buildDemoLedger(arabic: false, now: now);

    test('every product reconciles to the stock ledger', () {
      for (final p in demo.products.values) {
        expect(demo.reconcileOnHand(p.id), demo.onHand(p.id), reason: p.name);
        expect(demo.onHand(p.id) >= Decimal.zero, isTrue, reason: p.name);
      }
    });

    test('dashboard reconciles to source documents', () {
      final r = rangeFor(RangePreset.thisMonth, now);
      final k = computeKpis(demo, r, now);
      final manualNet = sumDecimals(demo.invoices.values
              .where((i) => i.status == InvoiceStatus.confirmed && r.contains(i.date))
              .map((i) => i.totals!.net)) -
          sumDecimals(demo.returns.where((x) => r.contains(x.date)).map((x) => x.netValue));
      expect(k.netSales, manualNet);
      expect(k.netSales > Decimal.zero, isTrue);
      final openAr = sumDecimals(demo.invoices.values.where((i) => i.isOpen).map((i) => i.balance));
      expect(k.receivables, openAr);
      expect(k.cashBalance, sumDecimals(demo.txns.map((t) => t.amount)));
    });

    test('advisor flags the products the simulation stopped buying', () {
      final items = purchaseRecommendations(demo, now);
      final urgent = items.where((i) => i.result.urgency == Urgency.critical || i.result.urgency == Urgency.high);
      expect(urgent.map((i) => i.product.sku), containsAll(['BEV-006', 'CAN-009']));
      expect(items.first.product.sku, 'CAN-009', reason: 'out of stock ranks first');
      for (final i in items.where((i) => i.result.urgency != Urgency.none)) {
        expect(i.result.recommendedQty, greaterThan(0), reason: 'urgent items always come with a quantity');
      }
      for (final i in items) {
        expect(i.result.recommendedQty % i.product.caseSize, 0, reason: 'rounded to case size');
      }
    });

    test('advisor drafts need approval and are grouped by supplier', () {
      final d = buildDemoLedger(arabic: false, now: now);
      final items = purchaseRecommendations(d, now).where((i) => i.result.shouldOrder).toList();
      final pos = draftOrdersFromAdvice(d, items, now);
      expect(pos, isNotEmpty);
      expect(pos.every((p) => p.status == PoStatus.draft && p.fromAdvisor), isTrue);
      expect(pos.map((p) => p.supplierId).toSet().length, pos.length);
    });
  });
}
