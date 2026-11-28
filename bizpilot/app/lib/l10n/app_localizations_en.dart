// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'BizPilot';

  @override
  String get tagline => 'Your business. One dashboard.';

  @override
  String get navHome => 'Home';

  @override
  String get navSales => 'Sales';

  @override
  String get navInventory => 'Inventory';

  @override
  String get navFinance => 'Finance';

  @override
  String get navMore => 'More';

  @override
  String get save => 'Save';

  @override
  String get cancel => 'Cancel';

  @override
  String get confirm => 'Confirm';

  @override
  String get close => 'Close';

  @override
  String get add => 'Add';

  @override
  String get edit => 'Edit';

  @override
  String get all => 'All';

  @override
  String get optional => 'Optional';

  @override
  String get seeAll => 'See all';

  @override
  String get demoBanner => 'Demo data · saved on this device';

  @override
  String get localModeNote =>
      'Your data is saved on this device. Sign in (More → Cloud sync) to keep it in the cloud.';

  @override
  String get errNameRequired => 'Name is required.';

  @override
  String get errInvalidAmount => 'Enter a valid amount greater than zero.';

  @override
  String get errInvalidDiscount => 'Discount must be between 0% and 99%.';

  @override
  String errInsufficientStock(String name) {
    return 'Not enough stock for $name.';
  }

  @override
  String get errInvalidState =>
      'This action isn\'t allowed in the document\'s current status.';

  @override
  String get errEmptyInvoice => 'Add at least one item.';

  @override
  String get errNothingToPay => 'There is no open balance to pay.';

  @override
  String get errOverpayment => 'Amount is more than the open balance.';

  @override
  String get errHasPayments =>
      'Invoices with payments or returns can\'t be voided. Use a return instead.';

  @override
  String get errReturnExceeds => 'Return quantity is more than what was sold.';

  @override
  String get errReasonRequired => 'A reason is required.';

  @override
  String get errAccountRequired => 'Choose an account.';

  @override
  String get errSupplierRequired => 'Choose a supplier.';

  @override
  String get errGeneric => 'Something went wrong. Please try again.';

  @override
  String get msgSaved => 'Saved';

  @override
  String msgInvoiceConfirmed(String number) {
    return 'Invoice $number confirmed';
  }

  @override
  String get msgPaymentRecorded => 'Payment recorded';

  @override
  String get welcomeTitle => 'Welcome to BizPilot';

  @override
  String get welcomeBody =>
      'Sales, stock, cash and smart purchasing advice, in Arabic or English.';

  @override
  String get chooseLanguage => 'Language';

  @override
  String get exploreDemo => 'Explore a demo business';

  @override
  String get exploreDemoHint =>
      'A food distributor with 75 days of realistic activity';

  @override
  String get setupMyBusiness => 'Set up my business';

  @override
  String get businessName => 'Business name';

  @override
  String get businessType => 'Business type';

  @override
  String get currency => 'Currency';

  @override
  String get typeDistribution => 'Wholesale / distribution';

  @override
  String get typeRetail => 'Retail shop';

  @override
  String get typeBrand => 'Brand / online seller';

  @override
  String get typeServices => 'Services';

  @override
  String get createBusiness => 'Create business';

  @override
  String get disclaimerManagement =>
      'BizPilot is management reporting, not statutory accounting or tax filing.';

  @override
  String get rangeToday => 'Today';

  @override
  String get rangeLast7 => '7 days';

  @override
  String get rangeThisMonth => 'This month';

  @override
  String get rangeLastMonth => 'Last month';

  @override
  String get kpiNetSales => 'Net sales';

  @override
  String get kpiGrossProfit => 'Gross profit';

  @override
  String kpiMargin(String value) {
    return 'Margin $value';
  }

  @override
  String get kpiOperatingProfit => 'Op. profit (est.)';

  @override
  String get kpiExpenses => 'Expenses';

  @override
  String get kpiCash => 'Cash balance';

  @override
  String get kpiReceivables => 'Receivables';

  @override
  String get kpiPayables => 'Payables';

  @override
  String get kpiInventoryValue => 'Inventory value';

  @override
  String kpiTarget(String pct) {
    return '$pct of target';
  }

  @override
  String overdueAmount(String amount) {
    return '$amount overdue';
  }

  @override
  String invoicesCount(int count) {
    return '$count invoices';
  }

  @override
  String get partialCostData => 'Partial cost data';

  @override
  String get basedOnRecordedExpenses => 'Recorded expenses only';

  @override
  String get allAccounts => 'All accounts';

  @override
  String stockItemsAtRisk(int count) {
    return '$count items at risk';
  }

  @override
  String get salesTrend => 'Sales trend';

  @override
  String get topProducts => 'Top products';

  @override
  String get alerts => 'Alerts';

  @override
  String get noAlerts => 'All clear. Nothing needs attention.';

  @override
  String get quickActions => 'Quick actions';

  @override
  String alertOutOfStock(int count) {
    return '$count products out of stock';
  }

  @override
  String alertLowStock(int count) {
    return '$count products at or below reorder point';
  }

  @override
  String alertOverdue(int count, String amount) {
    return '$count overdue invoices ($amount)';
  }

  @override
  String alertDraftPos(int count) {
    return '$count purchase orders awaiting approval';
  }

  @override
  String alertDraftInvoices(int count) {
    return '$count draft invoices not confirmed';
  }

  @override
  String get actionNewSale => 'New sale';

  @override
  String get actionExpense => 'Expense';

  @override
  String get actionReceivePayment => 'Receive payment';

  @override
  String get actionAddProduct => 'Add product';

  @override
  String get aiPartner => 'Commercial Partner';

  @override
  String get invoices => 'Invoices';

  @override
  String get customers => 'Customers';

  @override
  String get filterDrafts => 'Drafts';

  @override
  String get filterUnpaid => 'Unpaid';

  @override
  String get filterPaid => 'Paid';

  @override
  String get walkIn => 'Walk-in customer';

  @override
  String get statusDraft => 'Draft';

  @override
  String get statusPaid => 'Paid';

  @override
  String get statusPartial => 'Partly paid';

  @override
  String get statusUnpaid => 'Unpaid';

  @override
  String get statusVoided => 'Voided';

  @override
  String get statusOverdue => 'Overdue';

  @override
  String get noInvoices => 'No invoices here yet';

  @override
  String get noInvoicesHint => 'Create a sale to see it here.';

  @override
  String get newSale => 'New sale';

  @override
  String get customer => 'Customer';

  @override
  String get date => 'Date';

  @override
  String get addItem => 'Add item';

  @override
  String get items => 'Items';

  @override
  String get qty => 'Quantity';

  @override
  String get unitPrice => 'Unit price';

  @override
  String get discountPct => 'Discount %';

  @override
  String get invoiceDiscount => 'Invoice discount (amount)';

  @override
  String get gross => 'Gross';

  @override
  String get discount => 'Discount';

  @override
  String get net => 'Net';

  @override
  String get tax => 'VAT';

  @override
  String get total => 'Total';

  @override
  String get estMargin => 'Est. margin';

  @override
  String get saveDraft => 'Save draft';

  @override
  String get confirmSale => 'Confirm sale';

  @override
  String get confirmSaleHint =>
      'Confirming reduces stock and records revenue. Confirmed invoices can\'t be deleted, only voided or returned.';

  @override
  String get unitPiece => 'Piece';

  @override
  String unitCase(int size) {
    return 'Case ($size pcs)';
  }

  @override
  String get pcs => 'pcs';

  @override
  String get invoice => 'Invoice';

  @override
  String get draftInvoice => 'Draft invoice';

  @override
  String get balance => 'Balance';

  @override
  String get paid => 'Paid';

  @override
  String get returned => 'Returned';

  @override
  String get payments => 'Payments';

  @override
  String get recordPayment => 'Record payment';

  @override
  String get amount => 'Amount';

  @override
  String get account => 'Account';

  @override
  String get method => 'Method';

  @override
  String get methodCash => 'Cash';

  @override
  String get methodBank => 'Bank transfer';

  @override
  String get methodWallet => 'Mobile wallet';

  @override
  String get methodCard => 'Card';

  @override
  String get methodOther => 'Other';

  @override
  String get returnItems => 'Return items';

  @override
  String get restock => 'Put back in stock';

  @override
  String get reason => 'Reason';

  @override
  String get voidInvoice => 'Void invoice';

  @override
  String get voidConfirm =>
      'Void this invoice? Stock is returned and the action is kept in the audit trail.';

  @override
  String get discardDraft => 'Discard draft';

  @override
  String dueDate(String date) {
    return 'Due $date';
  }

  @override
  String get grossProfitLabel => 'Gross profit';

  @override
  String get selectProduct => 'Select product';

  @override
  String inStock(String qty) {
    return '$qty in stock';
  }

  @override
  String get customerBalance => 'Balance due';

  @override
  String get openInvoices => 'Open invoices';

  @override
  String get phone => 'Phone';

  @override
  String get addCustomer => 'Add customer';

  @override
  String get termsDays => 'Payment terms (days)';

  @override
  String get noCustomers => 'No customers yet';

  @override
  String get products => 'Products';

  @override
  String get purchasing => 'Purchasing';

  @override
  String get searchProducts => 'Search products';

  @override
  String get stockOut => 'Out of stock';

  @override
  String get stockLow => 'Low stock';

  @override
  String get stockOk => 'In stock';

  @override
  String get stockOver => 'Overstock';

  @override
  String get onHand => 'On hand';

  @override
  String get avgCost => 'Avg. cost';

  @override
  String get price => 'Price';

  @override
  String get markup => 'Markup';

  @override
  String get margin => 'Margin';

  @override
  String get stockValue => 'Stock value';

  @override
  String get reorderPoint => 'Reorder point';

  @override
  String get movements => 'Stock movements';

  @override
  String get adjustStock => 'Adjust stock';

  @override
  String get adjustQty => 'Quantity change (+/−)';

  @override
  String get adjustHint => 'Use a negative number for damage or loss.';

  @override
  String get movOpening => 'Opening balance';

  @override
  String get movPurchase => 'Purchase receipt';

  @override
  String get movSale => 'Sale';

  @override
  String get movReturn => 'Customer return';

  @override
  String get movAdjustment => 'Adjustment';

  @override
  String get movVoid => 'Void reversal';

  @override
  String get addProduct => 'Add product';

  @override
  String get productName => 'Product name';

  @override
  String get sku => 'SKU';

  @override
  String get category => 'Category';

  @override
  String get sellingPrice => 'Selling price (per piece)';

  @override
  String get unitCost => 'Unit cost';

  @override
  String get caseSize => 'Pieces per case';

  @override
  String get openingStock => 'Opening stock (pieces)';

  @override
  String get supplier => 'Supplier';

  @override
  String get leadTime => 'Lead time (days)';

  @override
  String get moq => 'Minimum order (pieces)';

  @override
  String get shelfLife => 'Shelf life (days)';

  @override
  String get adviseBuy => 'Purchase advice';

  @override
  String get checkDiscount => 'Check a discount';

  @override
  String get noProducts => 'No products yet';

  @override
  String get purchaseOrders => 'Purchase orders';

  @override
  String get poDraft => 'Awaiting approval';

  @override
  String get poApproved => 'Approved';

  @override
  String get poReceived => 'Received';

  @override
  String get poCancelled => 'Cancelled';

  @override
  String get approve => 'Approve';

  @override
  String get receiveGoods => 'Receive goods';

  @override
  String get paySupplier => 'Pay supplier';

  @override
  String get fromAdvisor => 'From Purchase Advisor';

  @override
  String get orderValue => 'Order value';

  @override
  String get payable => 'Payable';

  @override
  String get poApproveHint =>
      'Approving doesn\'t send anything. You share the order with your supplier yourself.';

  @override
  String get receiveHint =>
      'Receiving adds stock and updates the average cost.';

  @override
  String get noPos => 'No purchase orders yet';

  @override
  String get suppliers => 'Suppliers';

  @override
  String get cancelPo => 'Cancel order';

  @override
  String get accounts => 'Accounts';

  @override
  String get profitAndLoss => 'Profit & loss (management)';

  @override
  String get grossSales => 'Gross sales';

  @override
  String get discounts => 'Discounts';

  @override
  String get returnsLabel => 'Returns';

  @override
  String get netSales => 'Net sales';

  @override
  String get cogs => 'Cost of goods sold';

  @override
  String get grossProfit => 'Gross profit';

  @override
  String get inventoryLosses => 'Inventory losses';

  @override
  String get operatingExpenses => 'Operating expenses';

  @override
  String get operatingProfit => 'Operating profit (estimate)';

  @override
  String get receivablesAging => 'Receivables aging';

  @override
  String get agingCurrent => 'Not due';

  @override
  String get aging1to30 => '1–30 days';

  @override
  String get aging31to60 => '31–60 days';

  @override
  String get aging61to90 => '61–90 days';

  @override
  String get aging90 => '90+ days';

  @override
  String get expensesLabel => 'Expenses';

  @override
  String get recordExpense => 'Record expense';

  @override
  String get catRent => 'Rent';

  @override
  String get catSalaries => 'Salaries';

  @override
  String get catFuel => 'Fuel & transport';

  @override
  String get catUtilities => 'Utilities';

  @override
  String get catMarketing => 'Marketing';

  @override
  String get catOther => 'Other';

  @override
  String get note => 'Note';

  @override
  String get collections => 'Collections';

  @override
  String get advisorIntro =>
      'Advice from your own data. Every number is calculated by BizPilot, not guessed by AI, and you approve every action.';

  @override
  String get purchaseAdvisor => 'Purchase Advisor';

  @override
  String get purchaseAdvisorDesc => 'What to buy, how much and when.';

  @override
  String get discountCalculator => 'Discount & price check';

  @override
  String get discountCalculatorDesc => 'Is this discount worth it?';

  @override
  String get aiChat => 'Ask BizPilot (AI chat)';

  @override
  String get aiChatDesc =>
      'Arabic & English chat that explains your numbers. Available once an AI provider is connected.';

  @override
  String get comingSoon => 'Coming soon';

  @override
  String get urgencyCritical => 'Order now';

  @override
  String get urgencyHigh => 'Order this week';

  @override
  String get urgencyNormal => 'Plan ahead';

  @override
  String get urgencyNone => 'No need';

  @override
  String get recommendedQty => 'Recommended';

  @override
  String rangeQty(String low, String high) {
    return 'Range $low–$high';
  }

  @override
  String get daysCover => 'Days of cover';

  @override
  String daysValue(String days) {
    return '$days days';
  }

  @override
  String get avgDemand => 'Avg. daily demand';

  @override
  String get confidence => 'Confidence';

  @override
  String get confHigh => 'High';

  @override
  String get confMedium => 'Medium';

  @override
  String get confLow => 'Low';

  @override
  String get totalToBuy => 'Suggested purchase value';

  @override
  String cashAvailable(String amount) {
    return 'Cash available: $amount';
  }

  @override
  String get cashWarning =>
      'Suggested purchases exceed available cash. Prioritise critical items.';

  @override
  String get createDraftPos => 'Create draft orders';

  @override
  String selectedCount(int count) {
    return '$count selected';
  }

  @override
  String draftsCreated(int count) {
    return '$count draft purchase orders created. Approve them in Purchasing.';
  }

  @override
  String get nothingToOrder => 'Nothing to order right now.';

  @override
  String get howCalculated => 'How this is calculated';

  @override
  String get assumptionsLabel => 'Assumptions';

  @override
  String get missingInputs => 'Missing inputs';

  @override
  String dataSource(int days) {
    return 'Source: confirmed sales and stock ledger, last $days days.';
  }

  @override
  String get noAutoSend =>
      'BizPilot never sends orders automatically. You approve and send.';

  @override
  String get inbound => 'Incoming (approved orders)';

  @override
  String get safetyStock => 'Safety stock';

  @override
  String get orderUpTo => 'Order-up-to level';

  @override
  String get confidenceMethod =>
      'Score = 40% history coverage + 30% input completeness + 30% (1 − forecast error).';

  @override
  String get asNoSeasonality =>
      'No seasonality or promotion adjustment applied.';

  @override
  String asStockoutExcluded(String days) {
    return '$days out-of-stock days excluded from the demand average.';
  }

  @override
  String get asLeadDefault => 'Lead time unknown: 7 days assumed.';

  @override
  String asShortHistory(String days) {
    return 'Short history: safety stock set to $days days of demand.';
  }

  @override
  String get asShelfLifeCap => 'Quantity capped by shelf life.';

  @override
  String get asMaxStockCap => 'Quantity capped by maximum stock.';

  @override
  String get missUnitCost => 'Unit cost';

  @override
  String get missLeadTime => 'Supplier lead time';

  @override
  String get missMoq => 'MOQ / case size';

  @override
  String get missSupplier => 'Preferred supplier';

  @override
  String get noSupplierWarn => 'No supplier set, so no order can be drafted.';

  @override
  String get listPrice => 'List price';

  @override
  String get discountLabel => 'Discount';

  @override
  String get baselineQty => 'Normal units sold';

  @override
  String get campaignCost => 'Fixed campaign cost';

  @override
  String get expectedQty => 'Units expected with discount';

  @override
  String get newPrice => 'New price';

  @override
  String get marginBefore => 'Margin before';

  @override
  String get marginAfter => 'Margin after';

  @override
  String get requiredUplift => 'Extra volume needed to keep profit';

  @override
  String get breakEvenQty => 'Break-even units';

  @override
  String priceFloor(String pct) {
    return 'Price floor (min. margin $pct)';
  }

  @override
  String get belowCostWarn =>
      'This price is at or below cost. No extra volume can recover the profit.';

  @override
  String get belowFloorWarn => 'Below your minimum margin policy.';

  @override
  String get incrementalProfit => 'Profit impact vs. normal';

  @override
  String explanationUplift(String pct, String mult) {
    return 'To earn the same gross profit you need to sell $pct more units ($mult× normal).';
  }

  @override
  String get pickProduct => 'Pick a product (optional)';

  @override
  String get scenarioNote =>
      'Scenarios are estimates. No price sensitivity is assumed: enter your own expected volume.';

  @override
  String get settings => 'Settings';

  @override
  String get language => 'Language';

  @override
  String get easternDigits => 'Eastern Arabic digits (٠١٢٣)';

  @override
  String get businessProfile => 'Business profile';

  @override
  String get taxMode => 'VAT mode';

  @override
  String get taxNone => 'No VAT';

  @override
  String get taxExclusive => 'Prices exclude VAT';

  @override
  String get taxInclusive => 'Prices include VAT';

  @override
  String get taxRate => 'VAT rate %';

  @override
  String get minMargin => 'Minimum margin %';

  @override
  String get allowNegativeStock => 'Allow selling without stock';

  @override
  String get monthlyTarget => 'Monthly sales target';

  @override
  String get about => 'About & disclaimers';

  @override
  String get disclaimerTax =>
      'Invoices here are not Egyptian Tax Authority e-invoices or e-receipts.';

  @override
  String get disclaimerAi =>
      'Advice is an estimate with stated assumptions, never a guarantee.';

  @override
  String get signOut => 'Leave this business';

  @override
  String get reports => 'Reports';

  @override
  String get noData => 'No data for this period';

  @override
  String get payablesTitle => 'Supplier payables';

  @override
  String get addSupplier => 'Add supplier';

  @override
  String get noSuppliers => 'No suppliers yet';

  @override
  String get pending => 'Pending';

  @override
  String get goodMorning => 'Good morning';

  @override
  String get goodAfternoon => 'Good afternoon';

  @override
  String get goodEvening => 'Good evening';

  @override
  String get insightHeadline => 'Today\'s recommendation';

  @override
  String insightOrder(int count, String amount) {
    return '$count items need ordering · $amount suggested';
  }

  @override
  String get insightAllGood => 'Stock is healthy. Nothing to order today.';

  @override
  String get review => 'Review';

  @override
  String get target => 'Target';

  @override
  String get featureSales => 'Sales, stock and customers in one place';

  @override
  String get featureCash => 'Live profit, cash and who owes you';

  @override
  String get featureAi => 'A smart partner that tells you what to buy';

  @override
  String get quickAccess => 'Quick access';

  @override
  String get searchAll => 'Search products, customers, invoices…';

  @override
  String get searchTitle => 'Search';

  @override
  String get actionsLabel => 'Actions';

  @override
  String get noResults => 'No matches. Try another word.';

  @override
  String get swipeToPay => 'Swipe to record a payment';

  @override
  String get chartLine => 'Line';

  @override
  String get chartBars => 'Bars';

  @override
  String get tapToExplore => 'Swipe the cards · touch the chart';

  @override
  String get cashCard => 'Cash position';

  @override
  String get profitCard => 'Profitability';

  @override
  String get salesCard => 'Sales performance';

  @override
  String get cloudSync => 'Cloud sync';

  @override
  String get cloudSyncHint =>
      'Sign in to keep your data safe in the cloud and work on several phones with your team.';

  @override
  String get cloudNotConfigured =>
      'Cloud sync isn\'t switched on in this version yet.';

  @override
  String get signIn => 'Sign in';

  @override
  String get emailLabel => 'Email';

  @override
  String get sendCode => 'Send code';

  @override
  String codeSent(String email) {
    return 'We emailed $email. Tap the link in that email on this phone to sign in, or type the code if the email shows one.';
  }

  @override
  String get codeLabel => 'Code';

  @override
  String get verifyCode => 'Verify';

  @override
  String get changeEmail => 'Use another email';

  @override
  String signedInAs(String email) {
    return 'Signed in as $email';
  }

  @override
  String get signOutCloud => 'Sign out';

  @override
  String get signOutCloudHint =>
      'Removes the data from this phone only. It stays safe in the cloud; sign in again to get it back.';

  @override
  String get yourBusinesses => 'Your businesses';

  @override
  String get openBusiness => 'Open';

  @override
  String get createCloudBusiness => 'Create a new business';

  @override
  String get uploadThisBusiness => 'Move this phone\'s business to the cloud';

  @override
  String get uploadHint =>
      'Everything on this phone goes to the cloud. Your team can then join it.';

  @override
  String get noCloudBusinesses =>
      'No businesses yet. Create one, or move the one on this phone.';

  @override
  String get syncSynced => 'Synced';

  @override
  String get syncSyncing => 'Syncing…';

  @override
  String syncPending(int count) {
    return '$count waiting to sync';
  }

  @override
  String get syncOffline => 'Offline · saved on this phone';

  @override
  String get syncNeedsUpdate => 'Update the app to keep syncing';

  @override
  String get syncNow => 'Sync now';

  @override
  String lastSynced(String time) {
    return 'Last synced $time';
  }

  @override
  String get waitingToSync => 'Waiting to sync';

  @override
  String notAccepted(int count) {
    return '$count not accepted';
  }

  @override
  String get notAcceptedHint =>
      'These actions were refused (another phone got there first, or your role doesn\'t allow them). Nothing else was affected.';

  @override
  String get dismiss => 'Dismiss';

  @override
  String get errForbidden => 'Your role doesn\'t allow this.';

  @override
  String get errNetwork => 'No connection. Try again.';

  @override
  String get errBadCode => 'Wrong or expired code.';

  @override
  String get errAlreadyMember => 'Already in the team.';

  @override
  String get errTooMany => 'Too many attempts. Wait a minute and try again.';

  @override
  String get errBadEmail => 'Enter a valid email address.';

  @override
  String get memberActive => 'Active';

  @override
  String get invitedCloud =>
      'Invited · joins when they sign in with this email';

  @override
  String get deleteAccount => 'Delete my account';

  @override
  String get deleteAccountHint =>
      'Deletes your sign-in, every business you own and all of its data, from the cloud and this phone. This can\'t be undone.';

  @override
  String get accountDeleted => 'Account deleted';

  @override
  String roleLabel(String role) {
    return 'Your role: $role';
  }

  @override
  String get cloudBadge => 'Cloud';

  @override
  String get updateRequired => 'Update required';

  @override
  String get updateRequiredBody =>
      'This version is no longer supported. Update to keep working; your data is safe and will sync after the update.';

  @override
  String get updateNow => 'Update now';

  @override
  String get newVersionAvailable => 'A new version is available';

  @override
  String get updateDownloaded =>
      'Update downloaded · reopen the app to apply it';

  @override
  String get status => 'Status';

  @override
  String get shareWhatsApp => 'WhatsApp';

  @override
  String get sharePdf => 'Share PDF';

  @override
  String get printInvoice => 'Print';

  @override
  String get editDraft => 'Edit draft';

  @override
  String get editCustomer => 'Edit customer';

  @override
  String get editSupplier => 'Edit supplier';

  @override
  String get stockCount => 'Stock count';

  @override
  String get stockCountHint =>
      'Enter what you actually counted. Only differences are posted, as adjustments with the reason \"Stock count\".';

  @override
  String get counted => 'Counted';

  @override
  String get expected => 'Expected';

  @override
  String get variance => 'Difference';

  @override
  String get postCount => 'Post count';

  @override
  String countPosted(int count) {
    return '$count differences posted';
  }

  @override
  String get noDifferences => 'No differences to post.';

  @override
  String get countReason => 'Stock count';

  @override
  String get team => 'Team & roles';

  @override
  String get inviteMember => 'Invite member';

  @override
  String get memberName => 'Name';

  @override
  String get memberContact => 'Email or phone';

  @override
  String get role => 'Role';

  @override
  String get roleOwner => 'Owner';

  @override
  String get roleAdmin => 'Admin';

  @override
  String get roleManager => 'Manager';

  @override
  String get roleSales => 'Salesperson';

  @override
  String get roleInventory => 'Inventory staff';

  @override
  String get roleFinance => 'Finance / accountant';

  @override
  String get roleMerchandiser => 'Merchandiser';

  @override
  String get roleOwnerDesc => 'Everything, including billing and the team';

  @override
  String get roleAdminDesc => 'Everything except deleting the business';

  @override
  String get roleManagerDesc => 'Sales, stock, purchasing approvals, prices';

  @override
  String get roleSalesDesc => 'Create sales, collect payments, customers';

  @override
  String get roleInventoryDesc =>
      'Products, stock counts, receiving, purchase drafts';

  @override
  String get roleFinanceDesc => 'Payments, expenses, accounts';

  @override
  String get roleMerchandiserDesc => 'Store visits and tasks';

  @override
  String get pendingInvite => 'Pending · sent once cloud sync is on';

  @override
  String get you => 'You';

  @override
  String get remove => 'Remove';

  @override
  String get dataPrivacy => 'Data & privacy';

  @override
  String get backup => 'Back up data';

  @override
  String get backupHint =>
      'Everything in one file you can keep or send to yourself.';

  @override
  String get restore => 'Restore from backup';

  @override
  String get restoreHint =>
      'Paste the backup text. This replaces the data on this device.';

  @override
  String get restoreDone => 'Data restored';

  @override
  String get restoreInvalid => 'This doesn\'t look like a BizPilot backup.';

  @override
  String get exportData => 'Export to Excel (CSV)';

  @override
  String get exportHint => 'Opens in Excel or Google Sheets.';

  @override
  String get shareFile => 'Share file';

  @override
  String get copyText => 'Copy';

  @override
  String get copied => 'Copied';

  @override
  String get deleteAllData => 'Delete all my data';

  @override
  String get deleteAllHint =>
      'Removes the business and every record from this device. This can\'t be undone.';

  @override
  String typeToConfirm(String word) {
    return 'Type $word to confirm';
  }

  @override
  String get deleteWord => 'DELETE';

  @override
  String get dataDeleted => 'All data deleted';

  @override
  String get privacyPolicy => 'Privacy policy';

  @override
  String get termsOfUse => 'Terms of use';

  @override
  String get reportProblem => 'Report a problem';

  @override
  String get noErrors => 'No errors recorded. Everything is running normally.';

  @override
  String get errorLogHint =>
      'Copy this log and send it to support with a short description.';

  @override
  String get clearLog => 'Clear log';

  @override
  String lastUpdated(String date) {
    return 'Last updated $date';
  }

  @override
  String version(String v) {
    return 'Version $v';
  }

  @override
  String get storageOn => 'Saved on this device';

  @override
  String get storageOff =>
      'This browser blocks storage: data lasts until you close the page.';

  @override
  String get privacyBody =>
      'BizPilot keeps your business records (products, sales, customers, suppliers, payments, expenses and stock) to run the app for you.\n\nWhere your data is: without signing in, everything stays only on this device. If you sign in to cloud sync, your records and your email address are stored with our hosting provider (Supabase) so you can use them on several devices and with the team members you invite. Data is encrypted in transit.\n\nWho can see it: only you and the people you invite to your business, each limited by the role you give them. We do not sell your data, show ads, or track your location.\n\nYour control: you can export or back up everything at any time. You can delete all data on this device, and if you signed in you can delete your account, which permanently removes your sign-in and every business you own with all of its data (More → Data & privacy).\n\nCustomers\' personal data you enter (names, phone numbers) is your responsibility as the business owner; keep only what you need.\n\nContact: the support email shown in the store listing.';

  @override
  String get termsBody =>
      'BizPilot is a management tool. Reports, profit figures and purchasing or discount advice are estimates based on the data you enter and stated assumptions; they are not accounting, tax or legal advice and are not guaranteed.\n\nInvoices created in BizPilot are not Egyptian Tax Authority e-invoices or e-receipts. You remain responsible for your tax filings.\n\nBizPilot never sends orders, payments or messages on its own; every action is yours to approve.\n\nYou are responsible for the accuracy of the data you enter and for keeping backups while data is stored only on this device.\n\nThe service is provided as is during the pilot. Features and prices may change; you will be told in the app before paid plans start.';
}
