import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../data/ops.dart';

/// Records a customer payment against one invoice ([invoiceId]) or a
/// customer's open invoices oldest-first ([customerId]).
Future<void> showPaymentSheet(BuildContext context, WidgetRef ref,
    {String? invoiceId, String? customerId, required Decimal openBalance}) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (c) => _PaymentSheet(invoiceId: invoiceId, customerId: customerId, openBalance: openBalance),
  );
}

class _PaymentSheet extends ConsumerStatefulWidget {
  const _PaymentSheet({this.invoiceId, this.customerId, required this.openBalance});
  final String? invoiceId;
  final String? customerId;
  final Decimal openBalance;
  @override
  ConsumerState<_PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends ConsumerState<_PaymentSheet> {
  late final TextEditingController _amount = TextEditingController(text: widget.openBalance.toString());
  PayMethod _method = PayMethod.cash;
  String? _accountId;
  late DateTime _date = ref.read(clockProvider)();

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    _accountId ??= ledger.accounts.keys.first;
    return Padding(
      padding: EdgeInsets.fromLTRB(
          Tokens.space4, 0, Tokens.space4, MediaQuery.of(context).viewInsets.bottom + Tokens.space5),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(l.recordPayment, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: Tokens.space2),
        ValueRow(l.balance, f.money(widget.openBalance), bold: true),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _amount, label: l.amount, suffix: f.currencyLabel),
        const SizedBox(height: Tokens.space3),
        DateField(value: _date, format: f.date, onChanged: (d) => setState(() => _date = pickedDay(d, ref.read(clockProvider)()))),
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<PayMethod>(
          initialValue: _method,
          decoration: InputDecoration(labelText: l.method),
          items: [for (final m in PayMethod.values) DropdownMenuItem(value: m, child: Text(methodLabel(l, m)))],
          onChanged: (v) => setState(() => _method = v ?? _method),
        ),
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<String>(
          initialValue: _accountId,
          isExpanded: true,
          decoration: InputDecoration(labelText: l.account),
          items: [
            for (final a in ledger.accounts.values)
              DropdownMenuItem(value: a.id, child: Row(children: [Icon(accountIcon(a.kind), size: 18), const SizedBox(width: 8), Text(a.name)])),
          ],
          onChanged: (v) => setState(() => _accountId = v),
        ),
        const SizedBox(height: Tokens.space4),
        FilledButton(
          onPressed: () {
            final amount = parseDecimal(_amount.text);
            if (amount == null) {
              showMessage(context, l.errInvalidAmount, error: true);
              return;
            }
            final ok = submitOp(
              context,
              ref,
              Op.paymentReceive(
                amount: amount,
                accountId: _accountId!,
                method: _method,
                invoiceId: widget.invoiceId,
                customerId: widget.customerId,
                date: _date,
              ),
              success: l.msgPaymentRecorded,
            );
            if (ok) Navigator.pop(context);
          },
          child: Text(l.recordPayment),
        ),
      ]),
    );
  }
}
