import 'package:bizpilot_calc/bizpilot_calc.dart';

/// Domain entities. Money and quantities are always [Decimal]; quantities are
/// stored in the product's base unit (pieces). Posted documents are never
/// deleted: they are voided or reversed (see docs/01-ARCHITECTURE.md §5).

enum BusinessType { distribution, retail, brand, services }

enum InvoiceStatus { draft, confirmed, voided }

enum PayMethod { cash, bank, wallet, card, other }

enum MovementType { opening, purchaseReceipt, sale, saleReturn, adjustment, voidReversal }

enum AccountKind { cash, bank, wallet }

enum PoStatus { draft, approved, received, cancelled }

enum TxnKind { customerPayment, supplierPayment, expense, refund, opening }

class Business {
  Business({
    required this.id,
    required this.name,
    required this.type,
    this.currency = 'EGP',
    this.taxMode = TaxMode.none,
    Decimal? taxRate,
    Decimal? minMargin,
    this.allowNegativeStock = false,
    Decimal? monthlySalesTarget,
    this.isDemo = false,
  })  : taxRate = taxRate ?? Decimal.parse('0.14'),
        minMargin = minMargin ?? Decimal.parse('0.15'),
        monthlySalesTarget = monthlySalesTarget ?? Decimal.zero;

  final String id;
  String name;
  BusinessType type;
  String currency;
  TaxMode taxMode;
  Decimal taxRate;
  Decimal minMargin;
  bool allowNegativeStock;
  Decimal monthlySalesTarget;
  final bool isDemo;
}

class Product {
  Product({
    required this.id,
    required this.name,
    required this.sku,
    required this.category,
    required this.price,
    required this.avgCost,
    this.caseSize = 1,
    Decimal? reorderPoint,
    this.maxStock,
    this.supplierId,
    this.leadTimeDays,
    this.moq = 0,
    this.shelfLifeDays,
    this.active = true,
  }) : reorderPoint = reorderPoint ?? Decimal.zero;

  final String id;
  String name;
  String sku;
  String category;

  /// Selling price per base unit (piece), excluding tax.
  Decimal price;

  /// Moving weighted-average cost per base unit.
  Decimal avgCost;

  /// Pieces per case (explicit conversion, 1 = no case unit).
  int caseSize;
  Decimal reorderPoint;
  Decimal? maxStock;
  String? supplierId;
  int? leadTimeDays;
  int moq;
  int? shelfLifeDays;
  bool active;
}

class Customer {
  Customer({required this.id, required this.name, this.phone = '', this.termsDays = 14});
  final String id;
  String name;
  String phone;
  int termsDays;
}

class Supplier {
  Supplier({required this.id, required this.name, this.phone = '', this.leadTimeDays = 3, this.termsDays = 30});
  final String id;
  String name;
  String phone;
  int leadTimeDays;
  int termsDays;
}

class CashAccount {
  CashAccount({required this.id, required this.name, required this.kind});
  final String id;
  String name;
  final AccountKind kind;
}

class InvoiceLine {
  InvoiceLine({
    required this.productId,
    required this.qty,
    required this.unitPrice,
    Decimal? discount,
    Decimal? unitCost,
  })  : discount = discount ?? Decimal.zero,
        unitCost = unitCost ?? Decimal.zero;

  final String productId;
  Decimal qty;
  Decimal unitPrice;
  Decimal discount;

  /// Cost snapshot, written at confirmation.
  Decimal unitCost;

  /// Quantity already returned (base units).
  Decimal returnedQty = Decimal.zero;
}

class SalesInvoice {
  SalesInvoice({
    required this.id,
    required this.date,
    required this.dueDate,
    this.customerId,
    List<InvoiceLine>? lines,
    Decimal? invoiceDiscount,
    this.note = '',
  })  : lines = lines ?? [],
        invoiceDiscount = invoiceDiscount ?? Decimal.zero;

  final String id;
  String? number;
  String? customerId;
  DateTime date;
  DateTime dueDate;
  InvoiceStatus status = InvoiceStatus.draft;
  final List<InvoiceLine> lines;
  Decimal invoiceDiscount;
  String note;

  /// Totals frozen at confirmation (null while draft).
  InvoiceTotals? totals;

  /// Sum of payment allocations.
  Decimal paid = Decimal.zero;

  /// Net value credited by returns.
  Decimal returnedValue = Decimal.zero;

  Decimal get total => totals?.total ?? Decimal.zero;
  Decimal get balance => status == InvoiceStatus.confirmed
      ? total - paid - returnedValue
      : Decimal.zero;
  bool get isOpen => status == InvoiceStatus.confirmed && balance > Decimal.zero;
  bool isOverdue(DateTime asOf) => isOpen && dueDate.isBefore(DateTime(asOf.year, asOf.month, asOf.day));
}

class SalesReturn {
  SalesReturn({
    required this.id,
    required this.invoiceId,
    required this.date,
    required this.productId,
    required this.qty,
    required this.netValue,
    required this.costValue,
    required this.restock,
    required this.reason,
  });
  final String id;
  final String invoiceId;
  final DateTime date;
  final String productId;
  final Decimal qty;
  final Decimal netValue;
  final Decimal costValue;
  final bool restock;
  final String reason;
}

class Payment {
  Payment({
    required this.id,
    required this.date,
    required this.inflow,
    required this.partyId,
    required this.accountId,
    required this.method,
    required this.amount,
    Map<String, Decimal>? allocations,
  }) : allocations = allocations ?? {};
  final String id;
  final DateTime date;
  final bool inflow;
  final String? partyId;
  final String accountId;
  final PayMethod method;
  final Decimal amount;

  /// documentId → amount applied.
  final Map<String, Decimal> allocations;
}

class StockMovement {
  StockMovement({
    required this.id,
    required this.date,
    required this.productId,
    required this.type,
    required this.qty,
    required this.unitCost,
    this.refId,
    this.reason = '',
  });
  final String id;
  final DateTime date;
  final String productId;
  final MovementType type;

  /// Signed quantity in base units (+ in, − out).
  final Decimal qty;
  final Decimal unitCost;
  final String? refId;
  final String reason;
}

class AccountTxn {
  AccountTxn({
    required this.id,
    required this.accountId,
    required this.date,
    required this.amount,
    required this.kind,
    this.refId,
    this.memo = '',
  });
  final String id;
  final String accountId;
  final DateTime date;

  /// Signed: + money in, − money out.
  final Decimal amount;
  final TxnKind kind;
  final String? refId;
  final String memo;
}

class Expense {
  Expense({
    required this.id,
    required this.date,
    required this.category,
    required this.accountId,
    required this.amount,
    this.note = '',
  });
  final String id;
  final DateTime date;

  /// Category key (rent, salaries, fuel, utilities, marketing, other).
  final String category;
  final String accountId;
  final Decimal amount;
  final String note;
}

class PoLine {
  PoLine({required this.productId, required this.qty, required this.unitCost});
  final String productId;
  Decimal qty;
  Decimal unitCost;
  Decimal receivedQty = Decimal.zero;
}

class PurchaseOrder {
  PurchaseOrder({
    required this.id,
    required this.number,
    required this.supplierId,
    required this.date,
    required this.lines,
    this.fromAdvisor = false,
  });
  final String id;
  final String number;
  final String supplierId;
  final DateTime date;
  final List<PoLine> lines;
  final bool fromAdvisor;
  PoStatus status = PoStatus.draft;
  DateTime? receivedDate;
  Decimal paid = Decimal.zero;

  Decimal get orderValue => sumDecimals(lines.map((l) => roundHalfAway(l.qty * l.unitCost)));
  Decimal get receivedValue =>
      sumDecimals(lines.map((l) => roundHalfAway(l.receivedQty * l.unitCost)));
  Decimal get payable => receivedValue - paid;
}

/// Staff roles (mirrors public.app_role in the database).
enum TeamRole { owner, admin, manager, sales, inventory, finance, merchandiser }

/// A team member invited to the business. Invitations are delivered once
/// cloud sync is connected; until then they stay pending on this device.
class TeamMember {
  TeamMember({required this.id, required this.name, required this.contact, required this.role, required this.invitedAt});
  final String id;
  String name;
  String contact;
  TeamRole role;
  final DateTime invitedAt;
}
