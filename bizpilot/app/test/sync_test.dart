import 'dart:convert';

import 'package:bizpilot/data/demo_seed.dart';
import 'package:bizpilot/data/ledger.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/ops.dart';
import 'package:bizpilot/sync/engine.dart';
import 'package:bizpilot/sync/memory_backend.dart';
import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_test/flutter_test.dart';

Decimal n(String v) => Decimal.parse(v);
String books(SyncEngine e) => jsonEncode(e.ledger!.toJson());

void main() {
  final day = DateTime(2026, 11, 20, 12);

  /// A small business: cash account, one customer, milk (10 in stock).
  Ledger seed() {
    final l = buildEmptyLedger(name: 'Shop', type: BusinessType.retail, currency: 'EGP', arabic: false);
    l.addCustomer('Ali', id: 'c_ali');
    l.addProduct(id: 'p_milk', name: 'Milk', sku: 'M', category: 'Dairy', price: n('10'), cost: n('6'), openingQty: n('10'), date: day);
    return l;
  }

  late MemoryServer server;
  late SyncEngine a, b;

  setUp(() async {
    server = MemoryServer();
    a = SyncEngine(backend: MemoryBackend(server));
    a.submit(Op.snapshot(seed()));
    await a.sync();
    b = SyncEngine(backend: MemoryBackend(server));
    await b.sync();
  });

  Op sale(String qty, {bool confirm = true}) => Op.saleSave(
      customerId: 'c_ali', date: day, confirm: confirm, lines: [InvoiceLine(productId: 'p_milk', qty: n(qty), unitPrice: n('10'))]);

  test('a second device gets the same books', () {
    expect(books(b), books(a));
    expect(b.ledger!.onHand('p_milk'), n('10'));
  });

  test('both devices work offline, then converge to identical books', () async {
    server.online = false;
    a.submit(sale('3'));
    b.submit(sale('2'));
    b.submit(Op.customerAdd('Mona'));
    expect(a.ledger!.onHand('p_milk'), n('7'), reason: 'own work shows at once, offline');
    expect(b.ledger!.onHand('p_milk'), n('8'));
    await a.sync();
    expect(a.phase, SyncPhase.offline);
    expect(a.pending, hasLength(1), reason: 'kept until the server has it');

    server.online = true;
    await a.sync();
    await b.sync();
    await a.sync();
    expect(books(a), books(b));
    expect(a.ledger!.onHand('p_milk'), n('5'));
    expect(a.pending, isEmpty);
    expect(b.pending, isEmpty);
    final numbers = a.ledger!.invoices.values.map((i) => i.number).toSet();
    expect(numbers, {'INV-00001', 'INV-00002'}, reason: 'one gapless series across devices');
    expect(a.ledger!.customers.values.map((c) => c.name), contains('Mona'));
  });

  test('conflict: two phones sell the last stock; the later one is refused on every device', () async {
    server.online = false;
    a.submit(sale('8'));
    b.submit(sale('9'));
    server.online = true;
    await a.sync(); // a's sale is first in the server order
    await b.sync();
    await a.sync();
    expect(books(a), books(b));
    expect(a.ledger!.onHand('p_milk'), n('2'));
    expect(b.rejected.single.reason, 'insufficient_stock', reason: 'the loser is told');
    expect(a.rejected, isEmpty);
  });

  test('a lost reply never duplicates a sale (idempotent retry)', () async {
    server.dropNextPushReply = true;
    a.submit(sale('1'));
    await a.sync();
    expect(a.phase, SyncPhase.offline);
    await a.sync();
    await b.sync();
    expect(server.log.where((r) => r.op.kind == 'sale.save'), hasLength(1));
    expect(a.ledger!.onHand('p_milk'), n('9'));
    expect(books(a), books(b));
  });

  test('an op already on the server is not reported as refused while offline', () async {
    server.dropNextPushReply = true;
    a.submit(sale('5'));
    await a.sync(); // stored on the server, reply lost
    server.online = false;
    b.submit(sale('9')); // b cannot see a's sale yet
    server.online = true;
    await b.sync(); // b now learns a's sale came first
    expect(b.rejected.single.reason, 'insufficient_stock');
    await a.sync();
    expect(a.rejected, isEmpty);
    expect(books(a), books(b));
  });

  test('the server refuses what the role cannot do; the rest goes through', () async {
    final seller = SyncEngine(backend: MemoryBackend(server, role: TeamRole.sales));
    await seller.sync();
    seller.submit(sale('1'));
    seller.submit(Op.stockAdjust('p_milk', n('100'), 'found', date: day));
    await seller.sync();
    expect(seller.rejected.single.reason, 'forbidden');
    expect(seller.ledger!.onHand('p_milk'), n('9'), reason: 'the refused adjustment is undone on the device');
    await a.sync();
    expect(books(a), books(seller));
  });

  test('invalid actions are refused at once and never queued', () {
    expect(() => a.submit(sale('0')), throwsA(isA<PostingException>()));
    expect(a.pending, isEmpty);
    expect(a.ledger!.invoices, isEmpty, reason: 'no half-made draft left behind');
  });

  test('a newer kind of op stops replay instead of guessing', () async {
    server.log.add(RemoteOp(server.log.length + 1, Op('future.thing', const {}, v: 2)));
    a.submit(sale('1'));
    await b.sync();
    expect(b.phase, SyncPhase.needsUpdate);
    final seq = b.confirmedSeq;
    await b.sync();
    expect(b.confirmedSeq, seq, reason: 'nothing skipped');
  });

  test('engine state survives an app restart', () async {
    server.online = false;
    a.submit(sale('2'));
    final saved = jsonEncode(a.toJson());
    final again = SyncEngine.fromJson(jsonDecode(saved) as Map<String, dynamic>, MemoryBackend(server));
    expect(again.pending, hasLength(1));
    expect(books(again), books(a));
    server.online = true;
    await again.sync();
    await b.sync();
    expect(books(again), books(b));
  });

  test('every user action round-trips through JSON and replays identically', () async {
    final d = buildDemoLedger(arabic: false, now: day);
    final acct = d.accounts.keys.first;
    final sup = d.suppliers.keys.first;
    final prod = d.products.values.firstWhere((p) => d.onHand(p.id) > n('5'));
    final cust = d.customers.keys.first;
    final ops = <Op>[
      Op.businessUpdate(name: 'Renamed', taxMode: TaxMode.exclusive, taxRate: n('0.14'), allowNegativeStock: false),
      Op.productAdd(name: 'New', sku: 'N1', category: 'X', price: n('5'), cost: n('3'), openingQty: n('4'), date: day),
      Op.customerAdd('Zed', phone: '010'),
      Op.supplierAdd('Sup'),
      Op.saleSave(customerId: cust, date: day, lines: [InvoiceLine(productId: prod.id, qty: n('2'), unitPrice: prod.price)], confirm: true),
      Op.stockAdjust(prod.id, n('-1'), 'damaged', date: day),
      Op.stockCount({prod.id: d.onHand(prod.id)}, reason: 'count', date: day),
      Op.poCreate(supplierId: sup, lines: [PoLine(productId: prod.id, qty: n('6'), unitCost: n('2'))], date: day),
      Op.expenseRecord(category: 'rent', amount: n('100'), accountId: acct, date: day),
    ];
    final one = Ledger.fromJson(jsonDecode(jsonEncode(d.toJson())) as Map<String, dynamic>);
    final two = Ledger.fromJson(jsonDecode(jsonEncode(d.toJson())) as Map<String, dynamic>);
    for (final o in ops) {
      applyOp(one, o);
      applyOp(two, Op.fromJson(jsonDecode(jsonEncode(o.toJson())) as Map<String, dynamic>));
    }
    final po = one.purchaseOrders.values.last;
    for (final o in [Op.poApprove(po.id), Op.poReceive(po.id, date: day), Op.poPay(poId: po.id, amount: n('12'), accountId: acct, date: day)]) {
      applyOp(one, o);
      applyOp(two, Op.fromJson(jsonDecode(jsonEncode(o.toJson())) as Map<String, dynamic>));
    }
    final inv = one.invoices.values.where((i) => i.isOpen).first;
    for (final o in [
      Op.paymentReceive(amount: n('1'), accountId: acct, method: PayMethod.cash, invoiceId: inv.id, date: day),
      Op.saleReturn(invoiceId: inv.id, productId: inv.lines.first.productId, qty: n('1'), restock: true, reason: 'bad', refundAccountId: acct, date: day),
    ]) {
      applyOp(one, o);
      applyOp(two, Op.fromJson(jsonDecode(jsonEncode(o.toJson())) as Map<String, dynamic>));
    }
    expect(jsonEncode(two.toJson()), jsonEncode(one.toJson()));
    expect(one.business.name, 'Renamed');
    for (final p in one.products.values) {
      expect(one.reconcileOnHand(p.id), one.onHand(p.id));
    }
  });

  test('editing a draft then failing to confirm leaves the draft as it was', () {
    final l = seed();
    final draft = Op.saleSave(customerId: 'c_ali', date: day, lines: [InvoiceLine(productId: 'p_milk', qty: n('2'), unitPrice: n('10'))]);
    applyOp(l, draft);
    final id = draft.args['id'] as String;
    final tooMuch = Op.saleSave(invoiceId: id, date: day, confirm: true, lines: [InvoiceLine(productId: 'p_milk', qty: n('50'), unitPrice: n('10'))]);
    expect(() => applyOp(l, tooMuch), throwsA(isA<PostingException>()));
    expect(l.invoices[id]!.status, InvoiceStatus.draft);
    expect(l.invoices[id]!.lines.single.qty, n('2'));
    expect(l.invoices[id]!.customerId, 'c_ali');
  });

  test('device-chosen ids never collide with existing rows', () {
    final l = seed();
    expect(() => l.addCustomer('Dup', id: 'c_ali'), throwsA(isA<PostingException>()));
    expect(newEntityId('i'), matches(RegExp(r'^i_[0-9a-z]{12}$')));
    expect(newUuid(), matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
  });
}
