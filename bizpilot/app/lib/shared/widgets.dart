import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

export '../core/format.dart';

import '../core/theme.dart';
import '../data/ledger.dart';
import '../data/models.dart';
import '../l10n/app_localizations.dart';
import '../state/providers.dart';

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
    _ => l.errGeneric,
  };
}

void showMessage(BuildContext context, String message, {bool error = false}) {
  final cs = Theme.of(context).colorScheme;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(children: [
        Icon(error ? Icons.error_outline : Icons.check_circle_outline, color: cs.onInverseSurface),
        const SizedBox(width: Tokens.space2),
        Expanded(child: Text(message)),
      ]),
      behavior: SnackBarBehavior.floating,
    ));
}

/// Runs a posting action and reports success/failure. Returns true on success.
bool runPosting(BuildContext context, WidgetRef ref, void Function(Ledger l) action, {String? success}) {
  try {
    ref.read(ledgerProvider.notifier).run(action);
    if (success != null) showMessage(context, success);
    return true;
  } catch (e) {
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
  });
  final String title;
  final String value;
  final IconData icon;
  final String? subtitle;
  final Tone subtitleTone;
  final Widget? badge;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(Tokens.space3),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(icon, size: 18, color: cs.primary),
              const SizedBox(width: 6),
              Expanded(
                child: Text(title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: t.labelMedium?.copyWith(color: cs.onSurfaceVariant)),
              ),
            ]),
            const SizedBox(height: Tokens.space2),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: AlignmentDirectional.centerStart,
              child: Text(value, style: t.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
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
        ),
      ),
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
        padding: const EdgeInsetsDirectional.fromSTEB(4, Tokens.space4, 4, Tokens.space2),
        child: Row(children: [
          Expanded(
              child: Text(title,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
          if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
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
          Icon(icon, size: 48, color: cs.outline),
          const SizedBox(height: Tokens.space3),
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
        const Icon(Icons.science_outlined, size: 16, color: Tokens.warning),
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
      return (l.statusDraft, Tone.neutral, Icons.edit_note);
    case InvoiceStatus.voided:
      return (l.statusVoided, Tone.neutral, Icons.block);
    case InvoiceStatus.confirmed:
      if (inv.isOverdue(now)) return (l.statusOverdue, Tone.danger, Icons.warning_amber_rounded);
      if (inv.balance <= Decimal.zero) return (l.statusPaid, Tone.positive, Icons.check_circle);
      if (inv.paid > Decimal.zero) return (l.statusPartial, Tone.warning, Icons.timelapse);
      return (l.statusUnpaid, Tone.info, Icons.schedule);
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
      AccountKind.cash => Icons.payments_outlined,
      AccountKind.bank => Icons.account_balance_outlined,
      AccountKind.wallet => Icons.phone_iphone,
    };
