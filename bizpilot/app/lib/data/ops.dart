import 'dart:math';

import 'package:bizpilot_calc/bizpilot_calc.dart';

import 'codec.dart';
import 'ledger.dart';
import 'models.dart';

/// Version of the operation format. A device that meets a newer operation
/// stops applying (and asks for an app update) instead of guessing.
const opFormatVersion = 1;

/// One user action, recorded so it can be replayed. Every change to business
/// data goes through an [Op]: locally it is applied straight away; in cloud
/// mode it is also queued, sent to the server (which puts all devices' ops
/// in one order) and replayed by every device in that same order, so all
/// devices end up with identical books.
///
/// Rules that keep replay deterministic:
/// - all inputs are in [args] (no clock, locale or random values at apply time);
/// - new rows get their id here, on the device, before the op is sent;
/// - an op either applies completely or throws [PostingException].
class Op {
  Op(this.kind, this.args, {String? id, DateTime? at, this.v = opFormatVersion})
      : id = id ?? newUuid(),
        at = at ?? DateTime.now();

  final String id;
  final String kind;
  final Map<String, dynamic> args;
  final DateTime at;
  final int v;

  Map<String, dynamic> toJson() => {'id': id, 'kind': kind, 'v': v, 'at': at.toIso8601String(), 'args': args};

  factory Op.fromJson(Map<String, dynamic> j) => Op(
        j['kind'] as String,
        Map<String, dynamic>.from(j['args'] as Map),
        id: j['id'] as String,
        at: DateTime.parse(j['at'] as String),
        v: (j['v'] as num?)?.toInt() ?? 1,
      );

  /// The id of the row this op creates or changes (for "waiting to sync" marks).
  String? get targetId => (args['id'] ?? args['invoiceId'] ?? args['poId'] ?? args['productId']) as String?;

  // ------------------------------------------------------------ constructors

  static Op snapshot(Ledger l) => Op('ledger.snapshot', {'ledger': l.toJson()});

  static Op businessUpdate({
    String? name,
    TaxMode? taxMode,
    Decimal? taxRate,
    Decimal? minMargin,
    Decimal? monthlySalesTarget,
    bool? allowNegativeStock,
  }) =>
      Op('business.update', {
        'name': ?name,
        'taxMode': ?taxMode?.name,
        'taxRate': ?taxRate?.toString(),
        'minMargin': ?minMargin?.toString(),
        'monthlySalesTarget': ?monthlySalesTarget?.toString(),
        'allowNegativeStock': ?allowNegativeStock,
      });

  static Op productAdd({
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
    required DateTime date,
  }) =>
      Op('product.add', {
        'id': newEntityId('p'),
        'name': name,
        'sku': sku,
        'category': category,
        'price': '$price',
        'cost': '$cost',
        'caseSize': caseSize,
        'openingQty': ?openingQty?.toString(),
        'reorderPoint': ?reorderPoint?.toString(),
        'supplierId': ?supplierId,
        'leadTimeDays': ?leadTimeDays,
        'moq': moq,
        'shelfLifeDays': ?shelfLifeDays,
        'date': date.toIso8601String(),
      });

  static Op productUpdate(
    String id, {
    required String name,
    required String sku,
    required String category,
    required Decimal price,
    required int caseSize,
    Decimal? reorderPoint,
    String? supplierId,
    int? leadTimeDays,
    int moq = 0,
    int? shelfLifeDays,
  }) =>
      Op('product.update', {
        'id': id,
        'name': name,
        'sku': sku,
        'category': category,
        'price': '$price',
        'caseSize': caseSize,
        'reorderPoint': ?reorderPoint?.toString(),
        'supplierId': ?supplierId,
        'leadTimeDays': ?leadTimeDays,
        'moq': moq,
        'shelfLifeDays': ?shelfLifeDays,
      });

  static Op customerAdd(String name, {String phone = '', int termsDays = 14}) =>
      Op('customer.add', {'id': newEntityId('c'), 'name': name, 'phone': phone, 'termsDays': termsDays});

  static Op customerUpdate(String id, {required String name, required String phone, required int termsDays}) =>
      Op('customer.update', {'id': id, 'name': name, 'phone': phone, 'termsDays': termsDays});

  static Op supplierAdd(String name, {String phone = '', int leadTimeDays = 3, int termsDays = 30}) => Op('supplier.add',
      {'id': newEntityId('s'), 'name': name, 'phone': phone, 'leadTimeDays': leadTimeDays, 'termsDays': termsDays});

  static Op supplierUpdate(String id,
          {required String name, required String phone, required int leadTimeDays, required int termsDays}) =>
      Op('supplier.update', {'id': id, 'name': name, 'phone': phone, 'leadTimeDays': leadTimeDays, 'termsDays': termsDays});

  /// Creates a draft (no [invoiceId]) or replaces an existing draft, and
  /// optionally confirms it, as one step: if confirmation fails, nothing changes.
  static Op saleSave({
    String? invoiceId,
    String? customerId,
    required DateTime date,
    required List<InvoiceLine> lines,
    Decimal? invoiceDiscount,
    bool confirm = false,
  }) =>
      Op('sale.save', {
        'id': invoiceId ?? newEntityId('i'),
        'isNew': invoiceId == null,
        'customerId': ?customerId,
        'date': date.toIso8601String(),
        'lines': [
          for (final l in lines)
            invoiceLineToJson(InvoiceLine(productId: l.productId, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount)),
        ],
        'invoiceDiscount': '${invoiceDiscount ?? Decimal.zero}',
        'confirm': confirm,
      });

  static Op saleConfirm(String invoiceId) => Op('sale.confirm', {'invoiceId': invoiceId});
  static Op saleDiscard(String invoiceId) => Op('sale.discard', {'invoiceId': invoiceId});
  static Op saleVoid(String invoiceId) => Op('sale.void', {'invoiceId': invoiceId});

  static Op saleReturn({
    required String invoiceId,
    required String productId,
    required Decimal qty,
    required bool restock,
    required String reason,
    String? refundAccountId,
    required DateTime date,
  }) =>
      Op('sale.return', {
        'invoiceId': invoiceId,
        'productId': productId,
        'qty': '$qty',
        'restock': restock,
        'reason': reason,
        'refundAccountId': ?refundAccountId,
        'date': date.toIso8601String(),
      });

  static Op paymentReceive({
    required Decimal amount,
    required String accountId,
    required PayMethod method,
    String? customerId,
    String? invoiceId,
    required DateTime date,
  }) =>
      Op('payment.receive', {
        'amount': '$amount',
        'accountId': accountId,
        'method': method.name,
        'customerId': ?customerId,
        'invoiceId': ?invoiceId,
        'date': date.toIso8601String(),
      });

  static Op stockAdjust(String productId, Decimal delta, String reason, {required DateTime date}) =>
      Op('stock.adjust', {'productId': productId, 'delta': '$delta', 'reason': reason, 'date': date.toIso8601String()});

  static Op stockCount(Map<String, Decimal> counted, {required String reason, required DateTime date}) => Op('stock.count', {
        'counted': {for (final e in counted.entries) e.key: '${e.value}'},
        'reason': reason,
        'date': date.toIso8601String(),
      });

  static Op poCreate({required String supplierId, required List<PoLine> lines, required DateTime date, bool fromAdvisor = false}) =>
      Op('po.create', {
        'id': newEntityId('po'),
        'supplierId': supplierId,
        'lines': [for (final l in lines) poLineToJson(l)],
        'date': date.toIso8601String(),
        'fromAdvisor': fromAdvisor,
      });

  static Op poApprove(String poId) => Op('po.approve', {'poId': poId});
  static Op poCancel(String poId) => Op('po.cancel', {'poId': poId});
  static Op poReceive(String poId, {required DateTime date}) => Op('po.receive', {'poId': poId, 'date': date.toIso8601String()});

  static Op poPay({required String poId, required Decimal amount, required String accountId, required DateTime date}) =>
      Op('po.pay', {'poId': poId, 'amount': '$amount', 'accountId': accountId, 'date': date.toIso8601String()});

  static Op expenseRecord({
    required String category,
    required Decimal amount,
    required String accountId,
    required DateTime date,
    String note = '',
  }) =>
      Op('expense.record',
          {'category': category, 'amount': '$amount', 'accountId': accountId, 'date': date.toIso8601String(), 'note': note});

  /// Local mode only: in cloud mode the team lives on the server.
  static Op teamInvite({required String name, required String contact, required TeamRole role, required DateTime now}) =>
      Op('team.invite', {'name': name, 'contact': contact, 'role': role.name, 'now': now.toIso8601String()});
  static Op teamRemove(String memberId) => Op('team.remove', {'id': memberId});
}

/// Raised for an op this version of the app does not understand.
class UnsupportedOp implements Exception {
  UnsupportedOp(this.kind, this.v);
  final String kind;
  final int v;
  @override
  String toString() => 'UnsupportedOp($kind v$v)';
}

/// Permission each op needs (same table as the server's `op_permission`).
const opPermissions = <String, String>{
  'ledger.snapshot': 'business.snapshot',
  'business.update': 'business.manage',
  'product.add': 'catalog.write',
  'product.update': 'catalog.write',
  'customer.add': 'customers.write',
  'customer.update': 'customers.write',
  'supplier.add': 'suppliers.write',
  'supplier.update': 'suppliers.write',
  'sale.save': 'sales.post',
  'sale.confirm': 'sales.post',
  'sale.discard': 'sales.post',
  'sale.void': 'sales.void',
  'sale.return': 'sales.void',
  'payment.receive': 'payments.receive',
  'stock.adjust': 'inventory.adjust',
  'stock.count': 'inventory.adjust',
  'po.create': 'purchasing.write',
  'po.approve': 'purchasing.approve',
  'po.cancel': 'purchasing.approve',
  'po.receive': 'purchasing.receive',
  'po.pay': 'payments.pay',
  'expense.record': 'finance.write',
};

/// Same matrix as the server's `role_permissions` (used to hide or refuse
/// actions early; the server checks again).
const rolePermissions = <TeamRole, Set<String>>{
  TeamRole.owner: {'*'},
  TeamRole.admin: {
    'business.manage', 'team.manage', 'catalog.write', 'sales.post', 'sales.void', 'payments.receive', 'payments.pay',
    'inventory.adjust', 'purchasing.write', 'purchasing.approve', 'purchasing.receive', 'finance.write',
    'customers.write', 'suppliers.write', 'audit.read', 'costs.read',
  },
  TeamRole.manager: {
    'catalog.write', 'sales.post', 'sales.void', 'payments.receive', 'inventory.adjust', 'purchasing.write',
    'purchasing.approve', 'purchasing.receive', 'customers.write', 'suppliers.write', 'costs.read',
  },
  TeamRole.sales: {'sales.post', 'payments.receive', 'customers.write'},
  TeamRole.inventory: {'catalog.write', 'inventory.adjust', 'purchasing.write', 'purchasing.receive', 'costs.read'},
  TeamRole.finance: {'payments.receive', 'payments.pay', 'finance.write', 'costs.read'},
  TeamRole.merchandiser: {'visits.write'},
};

bool roleAllows(TeamRole role, String permission) {
  final p = rolePermissions[role]!;
  return p.contains('*') || p.contains(permission);
}

/// Applies [op]. Returns the ledger to use afterwards (a snapshot replaces
/// it; every other op changes [ledger] in place and returns it).
Ledger applyOp(Ledger? ledger, Op op) {
  if (op.v > opFormatVersion) throw UnsupportedOp(op.kind, op.v);
  final a = op.args;
  if (op.kind == 'ledger.snapshot') return Ledger.fromJson(Map<String, dynamic>.from(a['ledger'] as Map));
  final l = ledger ?? (throw PostingException('no_business'));
  Decimal dec(String k) => Decimal.parse(a[k] as String);
  Decimal? decN(String k) => a[k] == null ? null : Decimal.parse(a[k] as String);
  DateTime date([String k = 'date']) => DateTime.parse(a[k] as String);
  int? intN(String k) => (a[k] as num?)?.toInt();
  String str(String k) => a[k] as String;
  List<Map<String, dynamic>> maps(String k) => [for (final e in a[k] as List) Map<String, dynamic>.from(e as Map)];

  switch (op.kind) {
    case 'business.update':
      final b = l.business;
      final name = a['name'] as String?;
      final taxRate = decN('taxRate');
      final minMargin = decN('minMargin');
      final target = decN('monthlySalesTarget');
      if (name != null && name.trim().isEmpty) throw PostingException('name_required');
      if ((taxRate != null && (taxRate < Decimal.zero || taxRate >= Decimal.one)) ||
          (minMargin != null && (minMargin < Decimal.zero || minMargin >= Decimal.one)) ||
          (target != null && target < Decimal.zero)) {
        throw PostingException('invalid_amount');
      }
      if (name != null) b.name = name.trim();
      if (a['taxMode'] != null) b.taxMode = TaxMode.values.byName(str('taxMode'));
      if (taxRate != null) b.taxRate = taxRate;
      if (minMargin != null) b.minMargin = minMargin;
      if (target != null) b.monthlySalesTarget = target;
      if (a['allowNegativeStock'] != null) b.allowNegativeStock = a['allowNegativeStock'] as bool;
    case 'product.add':
      l.addProduct(
        id: str('id'),
        name: str('name'),
        sku: str('sku'),
        category: str('category'),
        price: dec('price'),
        cost: dec('cost'),
        caseSize: intN('caseSize') ?? 1,
        openingQty: decN('openingQty'),
        reorderPoint: decN('reorderPoint'),
        supplierId: a['supplierId'] as String?,
        leadTimeDays: intN('leadTimeDays'),
        moq: intN('moq') ?? 0,
        shelfLifeDays: intN('shelfLifeDays'),
        date: date(),
      );
    case 'product.update':
      final p = l.products[str('id')] ?? (throw PostingException('not_found'));
      final price = dec('price');
      if (str('name').trim().isEmpty) throw PostingException('name_required');
      if (price < Decimal.zero) throw PostingException('invalid_amount');
      p
        ..name = str('name').trim()
        ..sku = str('sku').trim()
        ..category = str('category').trim()
        ..price = price
        ..caseSize = (intN('caseSize') ?? 1).clamp(1, 100000)
        ..reorderPoint = decN('reorderPoint') ?? Decimal.zero
        ..supplierId = a['supplierId'] as String?
        ..leadTimeDays = intN('leadTimeDays')
        ..moq = intN('moq') ?? 0
        ..shelfLifeDays = intN('shelfLifeDays');
    case 'customer.add':
      l.addCustomer(str('name'), phone: str('phone'), termsDays: intN('termsDays') ?? 14, id: str('id'));
    case 'customer.update':
      l.updateCustomer(str('id'), name: str('name'), phone: str('phone'), termsDays: intN('termsDays') ?? 0);
    case 'supplier.add':
      l.addSupplier(str('name'),
          phone: str('phone'), leadTimeDays: intN('leadTimeDays') ?? 3, termsDays: intN('termsDays') ?? 30, id: str('id'));
    case 'supplier.update':
      l.updateSupplier(str('id'),
          name: str('name'), phone: str('phone'), leadTimeDays: intN('leadTimeDays') ?? 0, termsDays: intN('termsDays') ?? 0);
    case 'sale.save':
      final id = str('id');
      final lines = [for (final m in maps('lines')) invoiceLineFromJson(m)];
      final isNew = a['isNew'] as bool;
      if (isNew) {
        l.createDraftInvoice(
            id: id, customerId: a['customerId'] as String?, date: date(), lines: lines, invoiceDiscount: dec('invoiceDiscount'));
      } else {
        // Keep the old draft so a failed confirmation leaves it untouched.
        final old = l.invoices[id];
        if (old == null) throw PostingException('not_found');
        final before = (old.customerId, old.date, old.dueDate, old.invoiceDiscount, List.of(old.lines));
        l.updateDraft(id, customerId: a['customerId'] as String?, date: date(), lines: lines, invoiceDiscount: dec('invoiceDiscount'));
        if (a['confirm'] == true) {
          try {
            l.confirmInvoice(id);
          } on PostingException {
            old
              ..customerId = before.$1
              ..date = before.$2
              ..dueDate = before.$3
              ..invoiceDiscount = before.$4;
            old.lines
              ..clear()
              ..addAll(before.$5);
            rethrow;
          }
        }
        return l;
      }
      if (a['confirm'] == true) {
        try {
          l.confirmInvoice(id);
        } on PostingException {
          l.discardDraft(id);
          rethrow;
        }
      }
    case 'sale.confirm':
      l.confirmInvoice(str('invoiceId'));
    case 'sale.discard':
      l.discardDraft(str('invoiceId'));
    case 'sale.void':
      l.voidInvoice(str('invoiceId'));
    case 'sale.return':
      l.returnItems(
        invoiceId: str('invoiceId'),
        productId: str('productId'),
        qty: dec('qty'),
        restock: a['restock'] as bool,
        reason: str('reason'),
        refundAccountId: a['refundAccountId'] as String?,
        date: date(),
      );
    case 'payment.receive':
      l.receivePayment(
        amount: dec('amount'),
        accountId: str('accountId'),
        method: PayMethod.values.byName(str('method')),
        customerId: a['customerId'] as String?,
        invoiceId: a['invoiceId'] as String?,
        date: date(),
      );
    case 'stock.adjust':
      l.adjustStock(str('productId'), dec('delta'), str('reason'), date: date());
    case 'stock.count':
      final counted = {for (final e in (a['counted'] as Map).entries) e.key as String: Decimal.parse(e.value as String)};
      l.postStockCount(counted, reason: str('reason'), date: date());
    case 'po.create':
      l.createPurchaseOrder(
        id: str('id'),
        supplierId: str('supplierId'),
        lines: [for (final m in maps('lines')) poLineFromJson(m)],
        date: date(),
        fromAdvisor: a['fromAdvisor'] as bool? ?? false,
      );
    case 'po.approve':
      l.approvePurchaseOrder(str('poId'));
    case 'po.cancel':
      l.cancelPurchaseOrder(str('poId'));
    case 'po.receive':
      l.receivePurchaseOrder(str('poId'), date: date());
    case 'po.pay':
      l.paySupplier(poId: str('poId'), amount: dec('amount'), accountId: str('accountId'), date: date());
    case 'expense.record':
      l.recordExpense(
          category: str('category'), amount: dec('amount'), accountId: str('accountId'), date: date(), note: str('note'));
    case 'team.invite':
      l.inviteMember(name: str('name'), contact: str('contact'), role: TeamRole.values.byName(str('role')), now: date('now'));
    case 'team.remove':
      l.removeMember(str('id'));
    default:
      throw UnsupportedOp(op.kind, op.v);
  }
  return l;
}

final _rng = Random.secure();

/// Random RFC 4122 v4 id (op ids; the server stores them as uuid).
String newUuid() {
  final b = List<int>.generate(16, (_) => _rng.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

/// Row id chosen on the device, unique across devices (e.g. "i_k3v9q2x8mz4a").
String newEntityId(String prefix) {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  return '${prefix}_${List.generate(12, (_) => alphabet[_rng.nextInt(alphabet.length)]).join()}';
}
