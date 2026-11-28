import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import 'payment_sheet.dart';
import '../../data/ops.dart';

enum _Filter { all, drafts, unpaid, paid }

class SalesScreen extends ConsumerStatefulWidget {
  const SalesScreen({super.key});
  @override
  ConsumerState<SalesScreen> createState() => _SalesScreenState();
}

class _SalesScreenState extends ConsumerState<SalesScreen> {
  _Filter _filter = _Filter.all;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.navSales),
          bottom: TabBar(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            tabs: [
              Tab(text: l.invoices),
              Tab(text: l.customers),
            ],
          ),
        ),
        floatingActionButton: Padding(
          // Lifted above the floating navigation bar.
          padding: const EdgeInsets.only(bottom: 92),
          child: FloatingActionButton.extended(
            onPressed: () => context.push('/sale/new'),
            icon: const Icon(AppIcons.add),
            label: Text(l.newSale),
          ),
        ),
        body: TabBarView(children: [_invoices(context), const _CustomersList()]),
      ),
    );
  }

  Widget _invoices(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final now = ref.watch(clockProvider)();
    var list = ledger.invoices.values.toList()
      ..sort((a, b) {
        final c = b.date.compareTo(a.date);
        return c != 0 ? c : b.id.compareTo(a.id);
      });
    list = switch (_filter) {
      _Filter.all => list,
      _Filter.drafts => list.where((i) => i.status == InvoiceStatus.draft).toList(),
      _Filter.unpaid => list.where((i) => i.isOpen).toList(),
      _Filter.paid => list.where((i) => i.status == InvoiceStatus.confirmed && i.balance <= Decimal.zero).toList(),
    };
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, Tokens.space2),
          child: Row(
            children: [
              for (final fl in _Filter.values)
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: Tokens.space2),
                  child: ChoiceChip(
                    label: Text(switch (fl) {
                      _Filter.all => l.all,
                      _Filter.drafts => l.filterDrafts,
                      _Filter.unpaid => l.filterUnpaid,
                      _Filter.paid => l.filterPaid,
                    }),
                    selected: _filter == fl,
                    onSelected: (_) => setState(() => _filter = fl),
                  ),
                ),
            ],
          ),
        ),
        if (list.any((i) => i.isOpen))
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(AppIcons.arrowLeft, size: 14, color: Tokens.faint),
                const SizedBox(width: 6),
                Text(l.swipeToPay, style: const TextStyle(color: Tokens.faint, fontSize: 11)),
              ],
            ),
          ),
        Expanded(
          child: list.isEmpty
              ? EmptyState(icon: AppIcons.receiptLongOutlined, title: l.noInvoices, message: l.noInvoicesHint)
              : ListView.separated(
                  padding: const EdgeInsets.only(bottom: 96),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16),
                  itemBuilder: (context, i) {
                    final inv = list[i];
                    final st = invoiceStatus(l, inv, now);
                    final name = inv.customerId == null ? l.walkIn : ledger.customers[inv.customerId]?.name ?? '';
                    final amount = inv.status == InvoiceStatus.draft
                        ? ledger.previewTotals(inv.lines, inv.invoiceDiscount).total
                        : inv.total;
                    final tile = ListTile(
                      onTap: () => context.push('/invoice/${inv.id}'),
                      leading: IconBadge(st.$3, color: st.$2.color(Theme.of(context).colorScheme)),
                      title: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis),
                      subtitle: Text('${inv.number ?? l.draftInvoice} · ${f.date(inv.date)}'),
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(f.money(amount), style: const TextStyle(fontWeight: FontWeight.w700)),
                          const SizedBox(height: 4),
                          StatusChip(label: st.$1, tone: st.$2, icon: st.$3),
                        ],
                      ),
                    ).enter(i);
                    if (!inv.isOpen) return tile;
                    return Dismissible(
                      key: ValueKey('pay${inv.id}'),
                      direction: DismissDirection.endToStart,
                      confirmDismiss: (_) async {
                        HapticFeedback.mediumImpact();
                        await showPaymentSheet(context, ref, invoiceId: inv.id, openBalance: inv.balance);
                        return false;
                      },
                      background: Container(
                        margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        decoration: BoxDecoration(
                          gradient: Tokens.heroGradient,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        alignment: AlignmentDirectional.centerEnd,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(AppIcons.money, color: Colors.white),
                            const SizedBox(width: 8),
                            Text(
                              l.recordPayment,
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800),
                            ),
                          ],
                        ),
                      ),
                      child: tile,
                    );
                  },
                ),
        ),
      ],
    );
  }
}

class _CustomersList extends ConsumerWidget {
  const _CustomersList();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final customers = ledger.customers.values.toList()
      ..sort((a, b) => ledger.customerBalance(b.id).compareTo(ledger.customerBalance(a.id)));
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(Tokens.space3),
          child: Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton.icon(
              onPressed: () => _addCustomer(context, ref),
              icon: const Icon(AppIcons.personAddAlt),
              label: Text(l.addCustomer),
            ),
          ),
        ),
        Expanded(
          child: customers.isEmpty
              ? EmptyState(icon: AppIcons.peopleOutline, title: l.noCustomers)
              : ListView.separated(
                  padding: const EdgeInsets.only(bottom: 96),
                  itemCount: customers.length,
                  separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16),
                  itemBuilder: (context, i) {
                    final c = customers[i];
                    final bal = ledger.customerBalance(c.id);
                    final overdue = ledger.openInvoicesFor(c.id).any((inv) => inv.isOverdue(DateTime.now()));
                    return ListTile(
                      leading: CircleAvatar(
                        backgroundColor: [
                          Tokens.teal,
                          Tokens.sky,
                          Tokens.gold,
                          Tokens.positive,
                        ][i % 4].withValues(alpha: 0.15),
                        child: Text(
                          c.name.characters.first,
                          style: TextStyle(
                            color: [Tokens.teal, Tokens.sky, Tokens.gold, Tokens.positive][i % 4],
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      title: Text(c.name),
                      subtitle: Text(c.phone),
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(f.money(bal), style: const TextStyle(fontWeight: FontWeight.w700)),
                          if (overdue)
                            StatusChip(label: l.statusOverdue, tone: Tone.danger, icon: AppIcons.warningAmberRounded),
                        ],
                      ),
                      onTap: () => context.push('/customer/${c.id}'),
                    ).enter(i);
                  },
                ),
        ),
      ],
    );
  }

  Future<void> _addCustomer(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final name = TextEditingController();
    final phone = TextEditingController();
    final terms = TextEditingController(text: '14');
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.addCustomer),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: name,
              decoration: InputDecoration(labelText: l.customer),
            ),
            const SizedBox(height: Tokens.space2),
            TextField(
              controller: phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: l.phone),
            ),
            const SizedBox(height: Tokens.space2),
            NumberField(controller: terms, label: l.termsDays),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.save)),
        ],
      ),
    );
    if (ok == true && context.mounted) {
      submitOp(
        context,
        ref,
        Op.customerAdd(name.text, phone: phone.text, termsDays: parseDecimal(terms.text)?.toBigInt().toInt() ?? 14),
        success: l.msgSaved,
      );
    }
  }
}
