import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
  ];

  /// No description provided for @appName.
  ///
  /// In en, this message translates to:
  /// **'BizPilot'**
  String get appName;

  /// No description provided for @tagline.
  ///
  /// In en, this message translates to:
  /// **'Your business. One dashboard.'**
  String get tagline;

  /// No description provided for @navHome.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// No description provided for @navSales.
  ///
  /// In en, this message translates to:
  /// **'Sales'**
  String get navSales;

  /// No description provided for @navInventory.
  ///
  /// In en, this message translates to:
  /// **'Inventory'**
  String get navInventory;

  /// No description provided for @navFinance.
  ///
  /// In en, this message translates to:
  /// **'Finance'**
  String get navFinance;

  /// No description provided for @navMore.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navMore;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm'**
  String get confirm;

  /// No description provided for @close.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// No description provided for @add.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get add;

  /// No description provided for @edit.
  ///
  /// In en, this message translates to:
  /// **'Edit'**
  String get edit;

  /// No description provided for @all.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get all;

  /// No description provided for @optional.
  ///
  /// In en, this message translates to:
  /// **'Optional'**
  String get optional;

  /// No description provided for @seeAll.
  ///
  /// In en, this message translates to:
  /// **'See all'**
  String get seeAll;

  /// No description provided for @demoBanner.
  ///
  /// In en, this message translates to:
  /// **'Demo data · saved on this device'**
  String get demoBanner;

  /// No description provided for @localModeNote.
  ///
  /// In en, this message translates to:
  /// **'Your data is saved on this device. Sign in (More → Cloud sync) to keep it in the cloud.'**
  String get localModeNote;

  /// No description provided for @errNameRequired.
  ///
  /// In en, this message translates to:
  /// **'Name is required.'**
  String get errNameRequired;

  /// No description provided for @errInvalidAmount.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid amount greater than zero.'**
  String get errInvalidAmount;

  /// No description provided for @errInvalidDiscount.
  ///
  /// In en, this message translates to:
  /// **'Discount must be between 0% and 99%.'**
  String get errInvalidDiscount;

  /// No description provided for @errInsufficientStock.
  ///
  /// In en, this message translates to:
  /// **'Not enough stock for {name}.'**
  String errInsufficientStock(String name);

  /// No description provided for @errInvalidState.
  ///
  /// In en, this message translates to:
  /// **'This action isn\'t allowed in the document\'s current status.'**
  String get errInvalidState;

  /// No description provided for @errEmptyInvoice.
  ///
  /// In en, this message translates to:
  /// **'Add at least one item.'**
  String get errEmptyInvoice;

  /// No description provided for @errNothingToPay.
  ///
  /// In en, this message translates to:
  /// **'There is no open balance to pay.'**
  String get errNothingToPay;

  /// No description provided for @errOverpayment.
  ///
  /// In en, this message translates to:
  /// **'Amount is more than the open balance.'**
  String get errOverpayment;

  /// No description provided for @errHasPayments.
  ///
  /// In en, this message translates to:
  /// **'Invoices with payments or returns can\'t be voided. Use a return instead.'**
  String get errHasPayments;

  /// No description provided for @errReturnExceeds.
  ///
  /// In en, this message translates to:
  /// **'Return quantity is more than what was sold.'**
  String get errReturnExceeds;

  /// No description provided for @errReasonRequired.
  ///
  /// In en, this message translates to:
  /// **'A reason is required.'**
  String get errReasonRequired;

  /// No description provided for @errAccountRequired.
  ///
  /// In en, this message translates to:
  /// **'Choose an account.'**
  String get errAccountRequired;

  /// No description provided for @errSupplierRequired.
  ///
  /// In en, this message translates to:
  /// **'Choose a supplier.'**
  String get errSupplierRequired;

  /// No description provided for @errGeneric.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Please try again.'**
  String get errGeneric;

  /// No description provided for @msgSaved.
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get msgSaved;

  /// No description provided for @msgInvoiceConfirmed.
  ///
  /// In en, this message translates to:
  /// **'Invoice {number} confirmed'**
  String msgInvoiceConfirmed(String number);

  /// No description provided for @msgPaymentRecorded.
  ///
  /// In en, this message translates to:
  /// **'Payment recorded'**
  String get msgPaymentRecorded;

  /// No description provided for @welcomeTitle.
  ///
  /// In en, this message translates to:
  /// **'Welcome to BizPilot'**
  String get welcomeTitle;

  /// No description provided for @welcomeBody.
  ///
  /// In en, this message translates to:
  /// **'Sales, stock, cash and smart purchasing advice, in Arabic or English.'**
  String get welcomeBody;

  /// No description provided for @chooseLanguage.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get chooseLanguage;

  /// No description provided for @exploreDemo.
  ///
  /// In en, this message translates to:
  /// **'Explore a demo business'**
  String get exploreDemo;

  /// No description provided for @exploreDemoHint.
  ///
  /// In en, this message translates to:
  /// **'A food distributor with 75 days of realistic activity'**
  String get exploreDemoHint;

  /// No description provided for @setupMyBusiness.
  ///
  /// In en, this message translates to:
  /// **'Set up my business'**
  String get setupMyBusiness;

  /// No description provided for @businessName.
  ///
  /// In en, this message translates to:
  /// **'Business name'**
  String get businessName;

  /// No description provided for @businessType.
  ///
  /// In en, this message translates to:
  /// **'Business type'**
  String get businessType;

  /// No description provided for @currency.
  ///
  /// In en, this message translates to:
  /// **'Currency'**
  String get currency;

  /// No description provided for @typeDistribution.
  ///
  /// In en, this message translates to:
  /// **'Wholesale / distribution'**
  String get typeDistribution;

  /// No description provided for @typeRetail.
  ///
  /// In en, this message translates to:
  /// **'Retail shop'**
  String get typeRetail;

  /// No description provided for @typeBrand.
  ///
  /// In en, this message translates to:
  /// **'Brand / online seller'**
  String get typeBrand;

  /// No description provided for @typeServices.
  ///
  /// In en, this message translates to:
  /// **'Services'**
  String get typeServices;

  /// No description provided for @createBusiness.
  ///
  /// In en, this message translates to:
  /// **'Create business'**
  String get createBusiness;

  /// No description provided for @disclaimerManagement.
  ///
  /// In en, this message translates to:
  /// **'BizPilot is management reporting, not statutory accounting or tax filing.'**
  String get disclaimerManagement;

  /// No description provided for @rangeToday.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get rangeToday;

  /// No description provided for @rangeLast7.
  ///
  /// In en, this message translates to:
  /// **'7 days'**
  String get rangeLast7;

  /// No description provided for @rangeThisMonth.
  ///
  /// In en, this message translates to:
  /// **'This month'**
  String get rangeThisMonth;

  /// No description provided for @rangeLastMonth.
  ///
  /// In en, this message translates to:
  /// **'Last month'**
  String get rangeLastMonth;

  /// No description provided for @kpiNetSales.
  ///
  /// In en, this message translates to:
  /// **'Net sales'**
  String get kpiNetSales;

  /// No description provided for @kpiGrossProfit.
  ///
  /// In en, this message translates to:
  /// **'Gross profit'**
  String get kpiGrossProfit;

  /// No description provided for @kpiMargin.
  ///
  /// In en, this message translates to:
  /// **'Margin {value}'**
  String kpiMargin(String value);

  /// No description provided for @kpiOperatingProfit.
  ///
  /// In en, this message translates to:
  /// **'Op. profit (est.)'**
  String get kpiOperatingProfit;

  /// No description provided for @kpiExpenses.
  ///
  /// In en, this message translates to:
  /// **'Expenses'**
  String get kpiExpenses;

  /// No description provided for @kpiCash.
  ///
  /// In en, this message translates to:
  /// **'Cash balance'**
  String get kpiCash;

  /// No description provided for @kpiReceivables.
  ///
  /// In en, this message translates to:
  /// **'Receivables'**
  String get kpiReceivables;

  /// No description provided for @kpiPayables.
  ///
  /// In en, this message translates to:
  /// **'Payables'**
  String get kpiPayables;

  /// No description provided for @kpiInventoryValue.
  ///
  /// In en, this message translates to:
  /// **'Inventory value'**
  String get kpiInventoryValue;

  /// No description provided for @kpiTarget.
  ///
  /// In en, this message translates to:
  /// **'{pct} of target'**
  String kpiTarget(String pct);

  /// No description provided for @overdueAmount.
  ///
  /// In en, this message translates to:
  /// **'{amount} overdue'**
  String overdueAmount(String amount);

  /// No description provided for @invoicesCount.
  ///
  /// In en, this message translates to:
  /// **'{count} invoices'**
  String invoicesCount(int count);

  /// No description provided for @partialCostData.
  ///
  /// In en, this message translates to:
  /// **'Partial cost data'**
  String get partialCostData;

  /// No description provided for @basedOnRecordedExpenses.
  ///
  /// In en, this message translates to:
  /// **'Recorded expenses only'**
  String get basedOnRecordedExpenses;

  /// No description provided for @allAccounts.
  ///
  /// In en, this message translates to:
  /// **'All accounts'**
  String get allAccounts;

  /// No description provided for @stockItemsAtRisk.
  ///
  /// In en, this message translates to:
  /// **'{count} items at risk'**
  String stockItemsAtRisk(int count);

  /// No description provided for @salesTrend.
  ///
  /// In en, this message translates to:
  /// **'Sales trend'**
  String get salesTrend;

  /// No description provided for @topProducts.
  ///
  /// In en, this message translates to:
  /// **'Top products'**
  String get topProducts;

  /// No description provided for @alerts.
  ///
  /// In en, this message translates to:
  /// **'Alerts'**
  String get alerts;

  /// No description provided for @noAlerts.
  ///
  /// In en, this message translates to:
  /// **'All clear. Nothing needs attention.'**
  String get noAlerts;

  /// No description provided for @quickActions.
  ///
  /// In en, this message translates to:
  /// **'Quick actions'**
  String get quickActions;

  /// No description provided for @alertOutOfStock.
  ///
  /// In en, this message translates to:
  /// **'{count} products out of stock'**
  String alertOutOfStock(int count);

  /// No description provided for @alertLowStock.
  ///
  /// In en, this message translates to:
  /// **'{count} products at or below reorder point'**
  String alertLowStock(int count);

  /// No description provided for @alertOverdue.
  ///
  /// In en, this message translates to:
  /// **'{count} overdue invoices ({amount})'**
  String alertOverdue(int count, String amount);

  /// No description provided for @alertDraftPos.
  ///
  /// In en, this message translates to:
  /// **'{count} purchase orders awaiting approval'**
  String alertDraftPos(int count);

  /// No description provided for @alertDraftInvoices.
  ///
  /// In en, this message translates to:
  /// **'{count} draft invoices not confirmed'**
  String alertDraftInvoices(int count);

  /// No description provided for @actionNewSale.
  ///
  /// In en, this message translates to:
  /// **'New sale'**
  String get actionNewSale;

  /// No description provided for @actionExpense.
  ///
  /// In en, this message translates to:
  /// **'Expense'**
  String get actionExpense;

  /// No description provided for @actionReceivePayment.
  ///
  /// In en, this message translates to:
  /// **'Receive payment'**
  String get actionReceivePayment;

  /// No description provided for @actionAddProduct.
  ///
  /// In en, this message translates to:
  /// **'Add product'**
  String get actionAddProduct;

  /// No description provided for @aiPartner.
  ///
  /// In en, this message translates to:
  /// **'Commercial Partner'**
  String get aiPartner;

  /// No description provided for @invoices.
  ///
  /// In en, this message translates to:
  /// **'Invoices'**
  String get invoices;

  /// No description provided for @customers.
  ///
  /// In en, this message translates to:
  /// **'Customers'**
  String get customers;

  /// No description provided for @filterDrafts.
  ///
  /// In en, this message translates to:
  /// **'Drafts'**
  String get filterDrafts;

  /// No description provided for @filterUnpaid.
  ///
  /// In en, this message translates to:
  /// **'Unpaid'**
  String get filterUnpaid;

  /// No description provided for @filterPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get filterPaid;

  /// No description provided for @walkIn.
  ///
  /// In en, this message translates to:
  /// **'Walk-in customer'**
  String get walkIn;

  /// No description provided for @statusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get statusDraft;

  /// No description provided for @statusPaid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get statusPaid;

  /// No description provided for @statusPartial.
  ///
  /// In en, this message translates to:
  /// **'Partly paid'**
  String get statusPartial;

  /// No description provided for @statusUnpaid.
  ///
  /// In en, this message translates to:
  /// **'Unpaid'**
  String get statusUnpaid;

  /// No description provided for @statusVoided.
  ///
  /// In en, this message translates to:
  /// **'Voided'**
  String get statusVoided;

  /// No description provided for @statusOverdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get statusOverdue;

  /// No description provided for @noInvoices.
  ///
  /// In en, this message translates to:
  /// **'No invoices here yet'**
  String get noInvoices;

  /// No description provided for @noInvoicesHint.
  ///
  /// In en, this message translates to:
  /// **'Create a sale to see it here.'**
  String get noInvoicesHint;

  /// No description provided for @newSale.
  ///
  /// In en, this message translates to:
  /// **'New sale'**
  String get newSale;

  /// No description provided for @customer.
  ///
  /// In en, this message translates to:
  /// **'Customer'**
  String get customer;

  /// No description provided for @date.
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get date;

  /// No description provided for @addItem.
  ///
  /// In en, this message translates to:
  /// **'Add item'**
  String get addItem;

  /// No description provided for @items.
  ///
  /// In en, this message translates to:
  /// **'Items'**
  String get items;

  /// No description provided for @qty.
  ///
  /// In en, this message translates to:
  /// **'Quantity'**
  String get qty;

  /// No description provided for @unitPrice.
  ///
  /// In en, this message translates to:
  /// **'Unit price'**
  String get unitPrice;

  /// No description provided for @discountPct.
  ///
  /// In en, this message translates to:
  /// **'Discount %'**
  String get discountPct;

  /// No description provided for @invoiceDiscount.
  ///
  /// In en, this message translates to:
  /// **'Invoice discount (amount)'**
  String get invoiceDiscount;

  /// No description provided for @gross.
  ///
  /// In en, this message translates to:
  /// **'Gross'**
  String get gross;

  /// No description provided for @discount.
  ///
  /// In en, this message translates to:
  /// **'Discount'**
  String get discount;

  /// No description provided for @net.
  ///
  /// In en, this message translates to:
  /// **'Net'**
  String get net;

  /// No description provided for @tax.
  ///
  /// In en, this message translates to:
  /// **'VAT'**
  String get tax;

  /// No description provided for @total.
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get total;

  /// No description provided for @estMargin.
  ///
  /// In en, this message translates to:
  /// **'Est. margin'**
  String get estMargin;

  /// No description provided for @saveDraft.
  ///
  /// In en, this message translates to:
  /// **'Save draft'**
  String get saveDraft;

  /// No description provided for @confirmSale.
  ///
  /// In en, this message translates to:
  /// **'Confirm sale'**
  String get confirmSale;

  /// No description provided for @confirmSaleHint.
  ///
  /// In en, this message translates to:
  /// **'Confirming reduces stock and records revenue. Confirmed invoices can\'t be deleted, only voided or returned.'**
  String get confirmSaleHint;

  /// No description provided for @unitPiece.
  ///
  /// In en, this message translates to:
  /// **'Piece'**
  String get unitPiece;

  /// No description provided for @unitCase.
  ///
  /// In en, this message translates to:
  /// **'Case ({size} pcs)'**
  String unitCase(int size);

  /// No description provided for @pcs.
  ///
  /// In en, this message translates to:
  /// **'pcs'**
  String get pcs;

  /// No description provided for @invoice.
  ///
  /// In en, this message translates to:
  /// **'Invoice'**
  String get invoice;

  /// No description provided for @draftInvoice.
  ///
  /// In en, this message translates to:
  /// **'Draft invoice'**
  String get draftInvoice;

  /// No description provided for @balance.
  ///
  /// In en, this message translates to:
  /// **'Balance'**
  String get balance;

  /// No description provided for @paid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get paid;

  /// No description provided for @returned.
  ///
  /// In en, this message translates to:
  /// **'Returned'**
  String get returned;

  /// No description provided for @payments.
  ///
  /// In en, this message translates to:
  /// **'Payments'**
  String get payments;

  /// No description provided for @recordPayment.
  ///
  /// In en, this message translates to:
  /// **'Record payment'**
  String get recordPayment;

  /// No description provided for @amount.
  ///
  /// In en, this message translates to:
  /// **'Amount'**
  String get amount;

  /// No description provided for @account.
  ///
  /// In en, this message translates to:
  /// **'Account'**
  String get account;

  /// No description provided for @method.
  ///
  /// In en, this message translates to:
  /// **'Method'**
  String get method;

  /// No description provided for @methodCash.
  ///
  /// In en, this message translates to:
  /// **'Cash'**
  String get methodCash;

  /// No description provided for @methodBank.
  ///
  /// In en, this message translates to:
  /// **'Bank transfer'**
  String get methodBank;

  /// No description provided for @methodWallet.
  ///
  /// In en, this message translates to:
  /// **'Mobile wallet'**
  String get methodWallet;

  /// No description provided for @methodCard.
  ///
  /// In en, this message translates to:
  /// **'Card'**
  String get methodCard;

  /// No description provided for @methodOther.
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get methodOther;

  /// No description provided for @returnItems.
  ///
  /// In en, this message translates to:
  /// **'Return items'**
  String get returnItems;

  /// No description provided for @restock.
  ///
  /// In en, this message translates to:
  /// **'Put back in stock'**
  String get restock;

  /// No description provided for @reason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get reason;

  /// No description provided for @voidInvoice.
  ///
  /// In en, this message translates to:
  /// **'Void invoice'**
  String get voidInvoice;

  /// No description provided for @voidConfirm.
  ///
  /// In en, this message translates to:
  /// **'Void this invoice? Stock is returned and the action is kept in the audit trail.'**
  String get voidConfirm;

  /// No description provided for @discardDraft.
  ///
  /// In en, this message translates to:
  /// **'Discard draft'**
  String get discardDraft;

  /// No description provided for @dueDate.
  ///
  /// In en, this message translates to:
  /// **'Due {date}'**
  String dueDate(String date);

  /// No description provided for @grossProfitLabel.
  ///
  /// In en, this message translates to:
  /// **'Gross profit'**
  String get grossProfitLabel;

  /// No description provided for @selectProduct.
  ///
  /// In en, this message translates to:
  /// **'Select product'**
  String get selectProduct;

  /// No description provided for @inStock.
  ///
  /// In en, this message translates to:
  /// **'{qty} in stock'**
  String inStock(String qty);

  /// No description provided for @customerBalance.
  ///
  /// In en, this message translates to:
  /// **'Balance due'**
  String get customerBalance;

  /// No description provided for @openInvoices.
  ///
  /// In en, this message translates to:
  /// **'Open invoices'**
  String get openInvoices;

  /// No description provided for @phone.
  ///
  /// In en, this message translates to:
  /// **'Phone'**
  String get phone;

  /// No description provided for @addCustomer.
  ///
  /// In en, this message translates to:
  /// **'Add customer'**
  String get addCustomer;

  /// No description provided for @termsDays.
  ///
  /// In en, this message translates to:
  /// **'Payment terms (days)'**
  String get termsDays;

  /// No description provided for @noCustomers.
  ///
  /// In en, this message translates to:
  /// **'No customers yet'**
  String get noCustomers;

  /// No description provided for @products.
  ///
  /// In en, this message translates to:
  /// **'Products'**
  String get products;

  /// No description provided for @purchasing.
  ///
  /// In en, this message translates to:
  /// **'Purchasing'**
  String get purchasing;

  /// No description provided for @searchProducts.
  ///
  /// In en, this message translates to:
  /// **'Search products'**
  String get searchProducts;

  /// No description provided for @stockOut.
  ///
  /// In en, this message translates to:
  /// **'Out of stock'**
  String get stockOut;

  /// No description provided for @stockLow.
  ///
  /// In en, this message translates to:
  /// **'Low stock'**
  String get stockLow;

  /// No description provided for @stockOk.
  ///
  /// In en, this message translates to:
  /// **'In stock'**
  String get stockOk;

  /// No description provided for @stockOver.
  ///
  /// In en, this message translates to:
  /// **'Overstock'**
  String get stockOver;

  /// No description provided for @onHand.
  ///
  /// In en, this message translates to:
  /// **'On hand'**
  String get onHand;

  /// No description provided for @avgCost.
  ///
  /// In en, this message translates to:
  /// **'Avg. cost'**
  String get avgCost;

  /// No description provided for @price.
  ///
  /// In en, this message translates to:
  /// **'Price'**
  String get price;

  /// No description provided for @markup.
  ///
  /// In en, this message translates to:
  /// **'Markup'**
  String get markup;

  /// No description provided for @margin.
  ///
  /// In en, this message translates to:
  /// **'Margin'**
  String get margin;

  /// No description provided for @stockValue.
  ///
  /// In en, this message translates to:
  /// **'Stock value'**
  String get stockValue;

  /// No description provided for @reorderPoint.
  ///
  /// In en, this message translates to:
  /// **'Reorder point'**
  String get reorderPoint;

  /// No description provided for @movements.
  ///
  /// In en, this message translates to:
  /// **'Stock movements'**
  String get movements;

  /// No description provided for @adjustStock.
  ///
  /// In en, this message translates to:
  /// **'Adjust stock'**
  String get adjustStock;

  /// No description provided for @adjustQty.
  ///
  /// In en, this message translates to:
  /// **'Quantity change (+/−)'**
  String get adjustQty;

  /// No description provided for @adjustHint.
  ///
  /// In en, this message translates to:
  /// **'Use a negative number for damage or loss.'**
  String get adjustHint;

  /// No description provided for @movOpening.
  ///
  /// In en, this message translates to:
  /// **'Opening balance'**
  String get movOpening;

  /// No description provided for @movPurchase.
  ///
  /// In en, this message translates to:
  /// **'Purchase receipt'**
  String get movPurchase;

  /// No description provided for @movSale.
  ///
  /// In en, this message translates to:
  /// **'Sale'**
  String get movSale;

  /// No description provided for @movReturn.
  ///
  /// In en, this message translates to:
  /// **'Customer return'**
  String get movReturn;

  /// No description provided for @movAdjustment.
  ///
  /// In en, this message translates to:
  /// **'Adjustment'**
  String get movAdjustment;

  /// No description provided for @movVoid.
  ///
  /// In en, this message translates to:
  /// **'Void reversal'**
  String get movVoid;

  /// No description provided for @addProduct.
  ///
  /// In en, this message translates to:
  /// **'Add product'**
  String get addProduct;

  /// No description provided for @productName.
  ///
  /// In en, this message translates to:
  /// **'Product name'**
  String get productName;

  /// No description provided for @sku.
  ///
  /// In en, this message translates to:
  /// **'SKU'**
  String get sku;

  /// No description provided for @category.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get category;

  /// No description provided for @sellingPrice.
  ///
  /// In en, this message translates to:
  /// **'Selling price (per piece)'**
  String get sellingPrice;

  /// No description provided for @unitCost.
  ///
  /// In en, this message translates to:
  /// **'Unit cost'**
  String get unitCost;

  /// No description provided for @caseSize.
  ///
  /// In en, this message translates to:
  /// **'Pieces per case'**
  String get caseSize;

  /// No description provided for @openingStock.
  ///
  /// In en, this message translates to:
  /// **'Opening stock (pieces)'**
  String get openingStock;

  /// No description provided for @supplier.
  ///
  /// In en, this message translates to:
  /// **'Supplier'**
  String get supplier;

  /// No description provided for @leadTime.
  ///
  /// In en, this message translates to:
  /// **'Lead time (days)'**
  String get leadTime;

  /// No description provided for @moq.
  ///
  /// In en, this message translates to:
  /// **'Minimum order (pieces)'**
  String get moq;

  /// No description provided for @shelfLife.
  ///
  /// In en, this message translates to:
  /// **'Shelf life (days)'**
  String get shelfLife;

  /// No description provided for @adviseBuy.
  ///
  /// In en, this message translates to:
  /// **'Purchase advice'**
  String get adviseBuy;

  /// No description provided for @checkDiscount.
  ///
  /// In en, this message translates to:
  /// **'Check a discount'**
  String get checkDiscount;

  /// No description provided for @noProducts.
  ///
  /// In en, this message translates to:
  /// **'No products yet'**
  String get noProducts;

  /// No description provided for @purchaseOrders.
  ///
  /// In en, this message translates to:
  /// **'Purchase orders'**
  String get purchaseOrders;

  /// No description provided for @poDraft.
  ///
  /// In en, this message translates to:
  /// **'Awaiting approval'**
  String get poDraft;

  /// No description provided for @poApproved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get poApproved;

  /// No description provided for @poReceived.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get poReceived;

  /// No description provided for @poCancelled.
  ///
  /// In en, this message translates to:
  /// **'Cancelled'**
  String get poCancelled;

  /// No description provided for @approve.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get approve;

  /// No description provided for @receiveGoods.
  ///
  /// In en, this message translates to:
  /// **'Receive goods'**
  String get receiveGoods;

  /// No description provided for @paySupplier.
  ///
  /// In en, this message translates to:
  /// **'Pay supplier'**
  String get paySupplier;

  /// No description provided for @fromAdvisor.
  ///
  /// In en, this message translates to:
  /// **'From Purchase Advisor'**
  String get fromAdvisor;

  /// No description provided for @orderValue.
  ///
  /// In en, this message translates to:
  /// **'Order value'**
  String get orderValue;

  /// No description provided for @payable.
  ///
  /// In en, this message translates to:
  /// **'Payable'**
  String get payable;

  /// No description provided for @poApproveHint.
  ///
  /// In en, this message translates to:
  /// **'Approving doesn\'t send anything. You share the order with your supplier yourself.'**
  String get poApproveHint;

  /// No description provided for @receiveHint.
  ///
  /// In en, this message translates to:
  /// **'Receiving adds stock and updates the average cost.'**
  String get receiveHint;

  /// No description provided for @noPos.
  ///
  /// In en, this message translates to:
  /// **'No purchase orders yet'**
  String get noPos;

  /// No description provided for @suppliers.
  ///
  /// In en, this message translates to:
  /// **'Suppliers'**
  String get suppliers;

  /// No description provided for @cancelPo.
  ///
  /// In en, this message translates to:
  /// **'Cancel order'**
  String get cancelPo;

  /// No description provided for @accounts.
  ///
  /// In en, this message translates to:
  /// **'Accounts'**
  String get accounts;

  /// No description provided for @profitAndLoss.
  ///
  /// In en, this message translates to:
  /// **'Profit & loss (management)'**
  String get profitAndLoss;

  /// No description provided for @grossSales.
  ///
  /// In en, this message translates to:
  /// **'Gross sales'**
  String get grossSales;

  /// No description provided for @discounts.
  ///
  /// In en, this message translates to:
  /// **'Discounts'**
  String get discounts;

  /// No description provided for @returnsLabel.
  ///
  /// In en, this message translates to:
  /// **'Returns'**
  String get returnsLabel;

  /// No description provided for @netSales.
  ///
  /// In en, this message translates to:
  /// **'Net sales'**
  String get netSales;

  /// No description provided for @cogs.
  ///
  /// In en, this message translates to:
  /// **'Cost of goods sold'**
  String get cogs;

  /// No description provided for @grossProfit.
  ///
  /// In en, this message translates to:
  /// **'Gross profit'**
  String get grossProfit;

  /// No description provided for @inventoryLosses.
  ///
  /// In en, this message translates to:
  /// **'Inventory losses'**
  String get inventoryLosses;

  /// No description provided for @operatingExpenses.
  ///
  /// In en, this message translates to:
  /// **'Operating expenses'**
  String get operatingExpenses;

  /// No description provided for @operatingProfit.
  ///
  /// In en, this message translates to:
  /// **'Operating profit (estimate)'**
  String get operatingProfit;

  /// No description provided for @receivablesAging.
  ///
  /// In en, this message translates to:
  /// **'Receivables aging'**
  String get receivablesAging;

  /// No description provided for @agingCurrent.
  ///
  /// In en, this message translates to:
  /// **'Not due'**
  String get agingCurrent;

  /// No description provided for @aging1to30.
  ///
  /// In en, this message translates to:
  /// **'1–30 days'**
  String get aging1to30;

  /// No description provided for @aging31to60.
  ///
  /// In en, this message translates to:
  /// **'31–60 days'**
  String get aging31to60;

  /// No description provided for @aging61to90.
  ///
  /// In en, this message translates to:
  /// **'61–90 days'**
  String get aging61to90;

  /// No description provided for @aging90.
  ///
  /// In en, this message translates to:
  /// **'90+ days'**
  String get aging90;

  /// No description provided for @expensesLabel.
  ///
  /// In en, this message translates to:
  /// **'Expenses'**
  String get expensesLabel;

  /// No description provided for @recordExpense.
  ///
  /// In en, this message translates to:
  /// **'Record expense'**
  String get recordExpense;

  /// No description provided for @catRent.
  ///
  /// In en, this message translates to:
  /// **'Rent'**
  String get catRent;

  /// No description provided for @catSalaries.
  ///
  /// In en, this message translates to:
  /// **'Salaries'**
  String get catSalaries;

  /// No description provided for @catFuel.
  ///
  /// In en, this message translates to:
  /// **'Fuel & transport'**
  String get catFuel;

  /// No description provided for @catUtilities.
  ///
  /// In en, this message translates to:
  /// **'Utilities'**
  String get catUtilities;

  /// No description provided for @catMarketing.
  ///
  /// In en, this message translates to:
  /// **'Marketing'**
  String get catMarketing;

  /// No description provided for @catOther.
  ///
  /// In en, this message translates to:
  /// **'Other'**
  String get catOther;

  /// No description provided for @note.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get note;

  /// No description provided for @collections.
  ///
  /// In en, this message translates to:
  /// **'Collections'**
  String get collections;

  /// No description provided for @advisorIntro.
  ///
  /// In en, this message translates to:
  /// **'Advice from your own data. Every number is calculated by BizPilot, not guessed by AI, and you approve every action.'**
  String get advisorIntro;

  /// No description provided for @purchaseAdvisor.
  ///
  /// In en, this message translates to:
  /// **'Purchase Advisor'**
  String get purchaseAdvisor;

  /// No description provided for @purchaseAdvisorDesc.
  ///
  /// In en, this message translates to:
  /// **'What to buy, how much and when.'**
  String get purchaseAdvisorDesc;

  /// No description provided for @discountCalculator.
  ///
  /// In en, this message translates to:
  /// **'Discount & price check'**
  String get discountCalculator;

  /// No description provided for @discountCalculatorDesc.
  ///
  /// In en, this message translates to:
  /// **'Is this discount worth it?'**
  String get discountCalculatorDesc;

  /// No description provided for @aiChat.
  ///
  /// In en, this message translates to:
  /// **'Ask BizPilot (AI chat)'**
  String get aiChat;

  /// No description provided for @aiChatDesc.
  ///
  /// In en, this message translates to:
  /// **'Arabic & English chat that explains your numbers. Available once an AI provider is connected.'**
  String get aiChatDesc;

  /// No description provided for @comingSoon.
  ///
  /// In en, this message translates to:
  /// **'Coming soon'**
  String get comingSoon;

  /// No description provided for @urgencyCritical.
  ///
  /// In en, this message translates to:
  /// **'Order now'**
  String get urgencyCritical;

  /// No description provided for @urgencyHigh.
  ///
  /// In en, this message translates to:
  /// **'Order this week'**
  String get urgencyHigh;

  /// No description provided for @urgencyNormal.
  ///
  /// In en, this message translates to:
  /// **'Plan ahead'**
  String get urgencyNormal;

  /// No description provided for @urgencyNone.
  ///
  /// In en, this message translates to:
  /// **'No need'**
  String get urgencyNone;

  /// No description provided for @recommendedQty.
  ///
  /// In en, this message translates to:
  /// **'Recommended'**
  String get recommendedQty;

  /// No description provided for @rangeQty.
  ///
  /// In en, this message translates to:
  /// **'Range {low}–{high}'**
  String rangeQty(String low, String high);

  /// No description provided for @daysCover.
  ///
  /// In en, this message translates to:
  /// **'Days of cover'**
  String get daysCover;

  /// No description provided for @daysValue.
  ///
  /// In en, this message translates to:
  /// **'{days} days'**
  String daysValue(String days);

  /// No description provided for @avgDemand.
  ///
  /// In en, this message translates to:
  /// **'Avg. daily demand'**
  String get avgDemand;

  /// No description provided for @confidence.
  ///
  /// In en, this message translates to:
  /// **'Confidence'**
  String get confidence;

  /// No description provided for @confHigh.
  ///
  /// In en, this message translates to:
  /// **'High'**
  String get confHigh;

  /// No description provided for @confMedium.
  ///
  /// In en, this message translates to:
  /// **'Medium'**
  String get confMedium;

  /// No description provided for @confLow.
  ///
  /// In en, this message translates to:
  /// **'Low'**
  String get confLow;

  /// No description provided for @totalToBuy.
  ///
  /// In en, this message translates to:
  /// **'Suggested purchase value'**
  String get totalToBuy;

  /// No description provided for @cashAvailable.
  ///
  /// In en, this message translates to:
  /// **'Cash available: {amount}'**
  String cashAvailable(String amount);

  /// No description provided for @cashWarning.
  ///
  /// In en, this message translates to:
  /// **'Suggested purchases exceed available cash. Prioritise critical items.'**
  String get cashWarning;

  /// No description provided for @createDraftPos.
  ///
  /// In en, this message translates to:
  /// **'Create draft orders'**
  String get createDraftPos;

  /// No description provided for @selectedCount.
  ///
  /// In en, this message translates to:
  /// **'{count} selected'**
  String selectedCount(int count);

  /// No description provided for @draftsCreated.
  ///
  /// In en, this message translates to:
  /// **'{count} draft purchase orders created. Approve them in Purchasing.'**
  String draftsCreated(int count);

  /// No description provided for @nothingToOrder.
  ///
  /// In en, this message translates to:
  /// **'Nothing to order right now.'**
  String get nothingToOrder;

  /// No description provided for @howCalculated.
  ///
  /// In en, this message translates to:
  /// **'How this is calculated'**
  String get howCalculated;

  /// No description provided for @assumptionsLabel.
  ///
  /// In en, this message translates to:
  /// **'Assumptions'**
  String get assumptionsLabel;

  /// No description provided for @missingInputs.
  ///
  /// In en, this message translates to:
  /// **'Missing inputs'**
  String get missingInputs;

  /// No description provided for @dataSource.
  ///
  /// In en, this message translates to:
  /// **'Source: confirmed sales and stock ledger, last {days} days.'**
  String dataSource(int days);

  /// No description provided for @noAutoSend.
  ///
  /// In en, this message translates to:
  /// **'BizPilot never sends orders automatically. You approve and send.'**
  String get noAutoSend;

  /// No description provided for @inbound.
  ///
  /// In en, this message translates to:
  /// **'Incoming (approved orders)'**
  String get inbound;

  /// No description provided for @safetyStock.
  ///
  /// In en, this message translates to:
  /// **'Safety stock'**
  String get safetyStock;

  /// No description provided for @orderUpTo.
  ///
  /// In en, this message translates to:
  /// **'Order-up-to level'**
  String get orderUpTo;

  /// No description provided for @confidenceMethod.
  ///
  /// In en, this message translates to:
  /// **'Score = 40% history coverage + 30% input completeness + 30% (1 − forecast error).'**
  String get confidenceMethod;

  /// No description provided for @asNoSeasonality.
  ///
  /// In en, this message translates to:
  /// **'No seasonality or promotion adjustment applied.'**
  String get asNoSeasonality;

  /// No description provided for @asStockoutExcluded.
  ///
  /// In en, this message translates to:
  /// **'{days} out-of-stock days excluded from the demand average.'**
  String asStockoutExcluded(String days);

  /// No description provided for @asLeadDefault.
  ///
  /// In en, this message translates to:
  /// **'Lead time unknown: 7 days assumed.'**
  String get asLeadDefault;

  /// No description provided for @asShortHistory.
  ///
  /// In en, this message translates to:
  /// **'Short history: safety stock set to {days} days of demand.'**
  String asShortHistory(String days);

  /// No description provided for @asShelfLifeCap.
  ///
  /// In en, this message translates to:
  /// **'Quantity capped by shelf life.'**
  String get asShelfLifeCap;

  /// No description provided for @asMaxStockCap.
  ///
  /// In en, this message translates to:
  /// **'Quantity capped by maximum stock.'**
  String get asMaxStockCap;

  /// No description provided for @missUnitCost.
  ///
  /// In en, this message translates to:
  /// **'Unit cost'**
  String get missUnitCost;

  /// No description provided for @missLeadTime.
  ///
  /// In en, this message translates to:
  /// **'Supplier lead time'**
  String get missLeadTime;

  /// No description provided for @missMoq.
  ///
  /// In en, this message translates to:
  /// **'MOQ / case size'**
  String get missMoq;

  /// No description provided for @missSupplier.
  ///
  /// In en, this message translates to:
  /// **'Preferred supplier'**
  String get missSupplier;

  /// No description provided for @noSupplierWarn.
  ///
  /// In en, this message translates to:
  /// **'No supplier set, so no order can be drafted.'**
  String get noSupplierWarn;

  /// No description provided for @listPrice.
  ///
  /// In en, this message translates to:
  /// **'List price'**
  String get listPrice;

  /// No description provided for @discountLabel.
  ///
  /// In en, this message translates to:
  /// **'Discount'**
  String get discountLabel;

  /// No description provided for @baselineQty.
  ///
  /// In en, this message translates to:
  /// **'Normal units sold'**
  String get baselineQty;

  /// No description provided for @campaignCost.
  ///
  /// In en, this message translates to:
  /// **'Fixed campaign cost'**
  String get campaignCost;

  /// No description provided for @expectedQty.
  ///
  /// In en, this message translates to:
  /// **'Units expected with discount'**
  String get expectedQty;

  /// No description provided for @newPrice.
  ///
  /// In en, this message translates to:
  /// **'New price'**
  String get newPrice;

  /// No description provided for @marginBefore.
  ///
  /// In en, this message translates to:
  /// **'Margin before'**
  String get marginBefore;

  /// No description provided for @marginAfter.
  ///
  /// In en, this message translates to:
  /// **'Margin after'**
  String get marginAfter;

  /// No description provided for @requiredUplift.
  ///
  /// In en, this message translates to:
  /// **'Extra volume needed to keep profit'**
  String get requiredUplift;

  /// No description provided for @breakEvenQty.
  ///
  /// In en, this message translates to:
  /// **'Break-even units'**
  String get breakEvenQty;

  /// No description provided for @priceFloor.
  ///
  /// In en, this message translates to:
  /// **'Price floor (min. margin {pct})'**
  String priceFloor(String pct);

  /// No description provided for @belowCostWarn.
  ///
  /// In en, this message translates to:
  /// **'This price is at or below cost. No extra volume can recover the profit.'**
  String get belowCostWarn;

  /// No description provided for @belowFloorWarn.
  ///
  /// In en, this message translates to:
  /// **'Below your minimum margin policy.'**
  String get belowFloorWarn;

  /// No description provided for @incrementalProfit.
  ///
  /// In en, this message translates to:
  /// **'Profit impact vs. normal'**
  String get incrementalProfit;

  /// No description provided for @explanationUplift.
  ///
  /// In en, this message translates to:
  /// **'To earn the same gross profit you need to sell {pct} more units ({mult}× normal).'**
  String explanationUplift(String pct, String mult);

  /// No description provided for @pickProduct.
  ///
  /// In en, this message translates to:
  /// **'Pick a product (optional)'**
  String get pickProduct;

  /// No description provided for @scenarioNote.
  ///
  /// In en, this message translates to:
  /// **'Scenarios are estimates. No price sensitivity is assumed: enter your own expected volume.'**
  String get scenarioNote;

  /// No description provided for @settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get settings;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @easternDigits.
  ///
  /// In en, this message translates to:
  /// **'Eastern Arabic digits (٠١٢٣)'**
  String get easternDigits;

  /// No description provided for @businessProfile.
  ///
  /// In en, this message translates to:
  /// **'Business profile'**
  String get businessProfile;

  /// No description provided for @taxMode.
  ///
  /// In en, this message translates to:
  /// **'VAT mode'**
  String get taxMode;

  /// No description provided for @taxNone.
  ///
  /// In en, this message translates to:
  /// **'No VAT'**
  String get taxNone;

  /// No description provided for @taxExclusive.
  ///
  /// In en, this message translates to:
  /// **'Prices exclude VAT'**
  String get taxExclusive;

  /// No description provided for @taxInclusive.
  ///
  /// In en, this message translates to:
  /// **'Prices include VAT'**
  String get taxInclusive;

  /// No description provided for @taxRate.
  ///
  /// In en, this message translates to:
  /// **'VAT rate %'**
  String get taxRate;

  /// No description provided for @minMargin.
  ///
  /// In en, this message translates to:
  /// **'Minimum margin %'**
  String get minMargin;

  /// No description provided for @allowNegativeStock.
  ///
  /// In en, this message translates to:
  /// **'Allow selling without stock'**
  String get allowNegativeStock;

  /// No description provided for @monthlyTarget.
  ///
  /// In en, this message translates to:
  /// **'Monthly sales target'**
  String get monthlyTarget;

  /// No description provided for @about.
  ///
  /// In en, this message translates to:
  /// **'About & disclaimers'**
  String get about;

  /// No description provided for @disclaimerTax.
  ///
  /// In en, this message translates to:
  /// **'Invoices here are not Egyptian Tax Authority e-invoices or e-receipts.'**
  String get disclaimerTax;

  /// No description provided for @disclaimerAi.
  ///
  /// In en, this message translates to:
  /// **'Advice is an estimate with stated assumptions, never a guarantee.'**
  String get disclaimerAi;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Leave this business'**
  String get signOut;

  /// No description provided for @reports.
  ///
  /// In en, this message translates to:
  /// **'Reports'**
  String get reports;

  /// No description provided for @noData.
  ///
  /// In en, this message translates to:
  /// **'No data for this period'**
  String get noData;

  /// No description provided for @payablesTitle.
  ///
  /// In en, this message translates to:
  /// **'Supplier payables'**
  String get payablesTitle;

  /// No description provided for @addSupplier.
  ///
  /// In en, this message translates to:
  /// **'Add supplier'**
  String get addSupplier;

  /// No description provided for @noSuppliers.
  ///
  /// In en, this message translates to:
  /// **'No suppliers yet'**
  String get noSuppliers;

  /// No description provided for @pending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get pending;

  /// No description provided for @goodMorning.
  ///
  /// In en, this message translates to:
  /// **'Good morning'**
  String get goodMorning;

  /// No description provided for @goodAfternoon.
  ///
  /// In en, this message translates to:
  /// **'Good afternoon'**
  String get goodAfternoon;

  /// No description provided for @goodEvening.
  ///
  /// In en, this message translates to:
  /// **'Good evening'**
  String get goodEvening;

  /// No description provided for @insightHeadline.
  ///
  /// In en, this message translates to:
  /// **'Today\'s recommendation'**
  String get insightHeadline;

  /// No description provided for @insightOrder.
  ///
  /// In en, this message translates to:
  /// **'{count} items need ordering · {amount} suggested'**
  String insightOrder(int count, String amount);

  /// No description provided for @insightAllGood.
  ///
  /// In en, this message translates to:
  /// **'Stock is healthy. Nothing to order today.'**
  String get insightAllGood;

  /// No description provided for @review.
  ///
  /// In en, this message translates to:
  /// **'Review'**
  String get review;

  /// No description provided for @target.
  ///
  /// In en, this message translates to:
  /// **'Target'**
  String get target;

  /// No description provided for @featureSales.
  ///
  /// In en, this message translates to:
  /// **'Sales, stock and customers in one place'**
  String get featureSales;

  /// No description provided for @featureCash.
  ///
  /// In en, this message translates to:
  /// **'Live profit, cash and who owes you'**
  String get featureCash;

  /// No description provided for @featureAi.
  ///
  /// In en, this message translates to:
  /// **'A smart partner that tells you what to buy'**
  String get featureAi;

  /// No description provided for @quickAccess.
  ///
  /// In en, this message translates to:
  /// **'Quick access'**
  String get quickAccess;

  /// No description provided for @searchAll.
  ///
  /// In en, this message translates to:
  /// **'Search products, customers, invoices…'**
  String get searchAll;

  /// No description provided for @searchTitle.
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get searchTitle;

  /// No description provided for @actionsLabel.
  ///
  /// In en, this message translates to:
  /// **'Actions'**
  String get actionsLabel;

  /// No description provided for @noResults.
  ///
  /// In en, this message translates to:
  /// **'No matches. Try another word.'**
  String get noResults;

  /// No description provided for @swipeToPay.
  ///
  /// In en, this message translates to:
  /// **'Swipe to record a payment'**
  String get swipeToPay;

  /// No description provided for @chartLine.
  ///
  /// In en, this message translates to:
  /// **'Line'**
  String get chartLine;

  /// No description provided for @chartBars.
  ///
  /// In en, this message translates to:
  /// **'Bars'**
  String get chartBars;

  /// No description provided for @tapToExplore.
  ///
  /// In en, this message translates to:
  /// **'Swipe the cards · touch the chart'**
  String get tapToExplore;

  /// No description provided for @cashCard.
  ///
  /// In en, this message translates to:
  /// **'Cash position'**
  String get cashCard;

  /// No description provided for @profitCard.
  ///
  /// In en, this message translates to:
  /// **'Profitability'**
  String get profitCard;

  /// No description provided for @salesCard.
  ///
  /// In en, this message translates to:
  /// **'Sales performance'**
  String get salesCard;

  /// No description provided for @cloudSync.
  ///
  /// In en, this message translates to:
  /// **'Cloud sync'**
  String get cloudSync;

  /// No description provided for @cloudSyncHint.
  ///
  /// In en, this message translates to:
  /// **'Sign in to keep your data safe in the cloud and work on several phones with your team.'**
  String get cloudSyncHint;

  /// No description provided for @cloudNotConfigured.
  ///
  /// In en, this message translates to:
  /// **'Cloud sync isn\'t switched on in this version yet.'**
  String get cloudNotConfigured;

  /// No description provided for @signIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signIn;

  /// No description provided for @emailLabel.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get emailLabel;

  /// No description provided for @sendCode.
  ///
  /// In en, this message translates to:
  /// **'Send code'**
  String get sendCode;

  /// No description provided for @codeSent.
  ///
  /// In en, this message translates to:
  /// **'We emailed {email}. Tap the link in that email on this phone to sign in, or type the code if the email shows one.'**
  String codeSent(String email);

  /// No description provided for @codeLabel.
  ///
  /// In en, this message translates to:
  /// **'Code'**
  String get codeLabel;

  /// No description provided for @verifyCode.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get verifyCode;

  /// No description provided for @changeEmail.
  ///
  /// In en, this message translates to:
  /// **'Use another email'**
  String get changeEmail;

  /// No description provided for @signedInAs.
  ///
  /// In en, this message translates to:
  /// **'Signed in as {email}'**
  String signedInAs(String email);

  /// No description provided for @signOutCloud.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOutCloud;

  /// No description provided for @signOutCloudHint.
  ///
  /// In en, this message translates to:
  /// **'Removes the data from this phone only. It stays safe in the cloud; sign in again to get it back.'**
  String get signOutCloudHint;

  /// No description provided for @yourBusinesses.
  ///
  /// In en, this message translates to:
  /// **'Your businesses'**
  String get yourBusinesses;

  /// No description provided for @openBusiness.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get openBusiness;

  /// No description provided for @createCloudBusiness.
  ///
  /// In en, this message translates to:
  /// **'Create a new business'**
  String get createCloudBusiness;

  /// No description provided for @uploadThisBusiness.
  ///
  /// In en, this message translates to:
  /// **'Move this phone\'s business to the cloud'**
  String get uploadThisBusiness;

  /// No description provided for @uploadHint.
  ///
  /// In en, this message translates to:
  /// **'Everything on this phone goes to the cloud. Your team can then join it.'**
  String get uploadHint;

  /// No description provided for @noCloudBusinesses.
  ///
  /// In en, this message translates to:
  /// **'No businesses yet. Create one, or move the one on this phone.'**
  String get noCloudBusinesses;

  /// No description provided for @syncSynced.
  ///
  /// In en, this message translates to:
  /// **'Synced'**
  String get syncSynced;

  /// No description provided for @syncSyncing.
  ///
  /// In en, this message translates to:
  /// **'Syncing…'**
  String get syncSyncing;

  /// No description provided for @syncPending.
  ///
  /// In en, this message translates to:
  /// **'{count} waiting to sync'**
  String syncPending(int count);

  /// No description provided for @syncOffline.
  ///
  /// In en, this message translates to:
  /// **'Offline · saved on this phone'**
  String get syncOffline;

  /// No description provided for @syncNeedsUpdate.
  ///
  /// In en, this message translates to:
  /// **'Update the app to keep syncing'**
  String get syncNeedsUpdate;

  /// No description provided for @syncNow.
  ///
  /// In en, this message translates to:
  /// **'Sync now'**
  String get syncNow;

  /// No description provided for @lastSynced.
  ///
  /// In en, this message translates to:
  /// **'Last synced {time}'**
  String lastSynced(String time);

  /// No description provided for @waitingToSync.
  ///
  /// In en, this message translates to:
  /// **'Waiting to sync'**
  String get waitingToSync;

  /// No description provided for @notAccepted.
  ///
  /// In en, this message translates to:
  /// **'{count} not accepted'**
  String notAccepted(int count);

  /// No description provided for @notAcceptedHint.
  ///
  /// In en, this message translates to:
  /// **'These actions were refused (another phone got there first, or your role doesn\'t allow them). Nothing else was affected.'**
  String get notAcceptedHint;

  /// No description provided for @dismiss.
  ///
  /// In en, this message translates to:
  /// **'Dismiss'**
  String get dismiss;

  /// No description provided for @errForbidden.
  ///
  /// In en, this message translates to:
  /// **'Your role doesn\'t allow this.'**
  String get errForbidden;

  /// No description provided for @errNetwork.
  ///
  /// In en, this message translates to:
  /// **'No connection. Try again.'**
  String get errNetwork;

  /// No description provided for @errBadCode.
  ///
  /// In en, this message translates to:
  /// **'Wrong or expired code.'**
  String get errBadCode;

  /// No description provided for @errAlreadyMember.
  ///
  /// In en, this message translates to:
  /// **'Already in the team.'**
  String get errAlreadyMember;

  /// No description provided for @errTooMany.
  ///
  /// In en, this message translates to:
  /// **'Too many attempts. Wait a minute and try again.'**
  String get errTooMany;

  /// No description provided for @errBadEmail.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid email address.'**
  String get errBadEmail;

  /// No description provided for @memberActive.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get memberActive;

  /// No description provided for @invitedCloud.
  ///
  /// In en, this message translates to:
  /// **'Invited · joins when they sign in with this email'**
  String get invitedCloud;

  /// No description provided for @deleteAccount.
  ///
  /// In en, this message translates to:
  /// **'Delete my account'**
  String get deleteAccount;

  /// No description provided for @deleteAccountHint.
  ///
  /// In en, this message translates to:
  /// **'Deletes your sign-in, every business you own and all of its data, from the cloud and this phone. This can\'t be undone.'**
  String get deleteAccountHint;

  /// No description provided for @accountDeleted.
  ///
  /// In en, this message translates to:
  /// **'Account deleted'**
  String get accountDeleted;

  /// No description provided for @roleLabel.
  ///
  /// In en, this message translates to:
  /// **'Your role: {role}'**
  String roleLabel(String role);

  /// No description provided for @cloudBadge.
  ///
  /// In en, this message translates to:
  /// **'Cloud'**
  String get cloudBadge;

  /// No description provided for @updateRequired.
  ///
  /// In en, this message translates to:
  /// **'Update required'**
  String get updateRequired;

  /// No description provided for @updateRequiredBody.
  ///
  /// In en, this message translates to:
  /// **'This version is no longer supported. Update to keep working; your data is safe and will sync after the update.'**
  String get updateRequiredBody;

  /// No description provided for @updateNow.
  ///
  /// In en, this message translates to:
  /// **'Update now'**
  String get updateNow;

  /// No description provided for @newVersionAvailable.
  ///
  /// In en, this message translates to:
  /// **'A new version is available'**
  String get newVersionAvailable;

  /// No description provided for @updateDownloaded.
  ///
  /// In en, this message translates to:
  /// **'Update downloaded · reopen the app to apply it'**
  String get updateDownloaded;

  /// No description provided for @status.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get status;

  /// No description provided for @shareWhatsApp.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp'**
  String get shareWhatsApp;

  /// No description provided for @sharePdf.
  ///
  /// In en, this message translates to:
  /// **'Share PDF'**
  String get sharePdf;

  /// No description provided for @printInvoice.
  ///
  /// In en, this message translates to:
  /// **'Print'**
  String get printInvoice;

  /// No description provided for @editDraft.
  ///
  /// In en, this message translates to:
  /// **'Edit draft'**
  String get editDraft;

  /// No description provided for @editCustomer.
  ///
  /// In en, this message translates to:
  /// **'Edit customer'**
  String get editCustomer;

  /// No description provided for @editSupplier.
  ///
  /// In en, this message translates to:
  /// **'Edit supplier'**
  String get editSupplier;

  /// No description provided for @stockCount.
  ///
  /// In en, this message translates to:
  /// **'Stock count'**
  String get stockCount;

  /// No description provided for @stockCountHint.
  ///
  /// In en, this message translates to:
  /// **'Enter what you actually counted. Only differences are posted, as adjustments with the reason \"Stock count\".'**
  String get stockCountHint;

  /// No description provided for @counted.
  ///
  /// In en, this message translates to:
  /// **'Counted'**
  String get counted;

  /// No description provided for @expected.
  ///
  /// In en, this message translates to:
  /// **'Expected'**
  String get expected;

  /// No description provided for @variance.
  ///
  /// In en, this message translates to:
  /// **'Difference'**
  String get variance;

  /// No description provided for @postCount.
  ///
  /// In en, this message translates to:
  /// **'Post count'**
  String get postCount;

  /// No description provided for @countPosted.
  ///
  /// In en, this message translates to:
  /// **'{count} differences posted'**
  String countPosted(int count);

  /// No description provided for @noDifferences.
  ///
  /// In en, this message translates to:
  /// **'No differences to post.'**
  String get noDifferences;

  /// No description provided for @countReason.
  ///
  /// In en, this message translates to:
  /// **'Stock count'**
  String get countReason;

  /// No description provided for @team.
  ///
  /// In en, this message translates to:
  /// **'Team & roles'**
  String get team;

  /// No description provided for @inviteMember.
  ///
  /// In en, this message translates to:
  /// **'Invite member'**
  String get inviteMember;

  /// No description provided for @memberName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get memberName;

  /// No description provided for @memberContact.
  ///
  /// In en, this message translates to:
  /// **'Email or phone'**
  String get memberContact;

  /// No description provided for @role.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get role;

  /// No description provided for @roleOwner.
  ///
  /// In en, this message translates to:
  /// **'Owner'**
  String get roleOwner;

  /// No description provided for @roleAdmin.
  ///
  /// In en, this message translates to:
  /// **'Admin'**
  String get roleAdmin;

  /// No description provided for @roleManager.
  ///
  /// In en, this message translates to:
  /// **'Manager'**
  String get roleManager;

  /// No description provided for @roleSales.
  ///
  /// In en, this message translates to:
  /// **'Salesperson'**
  String get roleSales;

  /// No description provided for @roleInventory.
  ///
  /// In en, this message translates to:
  /// **'Inventory staff'**
  String get roleInventory;

  /// No description provided for @roleFinance.
  ///
  /// In en, this message translates to:
  /// **'Finance / accountant'**
  String get roleFinance;

  /// No description provided for @roleMerchandiser.
  ///
  /// In en, this message translates to:
  /// **'Merchandiser'**
  String get roleMerchandiser;

  /// No description provided for @roleOwnerDesc.
  ///
  /// In en, this message translates to:
  /// **'Everything, including billing and the team'**
  String get roleOwnerDesc;

  /// No description provided for @roleAdminDesc.
  ///
  /// In en, this message translates to:
  /// **'Everything except deleting the business'**
  String get roleAdminDesc;

  /// No description provided for @roleManagerDesc.
  ///
  /// In en, this message translates to:
  /// **'Sales, stock, purchasing approvals, prices'**
  String get roleManagerDesc;

  /// No description provided for @roleSalesDesc.
  ///
  /// In en, this message translates to:
  /// **'Create sales, collect payments, customers'**
  String get roleSalesDesc;

  /// No description provided for @roleInventoryDesc.
  ///
  /// In en, this message translates to:
  /// **'Products, stock counts, receiving, purchase drafts'**
  String get roleInventoryDesc;

  /// No description provided for @roleFinanceDesc.
  ///
  /// In en, this message translates to:
  /// **'Payments, expenses, accounts'**
  String get roleFinanceDesc;

  /// No description provided for @roleMerchandiserDesc.
  ///
  /// In en, this message translates to:
  /// **'Store visits and tasks'**
  String get roleMerchandiserDesc;

  /// No description provided for @pendingInvite.
  ///
  /// In en, this message translates to:
  /// **'Pending · sent once cloud sync is on'**
  String get pendingInvite;

  /// No description provided for @you.
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get you;

  /// No description provided for @remove.
  ///
  /// In en, this message translates to:
  /// **'Remove'**
  String get remove;

  /// No description provided for @dataPrivacy.
  ///
  /// In en, this message translates to:
  /// **'Data & privacy'**
  String get dataPrivacy;

  /// No description provided for @backup.
  ///
  /// In en, this message translates to:
  /// **'Back up data'**
  String get backup;

  /// No description provided for @backupHint.
  ///
  /// In en, this message translates to:
  /// **'Everything in one file you can keep or send to yourself.'**
  String get backupHint;

  /// No description provided for @restore.
  ///
  /// In en, this message translates to:
  /// **'Restore from backup'**
  String get restore;

  /// No description provided for @restoreHint.
  ///
  /// In en, this message translates to:
  /// **'Paste the backup text. This replaces the data on this device.'**
  String get restoreHint;

  /// No description provided for @restoreDone.
  ///
  /// In en, this message translates to:
  /// **'Data restored'**
  String get restoreDone;

  /// No description provided for @restoreInvalid.
  ///
  /// In en, this message translates to:
  /// **'This doesn\'t look like a BizPilot backup.'**
  String get restoreInvalid;

  /// No description provided for @exportData.
  ///
  /// In en, this message translates to:
  /// **'Export to Excel (CSV)'**
  String get exportData;

  /// No description provided for @exportHint.
  ///
  /// In en, this message translates to:
  /// **'Opens in Excel or Google Sheets.'**
  String get exportHint;

  /// No description provided for @shareFile.
  ///
  /// In en, this message translates to:
  /// **'Share file'**
  String get shareFile;

  /// No description provided for @copyText.
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get copyText;

  /// No description provided for @copied.
  ///
  /// In en, this message translates to:
  /// **'Copied'**
  String get copied;

  /// No description provided for @deleteAllData.
  ///
  /// In en, this message translates to:
  /// **'Delete all my data'**
  String get deleteAllData;

  /// No description provided for @deleteAllHint.
  ///
  /// In en, this message translates to:
  /// **'Removes the business and every record from this device. This can\'t be undone.'**
  String get deleteAllHint;

  /// No description provided for @typeToConfirm.
  ///
  /// In en, this message translates to:
  /// **'Type {word} to confirm'**
  String typeToConfirm(String word);

  /// No description provided for @deleteWord.
  ///
  /// In en, this message translates to:
  /// **'DELETE'**
  String get deleteWord;

  /// No description provided for @dataDeleted.
  ///
  /// In en, this message translates to:
  /// **'All data deleted'**
  String get dataDeleted;

  /// No description provided for @privacyPolicy.
  ///
  /// In en, this message translates to:
  /// **'Privacy policy'**
  String get privacyPolicy;

  /// No description provided for @termsOfUse.
  ///
  /// In en, this message translates to:
  /// **'Terms of use'**
  String get termsOfUse;

  /// No description provided for @reportProblem.
  ///
  /// In en, this message translates to:
  /// **'Report a problem'**
  String get reportProblem;

  /// No description provided for @noErrors.
  ///
  /// In en, this message translates to:
  /// **'No errors recorded. Everything is running normally.'**
  String get noErrors;

  /// No description provided for @errorLogHint.
  ///
  /// In en, this message translates to:
  /// **'Copy this log and send it to support with a short description.'**
  String get errorLogHint;

  /// No description provided for @clearLog.
  ///
  /// In en, this message translates to:
  /// **'Clear log'**
  String get clearLog;

  /// No description provided for @lastUpdated.
  ///
  /// In en, this message translates to:
  /// **'Last updated {date}'**
  String lastUpdated(String date);

  /// No description provided for @version.
  ///
  /// In en, this message translates to:
  /// **'Version {v}'**
  String version(String v);

  /// No description provided for @storageOn.
  ///
  /// In en, this message translates to:
  /// **'Saved on this device'**
  String get storageOn;

  /// No description provided for @storageOff.
  ///
  /// In en, this message translates to:
  /// **'This browser blocks storage: data lasts until you close the page.'**
  String get storageOff;

  /// No description provided for @privacyBody.
  ///
  /// In en, this message translates to:
  /// **'BizPilot keeps your business records (products, sales, customers, suppliers, payments, expenses and stock) to run the app for you.\n\nWhere your data is: without signing in, everything stays only on this device. If you sign in to cloud sync, your records and your email address are stored with our hosting provider (Supabase) so you can use them on several devices and with the team members you invite. Data is encrypted in transit.\n\nWho can see it: only you and the people you invite to your business, each limited by the role you give them. We do not sell your data, show ads, or track your location.\n\nYour control: you can export or back up everything at any time. You can delete all data on this device, and if you signed in you can delete your account, which permanently removes your sign-in and every business you own with all of its data (More → Data & privacy).\n\nCustomers\' personal data you enter (names, phone numbers) is your responsibility as the business owner; keep only what you need.\n\nContact: the support email shown in the store listing.'**
  String get privacyBody;

  /// No description provided for @termsBody.
  ///
  /// In en, this message translates to:
  /// **'BizPilot is a management tool. Reports, profit figures and purchasing or discount advice are estimates based on the data you enter and stated assumptions; they are not accounting, tax or legal advice and are not guaranteed.\n\nInvoices created in BizPilot are not Egyptian Tax Authority e-invoices or e-receipts. You remain responsible for your tax filings.\n\nBizPilot never sends orders, payments or messages on its own; every action is yours to approve.\n\nYou are responsible for the accuracy of the data you enter and for keeping backups while data is stored only on this device.\n\nThe service is provided as is during the pilot. Features and prices may change; you will be told in the app before paid plans start.'**
  String get termsBody;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
