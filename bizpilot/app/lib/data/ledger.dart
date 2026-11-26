import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'models.dart';

/// Error raised by posting rules. [code] maps to a localized message.
class PostingException implements Exception {
  PostingException(this.code, [this.detail]);
  final String code;
  final String? detail;
  @override
  String toString() => 'PostingException($code${detail == null ? '' : ': $detail'})';
}

DateTime dateOnly(DateTime d) => DateTime(d.year, d.month, d.day);

/// Local posting engine (demo / offline-preview mode).
///
/// Mirrors the server posting RPCs in `supabase/migrations`: every posting
/// method validates state, writes append-only ledger rows (stock movements,
/// account transactions) and never deletes posted documents.
class Ledger {
  Ledger(this.business);

  final Business business;
  final Map<String, Product> products = {};
  final Map<String, Customer> customers = {};
  final Map<String, Supplier> suppliers = {};
  final Map<String, CashAccount> accounts = {};
  final Map<String, SalesInvoice> invoices = {};
  final Map<String, PurchaseOrder> purchaseOrders = {};
  final List<SalesReturn> returns = [];
  final List<Payment> payments = [];
  final List<StockMovement> movements = [];
  final List<AccountTxn> txns = [];
  final List<Expense> expenses = [];

  final Map<String, Decimal> _onHand = {};
  int _idSeq = 0;
  int _invoiceSeq = 0;
  int _poSeq = 0;

  String newId(String prefix) => '$prefix${++_idSeq}';

  // ---------------------------------------------------------------- queries

  Decimal onHand(String productId) => _onHand[productId] ?? Decimal.zero;

  Decimal accountBalance(String accountId) => sumDecimals(
      txns.where((t) => t.accountId == accountId).map((t) => t.amount));

  Decimal get cashTotal => sumDecimals(accounts.keys.map(accountBalance));

  Decimal customerBalance(String customerId) => sumDecimals(invoices.values
      .where((i) => i.customerId == customerId && i.isOpen)
      .map((i) => i.balance));

  Decimal supplierPayable(String supplierId) => sumDecimals(purchaseOrders.values
      .where((p) => p.supplierId == supplierId && p.status == PoStatus.received)
      .map((p) => p.payable));

  /// Recomputes on-hand from the ledger. Must always equal [onHand].
  Decimal reconcileOnHand(String productId) => sumDecimals(
      movements.where((m) => m.productId == productId).map((m) => m.qty));

  Decimal inboundQty(String productId) => sumDecimals(purchaseOrders.values
      .where((p) => p.status == PoStatus.approved)
      .expand((p) => p.lines)
      .where((l) => l.productId == productId)
      .map((l) => l.qty - l.receivedQty));

  List<SalesInvoice> openInvoicesFor(String? customerId) => invoices.values
      .where((i) => i.isOpen && i.customerId == customerId)
      .toList()
    ..sort((a, b) => a.date.compareTo(b.date));

  // --------------------------------------------------------------- master data

  Product addProduct({
    required String name,
    required String sku,
    required String category,
    required Decimal price,
    required Decimal cost,
    int caseSize = 1,
    Decimal? openingQty,
    Decimal? reorderPoint,
    String? supplierId,
    int? leadTimeDays,
    int moq = 0,
    int? shelfLifeDays,
    DateTime? date,
  }) {
    if (name.trim().isEmpty) throw PostingException('name_required');
    if (price < Decimal.zero || cost < Decimal.zero) throw PostingException('invalid_amount');
    final p = Product(
      id: newId('p'),
      name: name.trim(),
      sku: sku.trim(),
      category: category.trim(),
      price: price,
      avgCost: cost,
      caseSize: caseSize < 1 ? 1 : caseSize,
      reorderPoint: reorderPoint,
      supplierId: supplierId,
      leadTimeDays: leadTimeDays,
      moq: moq,
      shelfLifeDays: shelfLifeDays,
    );
    products[p.id] = p;
    if (openingQty != null && openingQty > Decimal.zero) {
      _move(p, MovementType.opening, openingQty, cost, date ?? DateTime.now(), reason: 'opening');
    }
    return p;
  }

  Customer addCustomer(String name, {String phone = '', int termsDays = 14}) {
    if (name.trim().isEmpty) throw PostingException('name_required');
    final c = Customer(id: newId('c'), name: name.trim(), phone: phone, termsDays: termsDays);
    customers[c.id] = c;
    return c;
  }

  Supplier addSupplier(String name, {String phone = '', int leadTimeDays = 3, int termsDays = 30}) {
    if (name.trim().isEmpty) throw PostingException('name_required');
    final s = Supplier(
        id: newId('s'), name: name.trim(), phone: phone, leadTimeDays: leadTimeDays, termsDays: termsDays);
    suppliers[s.id] = s;
    return s;
  }

  CashAccount addAccount(String name, AccountKind kind, {Decimal? opening, DateTime? date}) {
    final a = CashAccount(id: newId('a'), name: name, kind: kind);
    accounts[a.id] = a;
    if (opening != null && opening != Decimal.zero) {
      txns.add(AccountTxn(
          id: newId('t'), accountId: a.id, date: date ?? DateTime.now(), amount: opening, kind: TxnKind.opening));
    }
    return a;
  }

  // ------------------------------------------------------------------- sales

  SalesInvoice createDraftInvoice({String? customerId, DateTime? date, List<InvoiceLine>? lines, Decimal? invoiceDiscount}) {
    final d = dateOnly(date ?? DateTime.now());
    final terms = customerId == null ? 0 : (customers[customerId]?.termsDays ?? 0);
    final inv = SalesInvoice(
      id: newId('i'),
      date: d,
      dueDate: d.add(Duration(days: terms)),
      customerId: customerId,
      lines: lines,
      invoiceDiscount: invoiceDiscount,
    );
    invoices[inv.id] = inv;
    return inv;
  }

  /// Totals preview for a draft (cost uses current average cost).
  InvoiceTotals previewTotals(List<InvoiceLine> lines, Decimal invoiceDiscount) => computeInvoice(
        [
          for (final l in lines)
            InvoiceLineInput(
              qty: l.qty,
              unitPrice: l.unitPrice,
              unitCost: products[l.productId]?.avgCost ?? Decimal.zero,
              discount: l.discount,
              taxRate: business.taxRate,
            ),
        ],
        invoiceDiscount: invoiceDiscount,
        taxMode: business.taxMode,
      );

  void discardDraft(String invoiceId) {
    final inv = _invoice(invoiceId);
    if (inv.status != InvoiceStatus.draft) throw PostingException('invalid_state');
    invoices.remove(invoiceId);
  }

  /// Confirms (posts) a draft: freezes cost snapshot and totals, assigns the
  /// next gapless number, reduces stock. Revenue is recognised here, once.
  SalesInvoice confirmInvoice(String invoiceId) {
    final inv = _invoice(invoiceId);
    if (inv.status != InvoiceStatus.draft) throw PostingException('invalid_state');
    if (inv.lines.isEmpty) throw PostingException('empty_invoice');
    for (final l in inv.lines) {
      if (l.qty <= Decimal.zero || l.unitPrice < Decimal.zero) throw PostingException('invalid_amount');
      if (l.discount < Decimal.zero || l.discount >= Decimal.one) throw PostingException('invalid_discount');
    }
    final need = <String, Decimal>{};
    for (final l in inv.lines) {
      need[l.productId] = (need[l.productId] ?? Decimal.zero) + l.qty;
    }
    if (!business.allowNegativeStock) {
      for (final e in need.entries) {
        if (onHand(e.key) < e.value) {
          throw PostingException('insufficient_stock', products[e.key]?.name);
        }
      }
    }
    for (final l in inv.lines) {
      l.unitCost = products[l.productId]!.avgCost;
    }
    inv.totals = computeInvoice(
      [
        for (final l in inv.lines)
          InvoiceLineInput(
              qty: l.qty, unitPrice: l.unitPrice, unitCost: l.unitCost, discount: l.discount, taxRate: business.taxRate),
      ],
      invoiceDiscount: inv.invoiceDiscount,
      taxMode: business.taxMode,
    );
    inv.number = 'INV-${(++_invoiceSeq).toString().padLeft(5, '0')}';
    inv.status = InvoiceStatus.confirmed;
    for (final l in inv.lines) {
      _move(products[l.productId]!, MovementType.sale, -l.qty, l.unitCost, inv.date, refId: inv.id);
    }
    return inv;
  }

  /// Receives a customer payment. With [invoiceId] it settles that invoice;
  /// otherwise it settles the customer's open invoices oldest-first.
  /// A payment never creates revenue.
  Payment receivePayment({
    required Decimal amount,
    required String accountId,
    required PayMethod method,
    String? customerId,
    String? invoiceId,
    DateTime? date,
  }) {
    if (amount <= Decimal.zero) throw PostingException('invalid_amount');
    if (!accounts.containsKey(accountId)) throw PostingException('account_required');
    final targets = invoiceId != null ? [_invoice(invoiceId)] : openInvoicesFor(customerId);
    if (targets.isEmpty || targets.any((t) => !t.isOpen)) throw PostingException('nothing_to_pay');
    final alloc = allocatePaymentFifo(amount, [for (final t in targets) t.balance]);
    if (alloc.credit > Decimal.zero) throw PostingException('overpayment');
    final payment = Payment(
      id: newId('pay'),
      date: dateOnly(date ?? DateTime.now()),
      inflow: true,
      partyId: customerId ?? targets.first.customerId,
      accountId: accountId,
      method: method,
      amount: amount,
    );
    for (var k = 0; k < targets.length; k++) {
      final applied = alloc.applied[k];
      if (applied > Decimal.zero) {
        targets[k].paid += applied;
        payment.allocations[targets[k].id] = applied;
      }
    }
    payments.add(payment);
    txns.add(AccountTxn(
        id: newId('t'),
        accountId: accountId,
        date: payment.date,
        amount: amount,
        kind: TxnKind.customerPayment,
        refId: payment.id));
    return payment;
  }

  /// Voids an unpaid confirmed invoice; stock comes back at the snapshot cost.
  void voidInvoice(String invoiceId) {
    final inv = _invoice(invoiceId);
    if (inv.status != InvoiceStatus.confirmed) throw PostingException('invalid_state');
    if (inv.paid > Decimal.zero || inv.returnedValue > Decimal.zero) throw PostingException('has_payments');
    for (final l in inv.lines) {
      _receiveAtCost(products[l.productId]!, l.qty, l.unitCost, inv.date, MovementType.voidReversal, inv.id);
    }
    inv.status = InvoiceStatus.voided;
  }

  /// Returns [qty] of [productId] from a confirmed invoice. The credit first
  /// reduces the open balance; any excess is refunded from [refundAccountId].
  SalesReturn returnItems({
    required String invoiceId,
    required String productId,
    required Decimal qty,
    required bool restock,
    required String reason,
    String? refundAccountId,
    DateTime? date,
  }) {
    final inv = _invoice(invoiceId);
    if (inv.status != InvoiceStatus.confirmed) throw PostingException('invalid_state');
    final idx = inv.lines.indexWhere((l) => l.productId == productId && l.qty - l.returnedQty > Decimal.zero);
    if (idx < 0) throw PostingException('return_exceeds');
    final line = inv.lines[idx];
    if (qty <= Decimal.zero || qty > line.qty - line.returnedQty) throw PostingException('return_exceeds');
    final lt = inv.totals!.lines[idx];
    Decimal share(Decimal v) => roundHalfAway(safeDiv(v * qty, line.qty)!);
    final netValue = share(lt.net);
    final creditTotal = share(lt.total);
    final costValue = roundHalfAway(qty * line.unitCost);
    final balanceBefore = inv.balance;
    final refund = creditTotal > balanceBefore ? creditTotal - balanceBefore : Decimal.zero;
    if (refund > Decimal.zero && (refundAccountId == null || !accounts.containsKey(refundAccountId))) {
      throw PostingException('account_required');
    }
    final d = dateOnly(date ?? DateTime.now());
    line.returnedQty += qty;
    inv.returnedValue += creditTotal;
    if (refund > Decimal.zero) {
      // Refund cash: reduces what was paid, keeping balance = 0.
      inv.paid -= refund;
      final p = Payment(
          id: newId('pay'),
          date: d,
          inflow: false,
          partyId: inv.customerId,
          accountId: refundAccountId!,
          method: PayMethod.cash,
          amount: refund,
          allocations: {inv.id: refund});
      payments.add(p);
      txns.add(AccountTxn(
          id: newId('t'), accountId: refundAccountId, date: d, amount: -refund, kind: TxnKind.refund, refId: p.id));
    }
    if (restock) {
      _receiveAtCost(products[productId]!, qty, line.unitCost, d, MovementType.saleReturn, inv.id);
    }
    final r = SalesReturn(
      id: newId('r'),
      invoiceId: inv.id,
      date: d,
      productId: productId,
      qty: qty,
      netValue: netValue,
      costValue: costValue,
      restock: restock,
      reason: reason,
    );
    returns.add(r);
    return r;
  }

  // --------------------------------------------------------------- inventory

  /// Manual adjustment (damage, found stock, correction). Reason required.
  StockMovement adjustStock(String productId, Decimal delta, String reason, {DateTime? date}) {
    final p = products[productId] ?? (throw PostingException('not_found'));
    if (delta == Decimal.zero) throw PostingException('invalid_amount');
    if (reason.trim().isEmpty) throw PostingException('reason_required');
    if (!business.allowNegativeStock && onHand(productId) + delta < Decimal.zero) {
      throw PostingException('insufficient_stock', p.name);
    }
    return _move(p, MovementType.adjustment, delta, p.avgCost, dateOnly(date ?? DateTime.now()), reason: reason);
  }

  // -------------------------------------------------------------- purchasing

  PurchaseOrder createPurchaseOrder({
    required String supplierId,
    required List<PoLine> lines,
    DateTime? date,
    bool fromAdvisor = false,
  }) {
    if (!suppliers.containsKey(supplierId)) throw PostingException('supplier_required');
    if (lines.isEmpty || lines.any((l) => l.qty <= Decimal.zero)) throw PostingException('empty_invoice');
    final po = PurchaseOrder(
      id: newId('po'),
      number: 'PO-${(++_poSeq).toString().padLeft(5, '0')}',
      supplierId: supplierId,
      date: dateOnly(date ?? DateTime.now()),
      lines: lines,
      fromAdvisor: fromAdvisor,
    );
    purchaseOrders[po.id] = po;
    return po;
  }

  /// Owner/manager approval. The app never sends a PO to a supplier itself.
  void approvePurchaseOrder(String poId) {
    final po = _po(poId);
    if (po.status != PoStatus.draft) throw PostingException('invalid_state');
    po.status = PoStatus.approved;
  }

  void cancelPurchaseOrder(String poId) {
    final po = _po(poId);
    if (po.status != PoStatus.draft && po.status != PoStatus.approved) throw PostingException('invalid_state');
    po.status = PoStatus.cancelled;
  }

  /// Accepts the goods: stock in, weighted-average cost updated, payable created.
  void receivePurchaseOrder(String poId, {DateTime? date}) {
    final po = _po(poId);
    if (po.status != PoStatus.approved) throw PostingException('invalid_state');
    final d = dateOnly(date ?? DateTime.now());
    for (final l in po.lines) {
      final remaining = l.qty - l.receivedQty;
      if (remaining <= Decimal.zero) continue;
      _receiveAtCost(products[l.productId]!, remaining, l.unitCost, d, MovementType.purchaseReceipt, po.id);
      l.receivedQty += remaining;
    }
    po.status = PoStatus.received;
    po.receivedDate = d;
  }

  Payment paySupplier({
    required String poId,
    required Decimal amount,
    required String accountId,
    PayMethod method = PayMethod.bank,
    DateTime? date,
  }) {
    final po = _po(poId);
    if (po.status != PoStatus.received) throw PostingException('invalid_state');
    if (amount <= Decimal.zero) throw PostingException('invalid_amount');
    if (amount > po.payable) throw PostingException('overpayment');
    if (!accounts.containsKey(accountId)) throw PostingException('account_required');
    final d = dateOnly(date ?? DateTime.now());
    po.paid += amount;
    final p = Payment(
        id: newId('pay'),
        date: d,
        inflow: false,
        partyId: po.supplierId,
        accountId: accountId,
        method: method,
        amount: amount,
        allocations: {po.id: amount});
    payments.add(p);
    txns.add(AccountTxn(
        id: newId('t'), accountId: accountId, date: d, amount: -amount, kind: TxnKind.supplierPayment, refId: p.id));
    return p;
  }

  // ----------------------------------------------------------------- finance

  Expense recordExpense({
    required String category,
    required Decimal amount,
    required String accountId,
    DateTime? date,
    String note = '',
  }) {
    if (amount <= Decimal.zero) throw PostingException('invalid_amount');
    if (!accounts.containsKey(accountId)) throw PostingException('account_required');
    final d = dateOnly(date ?? DateTime.now());
    final e = Expense(id: newId('e'), date: d, category: category, accountId: accountId, amount: amount, note: note);
    expenses.add(e);
    txns.add(AccountTxn(id: newId('t'), accountId: accountId, date: d, amount: -amount, kind: TxnKind.expense, refId: e.id));
    return e;
  }

  // ---------------------------------------------------------------- internal

  StockMovement _move(Product p, MovementType type, Decimal qty, Decimal unitCost, DateTime date,
      {String? refId, String reason = ''}) {
    final m = StockMovement(
      id: newId('m'),
      date: dateOnly(date),
      productId: p.id,
      type: type,
      qty: qty,
      unitCost: unitCost,
      refId: refId,
      reason: reason,
    );
    movements.add(m);
    _onHand[p.id] = onHand(p.id) + qty;
    return m;
  }

  void _receiveAtCost(Product p, Decimal qty, Decimal unitCost, DateTime date, MovementType type, String refId) {
    p.avgCost = weightedAverageCost(
        onHand: onHand(p.id), currentAverage: p.avgCost, receivedQty: qty, receivedUnitCost: unitCost);
    _move(p, type, qty, unitCost, date, refId: refId);
  }

  SalesInvoice _invoice(String id) => invoices[id] ?? (throw PostingException('not_found'));
  PurchaseOrder _po(String id) => purchaseOrders[id] ?? (throw PostingException('not_found'));
}
