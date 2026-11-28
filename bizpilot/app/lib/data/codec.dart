import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'models.dart';

/// JSON codec for every model (local save, backup / restore).
/// Money and quantities travel as strings so no precision is lost.

String _d(Decimal v) => v.toString();
Decimal _p(Object? v) => Decimal.parse(v as String);
Decimal? _pn(Object? v) => v == null ? null : Decimal.parse(v as String);
String _t(DateTime d) => d.toIso8601String();
DateTime _dt(Object? v) => DateTime.parse(v as String);
T _e<T extends Enum>(List<T> values, Object? name) => values.firstWhere((e) => e.name == name, orElse: () => values.first);

Map<String, dynamic> businessToJson(Business b) => {
      'id': b.id,
      'name': b.name,
      'type': b.type.name,
      'currency': b.currency,
      'taxMode': b.taxMode.name,
      'taxRate': _d(b.taxRate),
      'minMargin': _d(b.minMargin),
      'allowNegativeStock': b.allowNegativeStock,
      'monthlySalesTarget': _d(b.monthlySalesTarget),
      'isDemo': b.isDemo,
    };

Business businessFromJson(Map<String, dynamic> j) => Business(
      id: j['id'] as String,
      name: j['name'] as String,
      type: _e(BusinessType.values, j['type']),
      currency: j['currency'] as String,
      taxMode: _e(TaxMode.values, j['taxMode']),
      taxRate: _p(j['taxRate']),
      minMargin: _p(j['minMargin']),
      allowNegativeStock: j['allowNegativeStock'] as bool,
      monthlySalesTarget: _p(j['monthlySalesTarget']),
      isDemo: j['isDemo'] as bool,
    );

Map<String, dynamic> productToJson(Product p) => {
      'id': p.id,
      'name': p.name,
      'sku': p.sku,
      'category': p.category,
      'price': _d(p.price),
      'avgCost': _d(p.avgCost),
      'caseSize': p.caseSize,
      'reorderPoint': _d(p.reorderPoint),
      'maxStock': p.maxStock == null ? null : _d(p.maxStock!),
      'supplierId': p.supplierId,
      'leadTimeDays': p.leadTimeDays,
      'moq': p.moq,
      'shelfLifeDays': p.shelfLifeDays,
      'active': p.active,
    };

Product productFromJson(Map<String, dynamic> j) => Product(
      id: j['id'] as String,
      name: j['name'] as String,
      sku: j['sku'] as String,
      category: j['category'] as String,
      price: _p(j['price']),
      avgCost: _p(j['avgCost']),
      caseSize: j['caseSize'] as int,
      reorderPoint: _p(j['reorderPoint']),
      maxStock: _pn(j['maxStock']),
      supplierId: j['supplierId'] as String?,
      leadTimeDays: j['leadTimeDays'] as int?,
      moq: j['moq'] as int,
      shelfLifeDays: j['shelfLifeDays'] as int?,
      active: j['active'] as bool,
    );

Map<String, dynamic> customerToJson(Customer c) => {'id': c.id, 'name': c.name, 'phone': c.phone, 'termsDays': c.termsDays};
Customer customerFromJson(Map<String, dynamic> j) =>
    Customer(id: j['id'] as String, name: j['name'] as String, phone: j['phone'] as String, termsDays: j['termsDays'] as int);

Map<String, dynamic> supplierToJson(Supplier s) =>
    {'id': s.id, 'name': s.name, 'phone': s.phone, 'leadTimeDays': s.leadTimeDays, 'termsDays': s.termsDays};
Supplier supplierFromJson(Map<String, dynamic> j) => Supplier(
      id: j['id'] as String,
      name: j['name'] as String,
      phone: j['phone'] as String,
      leadTimeDays: j['leadTimeDays'] as int,
      termsDays: j['termsDays'] as int,
    );

Map<String, dynamic> accountToJson(CashAccount a) => {'id': a.id, 'name': a.name, 'kind': a.kind.name};
CashAccount accountFromJson(Map<String, dynamic> j) =>
    CashAccount(id: j['id'] as String, name: j['name'] as String, kind: _e(AccountKind.values, j['kind']));

Map<String, dynamic> invoiceLineToJson(InvoiceLine l) => {
      'productId': l.productId,
      'qty': _d(l.qty),
      'unitPrice': _d(l.unitPrice),
      'discount': _d(l.discount),
      'unitCost': _d(l.unitCost),
      'returnedQty': _d(l.returnedQty),
    };

InvoiceLine invoiceLineFromJson(Map<String, dynamic> j) => InvoiceLine(
      productId: j['productId'] as String,
      qty: _p(j['qty']),
      unitPrice: _p(j['unitPrice']),
      discount: _p(j['discount']),
      unitCost: _p(j['unitCost']),
    )..returnedQty = _p(j['returnedQty']);

Map<String, dynamic> _totalsLineToJson(InvoiceLineTotals t) => {
      'gross': _d(t.gross),
      'lineDiscount': _d(t.lineDiscount),
      'invoiceDiscount': _d(t.invoiceDiscount),
      'net': _d(t.net),
      'tax': _d(t.tax),
      'total': _d(t.total),
      'cost': _d(t.cost),
    };

InvoiceLineTotals _totalsLineFromJson(Map<String, dynamic> j) => InvoiceLineTotals(
      gross: _p(j['gross']),
      lineDiscount: _p(j['lineDiscount']),
      invoiceDiscount: _p(j['invoiceDiscount']),
      net: _p(j['net']),
      tax: _p(j['tax']),
      total: _p(j['total']),
      cost: _p(j['cost']),
    );

Map<String, dynamic> invoiceToJson(SalesInvoice i) => {
      'id': i.id,
      'number': i.number,
      'customerId': i.customerId,
      'date': _t(i.date),
      'dueDate': _t(i.dueDate),
      'status': i.status.name,
      'lines': [for (final l in i.lines) invoiceLineToJson(l)],
      'invoiceDiscount': _d(i.invoiceDiscount),
      'note': i.note,
      'totals': i.totals == null ? null : [for (final t in i.totals!.lines) _totalsLineToJson(t)],
      'paid': _d(i.paid),
      'returnedValue': _d(i.returnedValue),
    };

SalesInvoice invoiceFromJson(Map<String, dynamic> j) {
  final inv = SalesInvoice(
    id: j['id'] as String,
    date: _dt(j['date']),
    dueDate: _dt(j['dueDate']),
    customerId: j['customerId'] as String?,
    lines: [for (final l in j['lines'] as List) invoiceLineFromJson(l as Map<String, dynamic>)],
    invoiceDiscount: _p(j['invoiceDiscount']),
    note: (j['note'] as String?) ?? '',
  );
  inv.number = j['number'] as String?;
  inv.status = _e(InvoiceStatus.values, j['status']);
  final totals = j['totals'] as List?;
  if (totals != null) inv.totals = InvoiceTotals([for (final t in totals) _totalsLineFromJson(t as Map<String, dynamic>)]);
  inv.paid = _p(j['paid']);
  inv.returnedValue = _p(j['returnedValue']);
  return inv;
}

Map<String, dynamic> returnToJson(SalesReturn r) => {
      'id': r.id,
      'invoiceId': r.invoiceId,
      'date': _t(r.date),
      'productId': r.productId,
      'qty': _d(r.qty),
      'netValue': _d(r.netValue),
      'costValue': _d(r.costValue),
      'restock': r.restock,
      'reason': r.reason,
    };

SalesReturn returnFromJson(Map<String, dynamic> j) => SalesReturn(
      id: j['id'] as String,
      invoiceId: j['invoiceId'] as String,
      date: _dt(j['date']),
      productId: j['productId'] as String,
      qty: _p(j['qty']),
      netValue: _p(j['netValue']),
      costValue: _p(j['costValue']),
      restock: j['restock'] as bool,
      reason: j['reason'] as String,
    );

Map<String, dynamic> paymentToJson(Payment p) => {
      'id': p.id,
      'date': _t(p.date),
      'inflow': p.inflow,
      'partyId': p.partyId,
      'accountId': p.accountId,
      'method': p.method.name,
      'amount': _d(p.amount),
      'allocations': {for (final e in p.allocations.entries) e.key: _d(e.value)},
    };

Payment paymentFromJson(Map<String, dynamic> j) => Payment(
      id: j['id'] as String,
      date: _dt(j['date']),
      inflow: j['inflow'] as bool,
      partyId: j['partyId'] as String?,
      accountId: j['accountId'] as String,
      method: _e(PayMethod.values, j['method']),
      amount: _p(j['amount']),
      allocations: {for (final e in (j['allocations'] as Map).entries) e.key as String: _p(e.value)},
    );

Map<String, dynamic> movementToJson(StockMovement m) => {
      'id': m.id,
      'date': _t(m.date),
      'productId': m.productId,
      'type': m.type.name,
      'qty': _d(m.qty),
      'unitCost': _d(m.unitCost),
      'refId': m.refId,
      'reason': m.reason,
    };

StockMovement movementFromJson(Map<String, dynamic> j) => StockMovement(
      id: j['id'] as String,
      date: _dt(j['date']),
      productId: j['productId'] as String,
      type: _e(MovementType.values, j['type']),
      qty: _p(j['qty']),
      unitCost: _p(j['unitCost']),
      refId: j['refId'] as String?,
      reason: (j['reason'] as String?) ?? '',
    );

Map<String, dynamic> txnToJson(AccountTxn t) => {
      'id': t.id,
      'accountId': t.accountId,
      'date': _t(t.date),
      'amount': _d(t.amount),
      'kind': t.kind.name,
      'refId': t.refId,
      'memo': t.memo,
    };

AccountTxn txnFromJson(Map<String, dynamic> j) => AccountTxn(
      id: j['id'] as String,
      accountId: j['accountId'] as String,
      date: _dt(j['date']),
      amount: _p(j['amount']),
      kind: _e(TxnKind.values, j['kind']),
      refId: j['refId'] as String?,
      memo: (j['memo'] as String?) ?? '',
    );

Map<String, dynamic> expenseToJson(Expense e) => {
      'id': e.id,
      'date': _t(e.date),
      'category': e.category,
      'accountId': e.accountId,
      'amount': _d(e.amount),
      'note': e.note,
    };

Expense expenseFromJson(Map<String, dynamic> j) => Expense(
      id: j['id'] as String,
      date: _dt(j['date']),
      category: j['category'] as String,
      accountId: j['accountId'] as String,
      amount: _p(j['amount']),
      note: (j['note'] as String?) ?? '',
    );

Map<String, dynamic> poLineToJson(PoLine l) =>
    {'productId': l.productId, 'qty': _d(l.qty), 'unitCost': _d(l.unitCost), 'receivedQty': _d(l.receivedQty)};
PoLine poLineFromJson(Map<String, dynamic> l) =>
    PoLine(productId: l['productId'] as String, qty: _p(l['qty']), unitCost: _p(l['unitCost']))..receivedQty = _p(l['receivedQty'] ?? '0');

Map<String, dynamic> poToJson(PurchaseOrder p) => {
      'id': p.id,
      'number': p.number,
      'supplierId': p.supplierId,
      'date': _t(p.date),
      'lines': [
        for (final l in p.lines) {'productId': l.productId, 'qty': _d(l.qty), 'unitCost': _d(l.unitCost), 'receivedQty': _d(l.receivedQty)},
      ],
      'fromAdvisor': p.fromAdvisor,
      'status': p.status.name,
      'receivedDate': p.receivedDate == null ? null : _t(p.receivedDate!),
      'paid': _d(p.paid),
    };

PurchaseOrder poFromJson(Map<String, dynamic> j) {
  final po = PurchaseOrder(
    id: j['id'] as String,
    number: j['number'] as String,
    supplierId: j['supplierId'] as String,
    date: _dt(j['date']),
    fromAdvisor: j['fromAdvisor'] as bool,
    lines: [
      for (final l in j['lines'] as List)
        PoLine(productId: l['productId'] as String, qty: _p(l['qty']), unitCost: _p(l['unitCost']))..receivedQty = _p(l['receivedQty']),
    ],
  );
  po.status = _e(PoStatus.values, j['status']);
  po.receivedDate = j['receivedDate'] == null ? null : _dt(j['receivedDate']);
  po.paid = _p(j['paid']);
  return po;
}

Map<String, dynamic> memberToJson(TeamMember m) =>
    {'id': m.id, 'name': m.name, 'contact': m.contact, 'role': m.role.name, 'invitedAt': _t(m.invitedAt)};
TeamMember memberFromJson(Map<String, dynamic> j) => TeamMember(
      id: j['id'] as String,
      name: j['name'] as String,
      contact: j['contact'] as String,
      role: _e(TeamRole.values, j['role']),
      invitedAt: _dt(j['invitedAt']),
    );
