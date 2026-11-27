import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../state/providers.dart';

/// Locale-aware formatting. Arabic UI can use Western (default) or Eastern
/// Arabic digits (setting). Money is displayed with the business currency.
class Fmt {
  Fmt({required this.arabic, required this.easternDigits, required this.currency});

  final bool arabic;
  final bool easternDigits;
  final String currency;

  String get _numLocale => easternDigits ? 'ar_EG' : 'en_US';
  String get _dateLocale => arabic ? (easternDigits ? 'ar_EG' : 'ar') : 'en';

  String get currencyLabel => arabic && currency == 'EGP' ? 'ج.م' : currency;

  String number(num v, {int decimals = 0}) {
    final f = NumberFormat.decimalPatternDigits(locale: _numLocale, decimalDigits: decimals);
    return f.format(v);
  }

  String decimal(Decimal v, {int decimals = 2}) => number(v.toDouble(), decimals: decimals);

  /// Money with currency label, e.g. "EGP 12,345.50" / "12,345.50 ج.م".
  String money(Decimal v, {bool compact = false, bool cents = true}) =>
      moneyOf(v.toDouble(), compact: compact, cents: cents);

  /// Same as [money] for animated (double) values.
  String moneyOf(double value, {bool compact = false, bool cents = true}) {
    String n;
    if (compact && value.abs() >= 10000) {
      n = NumberFormat.compact(locale: _numLocale).format(value);
    } else {
      n = number(value, decimals: cents ? 2 : 0);
    }
    return arabic ? '$n $currencyLabel' : '$currencyLabel $n';
  }

  /// Quantity without trailing zeros.
  String qty(Decimal v) {
    final isInt = v == v.truncate();
    return number(v.toDouble(), decimals: isInt ? 0 : 2);
  }

  /// Fraction → percent; null → "—".
  String pct(Decimal? fraction, {int decimals = 1}) {
    if (fraction == null) return '—';
    return '${number(fraction.toDouble() * 100, decimals: decimals)}%';
  }

  String pctD(double? fraction, {int decimals = 0}) =>
      fraction == null ? '—' : '${number(fraction * 100, decimals: decimals)}%';

  String date(DateTime d) => _digits(DateFormat.yMMMd(_dateLocale).format(d));
  String shortDate(DateTime d) => _digits(DateFormat.MMMd(_dateLocale).format(d));
  String dayLabel(DateTime d) => _digits(DateFormat.d(_dateLocale).format(d));

  /// Arabic dates use Eastern digits by default; keep them consistent with
  /// money and quantities (Western unless the Eastern-digits setting is on).
  String _digits(String s) => easternDigits
      ? s
      : s.replaceAllMapped(RegExp('[\u0660-\u0669]'), (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0x0660 + 0x30));
}

final fmtProvider = Provider<Fmt>((ref) {
  final s = ref.watch(settingsProvider);
  final currency = ref.watch(ledgerProvider).ledger?.business.currency ?? 'EGP';
  return Fmt(arabic: s.isArabic, easternDigits: s.easternDigits, currency: currency);
});
