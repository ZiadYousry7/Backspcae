import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../data/ops.dart';

class ExpenseEditorScreen extends ConsumerStatefulWidget {
  const ExpenseEditorScreen({super.key});
  @override
  ConsumerState<ExpenseEditorScreen> createState() => _ExpenseEditorScreenState();
}

class _ExpenseEditorScreenState extends ConsumerState<ExpenseEditorScreen> {
  final _amount = TextEditingController();
  final _note = TextEditingController();
  String _category = 'other';
  String? _accountId;
  late DateTime _date = ref.read(clockProvider)();

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    _accountId ??= ledger.accounts.keys.first;
    return Scaffold(
      appBar: AppBar(title: Text(l.recordExpense)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        NumberField(controller: _amount, label: l.amount, suffix: f.currencyLabel),
        const SizedBox(height: Tokens.space3),
        DateField(value: _date, format: f.date, onChanged: (d) => setState(() => _date = pickedDay(d, ref.read(clockProvider)()))),
        const SizedBox(height: Tokens.space3),
        Wrap(spacing: Tokens.space2, runSpacing: Tokens.space2, children: [
          for (final c in expenseCategories)
            ChoiceChip(
              label: Text(expenseCategoryLabel(l, c)),
              selected: _category == c,
              onSelected: (_) => setState(() => _category = c),
            ),
        ]),
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<String>(
          initialValue: _accountId,
          isExpanded: true,
          decoration: InputDecoration(labelText: l.account),
          items: [
            for (final a in ledger.accounts.values)
              DropdownMenuItem(
                value: a.id,
                child: Text('${a.name} · ${f.money(ledger.accountBalance(a.id), compact: true)}', overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => setState(() => _accountId = v),
        ),
        const SizedBox(height: Tokens.space3),
        TextField(controller: _note, decoration: InputDecoration(labelText: '${l.note} (${l.optional})')),
        const SizedBox(height: Tokens.space5),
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
              Op.expenseRecord(
                category: _category,
                amount: amount,
                accountId: _accountId!,
                date: _date,
                note: _note.text.trim(),
              ),
              success: l.msgSaved,
            );
            if (ok) context.canPop() ? context.pop() : context.go('/home');
          },
          child: Text(l.save),
        ),
      ]),
    );
  }
}
