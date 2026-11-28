import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import 'payment_sheet.dart';
import '../../data/ops.dart';

class CustomerDetailScreen extends ConsumerWidget {
  const CustomerDetailScreen({super.key, required this.customerId});
  final String customerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final now = ref.watch(clockProvider)();
    final c = ledger.customers[customerId];
    if (c == null) return Scaffold(appBar: AppBar());
    final open = ledger.openInvoicesFor(customerId);
    final balance = ledger.customerBalance(customerId);
    final history = ledger.invoices.values.where((i) => i.customerId == customerId).toList()
      ..sort((a, b) => b.date.compareTo(a.date));
    return Scaffold(
      appBar: AppBar(title: Text(c.name), actions: [
        IconButton(tooltip: l.editCustomer, icon: const Icon(AppIcons.pencil), onPressed: () => _edit(context, ref, c)),
      ]),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/sale/new?customer=${c.id}'),
        icon: const Icon(AppIcons.addShoppingCart),
        label: Text(l.newSale),
      ),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.customerBalance, style: Theme.of(context).textTheme.labelLarge),
              Text(f.money(balance), style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text('${l.phone}: ${c.phone} · ${l.termsDays}: ${f.number(c.termsDays)}'),
              if (balance > Decimal.zero) ...[
                const SizedBox(height: Tokens.space3),
                FilledButton.icon(
                  icon: const Icon(AppIcons.paymentsOutlined),
                  label: Text(l.recordPayment),
                  onPressed: () => showPaymentSheet(context, ref, customerId: c.id, openBalance: balance),
                ),
              ],
            ]),
          ),
        ),
        SectionHeader('${l.openInvoices} (${f.number(open.length)})'),
        Card(
          child: Column(children: [
            for (final inv in history.take(30))
              Builder(builder: (context) {
                final st = invoiceStatus(l, inv, now);
                return ListTile(
                  title: Text(inv.number ?? l.draftInvoice),
                  subtitle: Text(f.date(inv.date)),
                  trailing: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(f.money(inv.isOpen ? inv.balance : inv.total), style: const TextStyle(fontWeight: FontWeight.w600)),
                      StatusChip(label: st.$1, tone: st.$2, icon: st.$3),
                    ],
                  ),
                  onTap: () => context.push('/invoice/${inv.id}'),
                );
              }),
          ]),
        ),
        const SizedBox(height: 80),
      ]),
    );
  }

  Future<void> _edit(BuildContext context, WidgetRef ref, Customer c) async {
    final l = context.l10n;
    final name = TextEditingController(text: c.name);
    final phone = TextEditingController(text: c.phone);
    final terms = TextEditingController(text: '${c.termsDays}');
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(l.editCustomer),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: name, decoration: InputDecoration(labelText: l.customer)),
            const SizedBox(height: Tokens.space2),
            TextField(controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: l.phone)),
            const SizedBox(height: Tokens.space2),
            NumberField(controller: terms, label: l.termsDays),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(d, true), child: Text(l.save)),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final days = parseDecimal(terms.text)?.toBigInt().toInt() ?? c.termsDays;
    submitOp(context, ref, Op.customerUpdate(c.id, name: name.text, phone: phone.text, termsDays: days), success: l.msgSaved);
  }
}
