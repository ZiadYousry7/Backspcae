// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appName => 'بيزبايلوت';

  @override
  String get tagline => 'أعمالك. في لوحة واحدة.';

  @override
  String get navHome => 'الرئيسية';

  @override
  String get navSales => 'المبيعات';

  @override
  String get navInventory => 'المخزون';

  @override
  String get navFinance => 'المالية';

  @override
  String get navMore => 'المزيد';

  @override
  String get save => 'حفظ';

  @override
  String get cancel => 'إلغاء';

  @override
  String get confirm => 'تأكيد';

  @override
  String get close => 'إغلاق';

  @override
  String get add => 'إضافة';

  @override
  String get edit => 'تعديل';

  @override
  String get all => 'الكل';

  @override
  String get optional => 'اختياري';

  @override
  String get seeAll => 'عرض الكل';

  @override
  String get demoBanner => 'بيانات تجريبية · محفوظة على هذا الجهاز';

  @override
  String get localModeNote =>
      'بياناتك محفوظة على هذا الجهاز. سجّل دخولك (المزيد ← المزامنة السحابية) عشان تتحفظ على السحابة.';

  @override
  String get errNameRequired => 'الاسم مطلوب.';

  @override
  String get errInvalidAmount => 'أدخل مبلغًا صحيحًا أكبر من صفر.';

  @override
  String get errInvalidDiscount => 'يجب أن يكون الخصم بين ٠٪ و٩٩٪.';

  @override
  String errInsufficientStock(String name) {
    return 'المخزون غير كافٍ لـ $name.';
  }

  @override
  String get errInvalidState =>
      'هذا الإجراء غير مسموح في حالة المستند الحالية.';

  @override
  String get errEmptyInvoice => 'أضف صنفًا واحدًا على الأقل.';

  @override
  String get errNothingToPay => 'لا يوجد رصيد مستحق للسداد.';

  @override
  String get errOverpayment => 'المبلغ أكبر من الرصيد المستحق.';

  @override
  String get errHasPayments =>
      'لا يمكن إلغاء فاتورة عليها مدفوعات أو مرتجعات. استخدم المرتجع.';

  @override
  String get errReturnExceeds => 'كمية المرتجع أكبر من الكمية المباعة.';

  @override
  String get errReasonRequired => 'السبب مطلوب.';

  @override
  String get errAccountRequired => 'اختر الحساب.';

  @override
  String get errSupplierRequired => 'اختر المورد.';

  @override
  String get errGeneric => 'حدث خطأ ما. حاول مرة أخرى.';

  @override
  String get msgSaved => 'تم الحفظ';

  @override
  String msgInvoiceConfirmed(String number) {
    return 'تم تأكيد الفاتورة $number';
  }

  @override
  String get msgPaymentRecorded => 'تم تسجيل الدفعة';

  @override
  String get welcomeTitle => 'مرحبًا بك في بيزبايلوت';

  @override
  String get welcomeBody =>
      'المبيعات والمخزون والنقدية ونصائح شراء ذكية، بالعربية أو الإنجليزية.';

  @override
  String get chooseLanguage => 'اللغة';

  @override
  String get exploreDemo => 'جرّب نشاطًا تجريبيًا';

  @override
  String get exploreDemoHint => 'موزّع مواد غذائية بنشاط واقعي لمدة ٧٥ يومًا';

  @override
  String get setupMyBusiness => 'أنشئ نشاطي التجاري';

  @override
  String get businessName => 'اسم النشاط';

  @override
  String get businessType => 'نوع النشاط';

  @override
  String get currency => 'العملة';

  @override
  String get typeDistribution => 'جملة / توزيع';

  @override
  String get typeRetail => 'متجر تجزئة';

  @override
  String get typeBrand => 'علامة تجارية / بيع أونلاين';

  @override
  String get typeServices => 'خدمات';

  @override
  String get createBusiness => 'إنشاء النشاط';

  @override
  String get disclaimerManagement =>
      'بيزبايلوت تقارير إدارية، وليس محاسبة قانونية أو إقرارات ضريبية.';

  @override
  String get rangeToday => 'اليوم';

  @override
  String get rangeLast7 => '٧ أيام';

  @override
  String get rangeThisMonth => 'هذا الشهر';

  @override
  String get rangeLastMonth => 'الشهر الماضي';

  @override
  String get kpiNetSales => 'صافي المبيعات';

  @override
  String get kpiGrossProfit => 'مجمل الربح';

  @override
  String kpiMargin(String value) {
    return 'هامش $value';
  }

  @override
  String get kpiOperatingProfit => 'ربح التشغيل (تقديري)';

  @override
  String get kpiExpenses => 'المصروفات';

  @override
  String get kpiCash => 'رصيد النقدية';

  @override
  String get kpiReceivables => 'مستحقات العملاء';

  @override
  String get kpiPayables => 'مستحقات الموردين';

  @override
  String get kpiInventoryValue => 'قيمة المخزون';

  @override
  String kpiTarget(String pct) {
    return '$pct من المستهدف';
  }

  @override
  String overdueAmount(String amount) {
    return '$amount متأخرة';
  }

  @override
  String invoicesCount(int count) {
    return '$count فاتورة';
  }

  @override
  String get partialCostData => 'بيانات تكلفة ناقصة';

  @override
  String get basedOnRecordedExpenses => 'حسب المصروفات المسجلة';

  @override
  String get allAccounts => 'كل الحسابات';

  @override
  String stockItemsAtRisk(int count) {
    return '$count أصناف في خطر';
  }

  @override
  String get salesTrend => 'اتجاه المبيعات';

  @override
  String get topProducts => 'الأصناف الأعلى مبيعًا';

  @override
  String get alerts => 'التنبيهات';

  @override
  String get noAlerts => 'كل شيء على ما يرام. لا شيء يحتاج انتباهك.';

  @override
  String get quickActions => 'إجراءات سريعة';

  @override
  String alertOutOfStock(int count) {
    return '$count أصناف نفدت من المخزون';
  }

  @override
  String alertLowStock(int count) {
    return '$count أصناف عند حد إعادة الطلب أو أقل';
  }

  @override
  String alertOverdue(int count, String amount) {
    return '$count فواتير متأخرة ($amount)';
  }

  @override
  String alertDraftPos(int count) {
    return '$count أوامر شراء بانتظار الموافقة';
  }

  @override
  String alertDraftInvoices(int count) {
    return '$count فواتير مسودة غير مؤكدة';
  }

  @override
  String get actionNewSale => 'بيع جديد';

  @override
  String get actionExpense => 'مصروف';

  @override
  String get actionReceivePayment => 'تحصيل دفعة';

  @override
  String get actionAddProduct => 'إضافة صنف';

  @override
  String get aiPartner => 'الشريك التجاري';

  @override
  String get invoices => 'الفواتير';

  @override
  String get customers => 'العملاء';

  @override
  String get filterDrafts => 'المسودات';

  @override
  String get filterUnpaid => 'غير مدفوعة';

  @override
  String get filterPaid => 'مدفوعة';

  @override
  String get walkIn => 'عميل نقدي';

  @override
  String get statusDraft => 'مسودة';

  @override
  String get statusPaid => 'مدفوعة';

  @override
  String get statusPartial => 'مدفوعة جزئيًا';

  @override
  String get statusUnpaid => 'غير مدفوعة';

  @override
  String get statusVoided => 'ملغاة';

  @override
  String get statusOverdue => 'متأخرة';

  @override
  String get noInvoices => 'لا توجد فواتير بعد';

  @override
  String get noInvoicesHint => 'أنشئ عملية بيع لتظهر هنا.';

  @override
  String get newSale => 'بيع جديد';

  @override
  String get customer => 'العميل';

  @override
  String get date => 'التاريخ';

  @override
  String get addItem => 'إضافة صنف';

  @override
  String get items => 'الأصناف';

  @override
  String get qty => 'الكمية';

  @override
  String get unitPrice => 'سعر الوحدة';

  @override
  String get discountPct => 'الخصم ٪';

  @override
  String get invoiceDiscount => 'خصم على الفاتورة (مبلغ)';

  @override
  String get gross => 'الإجمالي قبل الخصم';

  @override
  String get discount => 'الخصم';

  @override
  String get net => 'الصافي';

  @override
  String get tax => 'ضريبة القيمة المضافة';

  @override
  String get total => 'الإجمالي';

  @override
  String get estMargin => 'الهامش التقديري';

  @override
  String get saveDraft => 'حفظ كمسودة';

  @override
  String get confirmSale => 'تأكيد البيع';

  @override
  String get confirmSaleHint =>
      'التأكيد يخصم المخزون ويسجل الإيراد. لا يمكن حذف الفاتورة المؤكدة، فقط إلغاؤها أو عمل مرتجع.';

  @override
  String get unitPiece => 'قطعة';

  @override
  String unitCase(int size) {
    return 'كرتونة ($size قطعة)';
  }

  @override
  String get pcs => 'قطعة';

  @override
  String get invoice => 'فاتورة';

  @override
  String get draftInvoice => 'فاتورة مسودة';

  @override
  String get balance => 'المتبقي';

  @override
  String get paid => 'المدفوع';

  @override
  String get returned => 'المرتجع';

  @override
  String get payments => 'المدفوعات';

  @override
  String get recordPayment => 'تسجيل دفعة';

  @override
  String get amount => 'المبلغ';

  @override
  String get account => 'الحساب';

  @override
  String get method => 'طريقة الدفع';

  @override
  String get methodCash => 'نقدي';

  @override
  String get methodBank => 'تحويل بنكي';

  @override
  String get methodWallet => 'محفظة إلكترونية';

  @override
  String get methodCard => 'بطاقة';

  @override
  String get methodOther => 'أخرى';

  @override
  String get returnItems => 'مرتجع أصناف';

  @override
  String get restock => 'إرجاع للمخزون';

  @override
  String get reason => 'السبب';

  @override
  String get voidInvoice => 'إلغاء الفاتورة';

  @override
  String get voidConfirm =>
      'إلغاء هذه الفاتورة؟ سيُعاد المخزون ويُسجَّل الإجراء في سجل التدقيق.';

  @override
  String get discardDraft => 'حذف المسودة';

  @override
  String dueDate(String date) {
    return 'تستحق $date';
  }

  @override
  String get grossProfitLabel => 'مجمل الربح';

  @override
  String get selectProduct => 'اختر الصنف';

  @override
  String inStock(String qty) {
    return '$qty في المخزون';
  }

  @override
  String get customerBalance => 'الرصيد المستحق';

  @override
  String get openInvoices => 'فواتير مفتوحة';

  @override
  String get phone => 'الهاتف';

  @override
  String get addCustomer => 'إضافة عميل';

  @override
  String get termsDays => 'مدة السداد (أيام)';

  @override
  String get noCustomers => 'لا يوجد عملاء بعد';

  @override
  String get products => 'الأصناف';

  @override
  String get purchasing => 'المشتريات';

  @override
  String get searchProducts => 'ابحث عن صنف';

  @override
  String get stockOut => 'نفد';

  @override
  String get stockLow => 'منخفض';

  @override
  String get stockOk => 'متوفر';

  @override
  String get stockOver => 'زائد';

  @override
  String get onHand => 'المتاح';

  @override
  String get avgCost => 'متوسط التكلفة';

  @override
  String get price => 'السعر';

  @override
  String get markup => 'نسبة الإضافة';

  @override
  String get margin => 'الهامش';

  @override
  String get stockValue => 'قيمة المخزون';

  @override
  String get reorderPoint => 'حد إعادة الطلب';

  @override
  String get movements => 'حركات المخزون';

  @override
  String get adjustStock => 'تسوية المخزون';

  @override
  String get adjustQty => 'تغيير الكمية (+/−)';

  @override
  String get adjustHint => 'استخدم رقمًا سالبًا للتالف أو الفاقد.';

  @override
  String get movOpening => 'رصيد افتتاحي';

  @override
  String get movPurchase => 'استلام مشتريات';

  @override
  String get movSale => 'بيع';

  @override
  String get movReturn => 'مرتجع عميل';

  @override
  String get movAdjustment => 'تسوية';

  @override
  String get movVoid => 'عكس إلغاء';

  @override
  String get addProduct => 'إضافة صنف';

  @override
  String get productName => 'اسم الصنف';

  @override
  String get sku => 'الكود';

  @override
  String get category => 'الفئة';

  @override
  String get sellingPrice => 'سعر البيع (للقطعة)';

  @override
  String get unitCost => 'تكلفة الوحدة';

  @override
  String get caseSize => 'عدد القطع في الكرتونة';

  @override
  String get openingStock => 'رصيد افتتاحي (قطع)';

  @override
  String get supplier => 'المورد';

  @override
  String get leadTime => 'مدة التوريد (أيام)';

  @override
  String get moq => 'الحد الأدنى للطلب (قطع)';

  @override
  String get shelfLife => 'مدة الصلاحية (أيام)';

  @override
  String get adviseBuy => 'نصيحة الشراء';

  @override
  String get checkDiscount => 'اختبر خصمًا';

  @override
  String get noProducts => 'لا توجد أصناف بعد';

  @override
  String get purchaseOrders => 'أوامر الشراء';

  @override
  String get poDraft => 'بانتظار الموافقة';

  @override
  String get poApproved => 'معتمد';

  @override
  String get poReceived => 'مستلم';

  @override
  String get poCancelled => 'ملغى';

  @override
  String get approve => 'اعتماد';

  @override
  String get receiveGoods => 'استلام البضاعة';

  @override
  String get paySupplier => 'سداد للمورد';

  @override
  String get fromAdvisor => 'من مستشار الشراء';

  @override
  String get orderValue => 'قيمة الطلب';

  @override
  String get payable => 'المستحق';

  @override
  String get poApproveHint =>
      'الاعتماد لا يرسل شيئًا. أنت من يرسل الطلب إلى المورد.';

  @override
  String get receiveHint => 'الاستلام يضيف للمخزون ويحدّث متوسط التكلفة.';

  @override
  String get noPos => 'لا توجد أوامر شراء بعد';

  @override
  String get suppliers => 'الموردون';

  @override
  String get cancelPo => 'إلغاء الطلب';

  @override
  String get accounts => 'الحسابات';

  @override
  String get profitAndLoss => 'الأرباح والخسائر (إدارية)';

  @override
  String get grossSales => 'إجمالي المبيعات';

  @override
  String get discounts => 'الخصومات';

  @override
  String get returnsLabel => 'المرتجعات';

  @override
  String get netSales => 'صافي المبيعات';

  @override
  String get cogs => 'تكلفة البضاعة المباعة';

  @override
  String get grossProfit => 'مجمل الربح';

  @override
  String get inventoryLosses => 'خسائر المخزون';

  @override
  String get operatingExpenses => 'مصروفات التشغيل';

  @override
  String get operatingProfit => 'ربح التشغيل (تقديري)';

  @override
  String get receivablesAging => 'أعمار مستحقات العملاء';

  @override
  String get agingCurrent => 'غير مستحقة';

  @override
  String get aging1to30 => '١–٣٠ يومًا';

  @override
  String get aging31to60 => '٣١–٦٠ يومًا';

  @override
  String get aging61to90 => '٦١–٩٠ يومًا';

  @override
  String get aging90 => '+٩٠ يومًا';

  @override
  String get expensesLabel => 'المصروفات';

  @override
  String get recordExpense => 'تسجيل مصروف';

  @override
  String get catRent => 'إيجار';

  @override
  String get catSalaries => 'رواتب';

  @override
  String get catFuel => 'وقود ونقل';

  @override
  String get catUtilities => 'مرافق';

  @override
  String get catMarketing => 'تسويق';

  @override
  String get catOther => 'أخرى';

  @override
  String get note => 'ملاحظة';

  @override
  String get collections => 'التحصيلات';

  @override
  String get advisorIntro =>
      'نصائح من بياناتك. كل رقم يحسبه بيزبايلوت ولا يخمّنه الذكاء الاصطناعي، وأنت من يوافق على كل إجراء.';

  @override
  String get purchaseAdvisor => 'مستشار الشراء';

  @override
  String get purchaseAdvisorDesc => 'ماذا تشتري، وكم، ومتى.';

  @override
  String get discountCalculator => 'فحص الخصم والسعر';

  @override
  String get discountCalculatorDesc => 'هل يستحق هذا الخصم؟';

  @override
  String get aiChat => 'اسأل بيزبايلوت (محادثة ذكية)';

  @override
  String get aiChatDesc =>
      'محادثة بالعربية والإنجليزية تشرح أرقامك. متاحة بعد ربط مزوّد الذكاء الاصطناعي.';

  @override
  String get comingSoon => 'قريبًا';

  @override
  String get urgencyCritical => 'اطلب الآن';

  @override
  String get urgencyHigh => 'اطلب هذا الأسبوع';

  @override
  String get urgencyNormal => 'خطط مسبقًا';

  @override
  String get urgencyNone => 'لا حاجة';

  @override
  String get recommendedQty => 'الكمية المقترحة';

  @override
  String rangeQty(String low, String high) {
    return 'النطاق $low–$high';
  }

  @override
  String get daysCover => 'أيام التغطية';

  @override
  String daysValue(String days) {
    return '$days يوم';
  }

  @override
  String get avgDemand => 'متوسط الطلب اليومي';

  @override
  String get confidence => 'درجة الثقة';

  @override
  String get confHigh => 'مرتفعة';

  @override
  String get confMedium => 'متوسطة';

  @override
  String get confLow => 'منخفضة';

  @override
  String get totalToBuy => 'قيمة الشراء المقترحة';

  @override
  String cashAvailable(String amount) {
    return 'النقدية المتاحة: $amount';
  }

  @override
  String get cashWarning =>
      'المشتريات المقترحة تتجاوز النقدية المتاحة. قدّم الأصناف الحرجة.';

  @override
  String get createDraftPos => 'إنشاء أوامر شراء مسودة';

  @override
  String selectedCount(int count) {
    return '$count محدد';
  }

  @override
  String draftsCreated(int count) {
    return 'تم إنشاء $count أوامر شراء مسودة. اعتمدها من المشتريات.';
  }

  @override
  String get nothingToOrder => 'لا يوجد ما يلزم طلبه الآن.';

  @override
  String get howCalculated => 'كيف تم الحساب';

  @override
  String get assumptionsLabel => 'الافتراضات';

  @override
  String get missingInputs => 'مدخلات ناقصة';

  @override
  String dataSource(int days) {
    return 'المصدر: المبيعات المؤكدة وسجل المخزون، آخر $days يومًا.';
  }

  @override
  String get noAutoSend =>
      'بيزبايلوت لا يرسل أي طلب تلقائيًا. أنت من يعتمد ويرسل.';

  @override
  String get inbound => 'وارد (أوامر معتمدة)';

  @override
  String get safetyStock => 'مخزون الأمان';

  @override
  String get orderUpTo => 'المستوى المستهدف';

  @override
  String get confidenceMethod =>
      'الدرجة = ٤٠٪ تغطية التاريخ + ٣٠٪ اكتمال المدخلات + ٣٠٪ (١ − خطأ التوقع).';

  @override
  String get asNoSeasonality => 'لم يتم تطبيق تعديل للمواسم أو العروض.';

  @override
  String asStockoutExcluded(String days) {
    return 'تم استبعاد $days أيام نفاد من متوسط الطلب.';
  }

  @override
  String get asLeadDefault => 'مدة التوريد غير معروفة: تم افتراض ٧ أيام.';

  @override
  String asShortHistory(String days) {
    return 'تاريخ قصير: مخزون الأمان = طلب $days أيام.';
  }

  @override
  String get asShelfLifeCap => 'الكمية محدودة بمدة الصلاحية.';

  @override
  String get asMaxStockCap => 'الكمية محدودة بالحد الأقصى للمخزون.';

  @override
  String get missUnitCost => 'تكلفة الوحدة';

  @override
  String get missLeadTime => 'مدة توريد المورد';

  @override
  String get missMoq => 'الحد الأدنى / حجم الكرتونة';

  @override
  String get missSupplier => 'المورد المفضل';

  @override
  String get noSupplierWarn => 'لم يتم تحديد مورد، لذا لا يمكن إنشاء طلب.';

  @override
  String get listPrice => 'سعر القائمة';

  @override
  String get discountLabel => 'الخصم';

  @override
  String get baselineQty => 'الكمية المعتادة';

  @override
  String get campaignCost => 'تكلفة الحملة الثابتة';

  @override
  String get expectedQty => 'الكمية المتوقعة مع الخصم';

  @override
  String get newPrice => 'السعر الجديد';

  @override
  String get marginBefore => 'الهامش قبل';

  @override
  String get marginAfter => 'الهامش بعد';

  @override
  String get requiredUplift => 'الزيادة المطلوبة في الكمية للحفاظ على الربح';

  @override
  String get breakEvenQty => 'وحدات التعادل';

  @override
  String priceFloor(String pct) {
    return 'أقل سعر (حد هامش $pct)';
  }

  @override
  String get belowCostWarn =>
      'هذا السعر عند التكلفة أو أقل. لا يمكن لأي زيادة في الكمية تعويض الربح.';

  @override
  String get belowFloorWarn => 'أقل من سياسة الحد الأدنى للهامش.';

  @override
  String get incrementalProfit => 'أثر الربح مقارنة بالمعتاد';

  @override
  String explanationUplift(String pct, String mult) {
    return 'لتحقيق نفس مجمل الربح تحتاج لبيع وحدات أكثر بنسبة $pct ($mult× المعتاد).';
  }

  @override
  String get pickProduct => 'اختر صنفًا (اختياري)';

  @override
  String get scenarioNote =>
      'السيناريوهات تقديرية. لا نفترض حساسية للسعر: أدخل الكمية المتوقعة بنفسك.';

  @override
  String get settings => 'الإعدادات';

  @override
  String get language => 'اللغة';

  @override
  String get easternDigits => 'أرقام عربية مشرقية (٠١٢٣)';

  @override
  String get businessProfile => 'ملف النشاط';

  @override
  String get taxMode => 'وضع ضريبة القيمة المضافة';

  @override
  String get taxNone => 'بدون ضريبة';

  @override
  String get taxExclusive => 'الأسعار غير شاملة الضريبة';

  @override
  String get taxInclusive => 'الأسعار شاملة الضريبة';

  @override
  String get taxRate => 'نسبة الضريبة ٪';

  @override
  String get minMargin => 'الحد الأدنى للهامش ٪';

  @override
  String get allowNegativeStock => 'السماح بالبيع بدون مخزون';

  @override
  String get monthlyTarget => 'مستهدف المبيعات الشهري';

  @override
  String get about => 'حول التطبيق وإخلاء المسؤولية';

  @override
  String get disclaimerTax =>
      'الفواتير هنا ليست فواتير أو إيصالات إلكترونية لمصلحة الضرائب المصرية.';

  @override
  String get disclaimerAi => 'النصائح تقديرية بافتراضات معلنة، وليست ضمانًا.';

  @override
  String get signOut => 'الخروج من النشاط';

  @override
  String get reports => 'التقارير';

  @override
  String get noData => 'لا توجد بيانات لهذه الفترة';

  @override
  String get payablesTitle => 'مستحقات الموردين';

  @override
  String get addSupplier => 'إضافة مورد';

  @override
  String get noSuppliers => 'لا يوجد موردون بعد';

  @override
  String get pending => 'معلّق';

  @override
  String get goodMorning => 'صباح الخير';

  @override
  String get goodAfternoon => 'مساء الخير';

  @override
  String get goodEvening => 'مساء الخير';

  @override
  String get insightHeadline => 'توصية اليوم';

  @override
  String insightOrder(int count, String amount) {
    return '$count أصناف تحتاج طلب · $amount مقترح';
  }

  @override
  String get insightAllGood => 'المخزون سليم. لا يلزم طلب شيء اليوم.';

  @override
  String get review => 'راجِع';

  @override
  String get target => 'المستهدف';

  @override
  String get featureSales => 'المبيعات والمخزون والعملاء في مكان واحد';

  @override
  String get featureCash => 'الربح والنقدية والمستحقات لحظة بلحظة';

  @override
  String get featureAi => 'شريك ذكي يقولك تشتري إيه وإمتى';

  @override
  String get quickAccess => 'وصول سريع';

  @override
  String get searchAll => 'ابحث عن صنف، عميل، فاتورة…';

  @override
  String get searchTitle => 'بحث';

  @override
  String get actionsLabel => 'إجراءات';

  @override
  String get noResults => 'لا توجد نتائج. جرّب كلمة أخرى.';

  @override
  String get swipeToPay => 'اسحب لتسجيل دفعة';

  @override
  String get chartLine => 'خط';

  @override
  String get chartBars => 'أعمدة';

  @override
  String get tapToExplore => 'اسحب الكروت · المس الرسم';

  @override
  String get cashCard => 'موقف النقدية';

  @override
  String get profitCard => 'الربحية';

  @override
  String get salesCard => 'أداء المبيعات';

  @override
  String get cloudSync => 'المزامنة السحابية';

  @override
  String get cloudSyncHint =>
      'سجّل دخولك عشان بياناتك تفضل محفوظة على السحابة وتشتغل من أكتر من موبايل مع فريقك.';

  @override
  String get cloudNotConfigured =>
      'المزامنة السحابية مش مفعّلة في النسخة دي لسه.';

  @override
  String get signIn => 'تسجيل الدخول';

  @override
  String get emailLabel => 'البريد الإلكتروني';

  @override
  String get sendCode => 'إرسال الكود';

  @override
  String codeSent(String email) {
    return 'بعتنا إيميل على $email. دوس على اللينك اللي فيه من الموبايل ده عشان تدخل، أو اكتب الكود لو الإيميل فيه كود.';
  }

  @override
  String get codeLabel => 'الكود';

  @override
  String get verifyCode => 'تأكيد';

  @override
  String get changeEmail => 'استخدم بريد تاني';

  @override
  String signedInAs(String email) {
    return 'مسجّل باسم $email';
  }

  @override
  String get signOutCloud => 'تسجيل الخروج';

  @override
  String get signOutCloudHint =>
      'بيمسح البيانات من الموبايل ده بس. هي محفوظة على السحابة؛ سجّل دخول تاني وترجع.';

  @override
  String get yourBusinesses => 'أنشطتك';

  @override
  String get openBusiness => 'فتح';

  @override
  String get createCloudBusiness => 'إنشاء نشاط جديد';

  @override
  String get uploadThisBusiness => 'انقل نشاط الموبايل ده للسحابة';

  @override
  String get uploadHint =>
      'كل اللي على الموبايل بيتنقل للسحابة، وبعدها فريقك يقدر ينضم.';

  @override
  String get noCloudBusinesses =>
      'مفيش أنشطة لسه. أنشئ نشاط جديد أو انقل اللي على الموبايل.';

  @override
  String get syncSynced => 'متزامن';

  @override
  String get syncSyncing => 'جاري المزامنة…';

  @override
  String syncPending(int count) {
    return '$count في انتظار المزامنة';
  }

  @override
  String get syncOffline => 'غير متصل · محفوظ على الموبايل';

  @override
  String get syncNeedsUpdate => 'حدّث التطبيق عشان المزامنة تكمل';

  @override
  String get syncNow => 'زامن الآن';

  @override
  String lastSynced(String time) {
    return 'آخر مزامنة $time';
  }

  @override
  String get waitingToSync => 'في انتظار المزامنة';

  @override
  String notAccepted(int count) {
    return '$count لم تُقبل';
  }

  @override
  String get notAcceptedHint =>
      'العمليات دي اترفضت (موبايل تاني سبقها، أو دورك ما يسمحش). باقي البيانات سليمة.';

  @override
  String get dismiss => 'إخفاء';

  @override
  String get errForbidden => 'دورك ما يسمحش بالإجراء ده.';

  @override
  String get errNetwork => 'مفيش اتصال. حاول تاني.';

  @override
  String get errBadCode => 'الكود غلط أو انتهت صلاحيته.';

  @override
  String get errAlreadyMember => 'موجود في الفريق بالفعل.';

  @override
  String get errTooMany => 'محاولات كتير. استنى دقيقة وحاول تاني.';

  @override
  String get errBadEmail => 'اكتب بريد إلكتروني صحيح.';

  @override
  String get memberActive => 'نشط';

  @override
  String get invitedCloud => 'مدعو · ينضم أول ما يسجّل دخول بنفس البريد';

  @override
  String get deleteAccount => 'حذف حسابي';

  @override
  String get deleteAccountHint =>
      'بيحذف حسابك وكل نشاط إنت مالكه بكل بياناته من السحابة ومن الموبايل. مفيش رجوع.';

  @override
  String get accountDeleted => 'تم حذف الحساب';

  @override
  String roleLabel(String role) {
    return 'دورك: $role';
  }

  @override
  String get cloudBadge => 'سحابة';

  @override
  String get updateRequired => 'مطلوب تحديث';

  @override
  String get updateRequiredBody =>
      'النسخة دي مش مدعومة. حدّث التطبيق عشان تكمل شغل؛ بياناتك محفوظة وهتتزامن بعد التحديث.';

  @override
  String get updateNow => 'حدّث الآن';

  @override
  String get newVersionAvailable => 'فيه نسخة جديدة متاحة';

  @override
  String get updateDownloaded =>
      'التحديث اتنزل · اقفل التطبيق وافتحه تاني عشان يشتغل';

  @override
  String get status => 'الحالة';

  @override
  String get shareWhatsApp => 'واتساب';

  @override
  String get sharePdf => 'مشاركة PDF';

  @override
  String get printInvoice => 'طباعة';

  @override
  String get editDraft => 'تعديل المسودة';

  @override
  String get editCustomer => 'تعديل العميل';

  @override
  String get editSupplier => 'تعديل المورد';

  @override
  String get stockCount => 'جرد المخزون';

  @override
  String get stockCountHint =>
      'اكتب الكمية الفعلية اللي عدّيتها. الفروقات بس هي اللي بتتسجل كتسوية بسبب \"جرد\".';

  @override
  String get counted => 'الفعلي';

  @override
  String get expected => 'المتوقع';

  @override
  String get variance => 'الفرق';

  @override
  String get postCount => 'اعتماد الجرد';

  @override
  String countPosted(int count) {
    return 'تم تسجيل $count فروقات';
  }

  @override
  String get noDifferences => 'لا توجد فروقات.';

  @override
  String get countReason => 'جرد';

  @override
  String get team => 'الفريق والصلاحيات';

  @override
  String get inviteMember => 'دعوة عضو';

  @override
  String get memberName => 'الاسم';

  @override
  String get memberContact => 'البريد أو الهاتف';

  @override
  String get role => 'الدور';

  @override
  String get roleOwner => 'المالك';

  @override
  String get roleAdmin => 'مدير النظام';

  @override
  String get roleManager => 'مدير';

  @override
  String get roleSales => 'مندوب مبيعات';

  @override
  String get roleInventory => 'أمين مخزن';

  @override
  String get roleFinance => 'محاسب';

  @override
  String get roleMerchandiser => 'منسّق عرض';

  @override
  String get roleOwnerDesc => 'كل الصلاحيات بما فيها الفريق';

  @override
  String get roleAdminDesc => 'كل شيء عدا حذف النشاط';

  @override
  String get roleManagerDesc => 'المبيعات والمخزون واعتماد المشتريات والأسعار';

  @override
  String get roleSalesDesc => 'البيع والتحصيل والعملاء';

  @override
  String get roleInventoryDesc => 'الأصناف والجرد والاستلام ومسودات الشراء';

  @override
  String get roleFinanceDesc => 'المدفوعات والمصروفات والحسابات';

  @override
  String get roleMerchandiserDesc => 'زيارات المتاجر والمهام';

  @override
  String get pendingInvite => 'معلّقة · تُرسل عند تفعيل المزامنة';

  @override
  String get you => 'أنت';

  @override
  String get remove => 'إزالة';

  @override
  String get dataPrivacy => 'البيانات والخصوصية';

  @override
  String get backup => 'نسخة احتياطية';

  @override
  String get backupHint => 'كل بياناتك في ملف واحد تحتفظ به أو ترسله لنفسك.';

  @override
  String get restore => 'استرجاع نسخة احتياطية';

  @override
  String get restoreHint =>
      'الصق نص النسخة الاحتياطية. هذا يستبدل البيانات الحالية على الجهاز.';

  @override
  String get restoreDone => 'تم الاسترجاع';

  @override
  String get restoreInvalid => 'هذا النص ليس نسخة احتياطية من بيزبايلوت.';

  @override
  String get exportData => 'تصدير إلى إكسل (CSV)';

  @override
  String get exportHint => 'يفتح في إكسل أو جوجل شيتس.';

  @override
  String get shareFile => 'مشاركة الملف';

  @override
  String get copyText => 'نسخ';

  @override
  String get copied => 'تم النسخ';

  @override
  String get deleteAllData => 'حذف كل بياناتي';

  @override
  String get deleteAllHint =>
      'يحذف النشاط وكل السجلات من هذا الجهاز. لا يمكن التراجع.';

  @override
  String typeToConfirm(String word) {
    return 'اكتب $word للتأكيد';
  }

  @override
  String get deleteWord => 'حذف';

  @override
  String get dataDeleted => 'تم حذف كل البيانات';

  @override
  String get privacyPolicy => 'سياسة الخصوصية';

  @override
  String get termsOfUse => 'شروط الاستخدام';

  @override
  String get reportProblem => 'الإبلاغ عن مشكلة';

  @override
  String get noErrors => 'لا توجد أخطاء مسجلة. كل شيء يعمل بشكل طبيعي.';

  @override
  String get errorLogHint => 'انسخ السجل ده وابعته للدعم مع وصف قصير للمشكلة.';

  @override
  String get clearLog => 'مسح السجل';

  @override
  String lastUpdated(String date) {
    return 'آخر تحديث $date';
  }

  @override
  String version(String v) {
    return 'الإصدار $v';
  }

  @override
  String get storageOn => 'محفوظ على هذا الجهاز';

  @override
  String get storageOff => 'المتصفح يمنع الحفظ: البيانات تبقى حتى تغلق الصفحة.';

  @override
  String get privacyBody =>
      'بيزبايلوت يحفظ سجلات نشاطك (الأصناف والمبيعات والعملاء والموردين والمدفوعات والمصروفات والمخزون) لتشغيل التطبيق لك.\n\nأين بياناتك: بدون تسجيل دخول تبقى كل البيانات على هذا الجهاز فقط. عند تسجيل الدخول للمزامنة السحابية تُحفظ سجلاتك وبريدك الإلكتروني لدى مزوّد الاستضافة (Supabase) لتستخدمها على أكثر من جهاز ومع أعضاء الفريق الذين تدعوهم. البيانات مشفّرة أثناء النقل.\n\nمن يراها: أنت والأشخاص الذين تدعوهم لنشاطك فقط، كلٌ حسب الدور الذي تحدده. لا نبيع بياناتك ولا نعرض إعلانات ولا نتتبع موقعك.\n\nتحكمك: يمكنك تصدير أو نسخ كل بياناتك في أي وقت. يمكنك حذف كل البيانات من هذا الجهاز، وإذا سجّلت دخولك يمكنك حذف حسابك، وهذا يحذف نهائيًا حسابك وكل نشاط تملكه بكل بياناته (المزيد ← البيانات والخصوصية).\n\nالبيانات الشخصية لعملائك التي تُدخلها (الأسماء وأرقام الهواتف) مسؤوليتك كصاحب النشاط؛ احتفظ فقط بما تحتاجه.\n\nللتواصل: البريد الإلكتروني للدعم الموضح في صفحة التطبيق على المتجر.';

  @override
  String get termsBody =>
      'بيزبايلوت أداة إدارية. التقارير وأرقام الربح ونصائح الشراء والخصم تقديرات مبنية على البيانات التي تُدخلها وعلى افتراضات معلنة، وليست استشارة محاسبية أو ضريبية أو قانونية وليست مضمونة.\n\nالفواتير التي تُنشأ في بيزبايلوت ليست فواتير أو إيصالات إلكترونية لمصلحة الضرائب المصرية، وتظل مسؤولًا عن إقراراتك الضريبية.\n\nبيزبايلوت لا يرسل طلبات أو مدفوعات أو رسائل من تلقاء نفسه؛ كل إجراء يتم بموافقتك.\n\nأنت مسؤول عن دقة البيانات التي تُدخلها وعن أخذ نسخ احتياطية طالما البيانات محفوظة على هذا الجهاز فقط.\n\nتُقدَّم الخدمة كما هي خلال فترة التجربة. قد تتغير المزايا والأسعار، وسيتم إبلاغك داخل التطبيق قبل بدء الباقات المدفوعة.';
}
