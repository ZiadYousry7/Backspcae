import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:material_ui/material_ui.dart';

export '../core/format.dart';
export '../core/icons.dart';
export 'fx.dart';
export 'share_kit.dart';

import '../core/icons.dart';
import '../core/theme.dart';
import '../data/ledger.dart';
import '../data/models.dart';
import '../l10n/app_localizations.dart';
import 'fx.dart';
import '../state/providers.dart';
import '../cloud/cloud.dart';
import '../data/ops.dart';
import '../state/storage.dart';

extension L10nX on BuildContext {
  AppLocalizations get l10n => AppLocalizations.of(this);
}

/// Parses user input; accepts Eastern Arabic digits and the Arabic decimal mark.
Decimal? parseDecimal(String raw) {
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  final b = StringBuffer();
  for (final ch in raw.trim().split('')) {
    final i = eastern.indexOf(ch);
    if (i >= 0) {
      b.write(i);
    } else if (ch == '٫') {
      b.write('.');
    } else if (ch == ',' || ch == '٬' || ch == ' ') {
      continue;
    } else {
      b.write(ch);
    }
  }
  return Decimal.tryParse(b.toString());
}

String errorText(AppLocalizations l, Object e) {
  if (e is CloudException) {
    return switch (e.code) {
      'network' => l.errNetwork,
      'bad_code' => l.errBadCode,
      'forbidden' => l.errForbidden,
      'already_member' => l.errAlreadyMember,
      'rate_limited' => l.errTooMany,
      'bad_email' => l.errBadEmail,
      _ => l.errGeneric,
    };
  }
  if (e is! PostingException) return l.errGeneric;
  return switch (e.code) {
    'name_required' => l.errNameRequired,
    'invalid_amount' => l.errInvalidAmount,
    'invalid_discount' => l.errInvalidDiscount,
    'insufficient_stock' => l.errInsufficientStock(e.detail ?? ''),
    'invalid_state' => l.errInvalidState,
    'empty_invoice' => l.errEmptyInvoice,
    'nothing_to_pay' => l.errNothingToPay,
    'overpayment' => l.errOverpayment,
    'has_payments' => l.errHasPayments,
    'return_exceeds' => l.errReturnExceeds,
    'reason_required' => l.errReasonRequired,
    'account_required' => l.errAccountRequired,
    'supplier_required' => l.errSupplierRequired,
    'forbidden' => l.errForbidden,
    _ => l.errGeneric,
  };
}

void showMessage(BuildContext context, String message, {bool error = false}) {
  final cs = Theme.of(context).colorScheme;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(children: [
        Icon(error ? AppIcons.errorOutline : AppIcons.checkCircleOutline, color: cs.onInverseSurface),
        const SizedBox(width: Tokens.space2),
        Expanded(child: Text(message)),
      ]),
      behavior: SnackBarBehavior.floating,
    ));
}

/// Submits a user action (see [Op]) and reports success or the reason it
/// was refused. Returns true on success.
bool submitOp(BuildContext context, WidgetRef ref, Op op, {String? success}) =>
    submitOps(context, ref, [op], success: success);

bool submitOps(BuildContext context, WidgetRef ref, List<Op> ops, {String? success}) {
  try {
    ref.read(ledgerProvider.notifier).submitAll(ops);
    if (success != null) showSuccess(context, success);
    return true;
  } catch (e) {
    ref.read(storageProvider).logError('submit ${ops.map((o) => o.kind).join(',')}: $e');
    showMessage(context, errorText(context.l10n, e), error: true);
    return false;
  }
}

Future<bool> confirmDialog(BuildContext context, {required String title, required String message, String? action}) async {
  final l = context.l10n;
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
        FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(action ?? l.confirm)),
      ],
    ),
  );
  return ok ?? false;
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, required this.tone, this.icon});
  final String label;
  final Tone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = tone.color(Theme.of(context).colorScheme);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: c.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 14, color: c), const SizedBox(width: 4)],
        Flexible(
          child: Text(label, style: Theme.of(context).textTheme.labelSmall?.copyWith(color: c, fontWeight: FontWeight.w700)),
        ),
      ]),
    );
  }
}

class KpiTile extends StatelessWidget {
  const KpiTile({
    super.key,
    required this.title,
    required this.value,
    required this.icon,
    this.subtitle,
    this.subtitleTone = Tone.neutral,
    this.badge,
    this.onTap,
    this.tone = Tone.brand,
    this.amount,
    this.format,
  });
  final String title;
  final String value;
  final IconData icon;
  final String? subtitle;
  final Tone subtitleTone;
  final Widget? badge;
  final VoidCallback? onTap;

  /// Colour of the icon badge.
  final Tone tone;

  /// When set with [format], the value counts up on first show.
  final double? amount;
  final String Function(double)? format;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    final valueStyle = t.titleLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3);
    return SoftCard(
      onTap: onTap,
      padding: const EdgeInsets.all(Tokens.space3),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBadge(icon, color: tone.color(cs), size: 34),
          const SizedBox(width: 8),
          Expanded(
            child: Text(title,
                maxLines: 1, overflow: TextOverflow.ellipsis, style: t.labelMedium?.copyWith(color: cs.onSurfaceVariant)),
          ),
        ]),
        const Spacer(),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: AlignmentDirectional.centerStart,
          child: amount != null && format != null
              ? CountUp(value: amount!, format: format!, style: valueStyle)
              : Text(value, style: valueStyle),
        ),
        if (subtitle != null) ...[
          const SizedBox(height: 2),
          Text(subtitle!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: t.labelSmall?.copyWith(color: subtitleTone.color(cs), fontWeight: FontWeight.w600)),
        ],
        if (badge != null) ...[const SizedBox(height: 4), badge!],
      ]),
    );
  }
}

class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(4, Tokens.space5, 4, Tokens.space2),
        child: Row(children: [
          Container(
            width: 4,
            height: 18,
            decoration: BoxDecoration(gradient: Tokens.aiGradient, borderRadius: BorderRadius.circular(4)),
          ),
          const SizedBox(width: 8),
          Expanded(
              child: Text(title,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
          if (action != null)
            TextButton(
              onPressed: onAction,
              child: Text(action!, style: const TextStyle(fontWeight: FontWeight.w700, color: Tokens.teal)),
            ),
        ]),
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.message, this.action});
  final IconData icon;
  final String title;
  final String? message;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(Tokens.space6),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          IconBadge(icon, color: Tokens.teal, size: 72)
              .animate()
              .scale(begin: const Offset(0.6, 0.6), duration: Tokens.slow, curve: Curves.elasticOut)
              .fadeIn(),
          const SizedBox(height: Tokens.space4),
          Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium),
          if (message != null) ...[
            const SizedBox(height: Tokens.space2),
            Text(message!, textAlign: TextAlign.center, style: TextStyle(color: cs.onSurfaceVariant)),
          ],
          if (action != null) ...[const SizedBox(height: Tokens.space4), action!],
        ]),
      ),
    );
  }
}

/// "label ........ value" row used in totals and P&L.
class ValueRow extends StatelessWidget {
  const ValueRow(this.label, this.value, {super.key, this.bold = false, this.tone, this.indent = false});
  final String label;
  final String value;
  final bool bold;
  final Tone? tone;
  final bool indent;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme.bodyMedium!;
    final cs = Theme.of(context).colorScheme;
    final style = t.copyWith(
      fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
      color: tone?.color(cs),
    );
    return Padding(
      padding: EdgeInsetsDirectional.only(top: 4, bottom: 4, start: indent ? Tokens.space4 : 0),
      child: Row(children: [
        Expanded(child: Text(label, style: style)),
        Text(value, style: style),
      ]),
    );
  }
}

class DemoBanner extends ConsumerWidget {
  const DemoBanner({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ledger = ref.watch(ledgerProvider).ledger;
    if (ledger == null) return const SizedBox.shrink();
    final cs = Theme.of(context).colorScheme;
    final text = ledger.business.isDemo ? context.l10n.demoBanner : context.l10n.localModeNote;
    return Container(
      width: double.infinity,
      color: Tokens.warning.withValues(alpha: 0.14),
      padding: const EdgeInsets.symmetric(horizontal: Tokens.space4, vertical: 6),
      child: Row(children: [
        const Icon(AppIcons.scienceOutlined, size: 16, color: Tokens.warning),
        const SizedBox(width: 6),
        Expanded(
            child: Text(text,
                style: Theme.of(context).textTheme.labelSmall?.copyWith(color: cs.onSurface, fontWeight: FontWeight.w600))),
      ]),
    );
  }
}

/// Numeric text field (accepts Eastern digits too).
class NumberField extends StatelessWidget {
  const NumberField({
    super.key,
    required this.controller,
    required this.label,
    this.allowNegative = false,
    this.helper,
    this.onChanged,
    this.suffix,
  });
  final TextEditingController controller;
  final String label;
  final bool allowNegative;
  final String? helper;
  final ValueChanged<String>? onChanged;
  final String? suffix;

  @override
  Widget build(BuildContext context) => TextField(
        controller: controller,
        keyboardType: TextInputType.numberWithOptions(decimal: true, signed: allowNegative),
        inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩.,٫\-]'))],
        decoration: InputDecoration(labelText: label, helperText: helper, suffixText: suffix),
        onChanged: onChanged,
      );
}

/// Invoice status → label/tone/icon (colour is never the only signal).
(String, Tone, IconData) invoiceStatus(AppLocalizations l, SalesInvoice inv, DateTime now) {
  switch (inv.status) {
    case InvoiceStatus.draft:
      return (l.statusDraft, Tone.neutral, AppIcons.editNote);
    case InvoiceStatus.voided:
      return (l.statusVoided, Tone.neutral, AppIcons.block);
    case InvoiceStatus.confirmed:
      if (inv.isOverdue(now)) return (l.statusOverdue, Tone.danger, AppIcons.warningAmberRounded);
      if (inv.balance <= Decimal.zero) return (l.statusPaid, Tone.positive, AppIcons.checkCircle);
      if (inv.paid > Decimal.zero) return (l.statusPartial, Tone.warning, AppIcons.timelapse);
      return (l.statusUnpaid, Tone.info, AppIcons.schedule);
  }
}

String methodLabel(AppLocalizations l, PayMethod m) => switch (m) {
      PayMethod.cash => l.methodCash,
      PayMethod.bank => l.methodBank,
      PayMethod.wallet => l.methodWallet,
      PayMethod.card => l.methodCard,
      PayMethod.other => l.methodOther,
    };

String expenseCategoryLabel(AppLocalizations l, String key) => switch (key) {
      'rent' => l.catRent,
      'salaries' => l.catSalaries,
      'fuel' => l.catFuel,
      'utilities' => l.catUtilities,
      'marketing' => l.catMarketing,
      _ => l.catOther,
    };

const expenseCategories = ['rent', 'salaries', 'fuel', 'utilities', 'marketing', 'other'];

IconData accountIcon(AccountKind k) => switch (k) {
      AccountKind.cash => AppIcons.paymentsOutlined,
      AccountKind.bank => AppIcons.accountBalanceOutlined,
      AccountKind.wallet => AppIcons.phoneIphone,
    };
