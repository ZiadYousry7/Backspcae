import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/reports.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class FinanceScreen extends ConsumerWidget {
  const FinanceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final k = ref.watch(kpisProvider)!;
    final f = ref.watch(fmtProvider);
    final preset = ref.watch(rangeProvider);
    final now = ref.watch(clockProvider)();
    final aging = receivablesAging(ledger, now);
    final payablePos = ledger.purchaseOrders.values
        .where((p) => p.status == PoStatus.received && p.payable > Decimal.zero)
        .toList();
    final recentExpenses = ledger.expenses.where((e) => k.range.contains(e.date)).toList()
      ..sort((a, b) => b.date.compareTo(a.date));

    return Scaffold(
      appBar: AppBar(title: Text(l.navFinance)),
      floatingActionButton: Padding(
        // Lifted above the floating navigation bar.
        padding: const EdgeInsets.only(bottom: 92),
        child: FloatingActionButton.extended(
          onPressed: () => context.push('/expense/new'),
          icon: const Icon(AppIcons.add),
          label: Text(l.recordExpense),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, 96),
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final p in RangePreset.values)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: Tokens.space2),
                    child: ChoiceChip(
                      label: Text(switch (p) {
                        RangePreset.today => l.rangeToday,
                        RangePreset.last7 => l.rangeLast7,
                        RangePreset.thisMonth => l.rangeThisMonth,
                        RangePreset.lastMonth => l.rangeLastMonth,
                      }),
                      selected: p == preset,
                      onSelected: (_) => ref.read(rangeProvider.notifier).set(p),
                    ),
                  ),
              ],
            ),
          ),
          SectionHeader(l.accounts),
          Card(
            child: Column(
              children: [
                for (final a in ledger.accounts.values)
                  ListTile(
                    leading: Icon(accountIcon(a.kind)),
                    title: Text(a.name),
                    trailing: Text(
                      f.money(ledger.accountBalance(a.id)),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                const Divider(height: 1),
                ListTile(
                  title: Text(l.total, style: const TextStyle(fontWeight: FontWeight.w700)),
                  trailing: Text(f.money(ledger.cashTotal), style: const TextStyle(fontWeight: FontWeight.w800)),
                ),
              ],
            ),
          ),
          SectionHeader(l.profitAndLoss),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(Tokens.space4),
              child: Column(
                children: [
                  ValueRow(l.grossSales, f.money(k.grossSales)),
                  ValueRow(l.discounts, '− ${f.money(k.discounts)}', indent: true),
                  ValueRow(l.returnsLabel, '− ${f.money(k.returns)}', indent: true),
                  ValueRow(l.netSales, f.money(k.netSales), bold: true),
                  ValueRow(l.cogs, '− ${f.money(k.cogs)}', indent: true),
                  ValueRow('${l.grossProfit} (${f.pct(k.grossMargin)})', f.money(k.grossProfit), bold: true),
                  ValueRow(l.inventoryLosses, '− ${f.money(k.inventoryLosses)}', indent: true),
                  ValueRow(l.operatingExpenses, '− ${f.money(k.expenses)}', indent: true),
                  const Divider(),
                  ValueRow(
                    l.operatingProfit,
                    f.money(k.operatingProfit),
                    bold: true,
                    tone: k.operatingProfit < Decimal.zero ? Tone.danger : Tone.positive,
                  ),
                  const SizedBox(height: Tokens.space2),
                  Wrap(
                    spacing: Tokens.space2,
                    runSpacing: 4,
                    children: [
                      if (!k.costDataComplete)
                        StatusChip(label: l.partialCostData, tone: Tone.warning, icon: AppIcons.infoOutline),
                      StatusChip(label: l.basedOnRecordedExpenses, tone: Tone.info, icon: AppIcons.infoOutline),
                    ],
                  ),
                  const SizedBox(height: Tokens.space2),
                  ValueRow(l.collections, f.money(k.collections)),
                ],
              ),
            ),
          ),
          SectionHeader(l.receivablesAging),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(Tokens.space4),
              child: Column(
                children: [
                  for (final b in AgingBucket.values)
                    ValueRow(
                      switch (b) {
                        AgingBucket.current => l.agingCurrent,
                        AgingBucket.d1to30 => l.aging1to30,
                        AgingBucket.d31to60 => l.aging31to60,
                        AgingBucket.d61to90 => l.aging61to90,
                        AgingBucket.over90 => l.aging90,
                      },
                      f.money(aging[b]!),
                      tone: b == AgingBucket.current ? null : (aging[b]! > Decimal.zero ? Tone.danger : null),
                    ),
                  const Divider(),
                  ValueRow(l.total, f.money(k.receivables), bold: true),
                ],
              ),
            ),
          ),
          SectionHeader(l.payablesTitle),
          Card(
            child: payablePos.isEmpty
                ? Padding(padding: const EdgeInsets.all(Tokens.space4), child: Text(l.noData))
                : Column(
                    children: [
                      for (final po in payablePos)
                        ListTile(
                          title: Text(ledger.suppliers[po.supplierId]?.name ?? ''),
                          subtitle: Text('${po.number} · ${f.date(po.receivedDate ?? po.date)}'),
                          trailing: Text(f.money(po.payable), style: const TextStyle(fontWeight: FontWeight.w700)),
                          onTap: () => context.push('/po/${po.id}'),
                        ),
                    ],
                  ),
          ),
          SectionHeader(l.expensesLabel),
          Card(
            child: recentExpenses.isEmpty
                ? Padding(padding: const EdgeInsets.all(Tokens.space4), child: Text(l.noData))
                : Column(
                    children: [
                      for (final e in recentExpenses.take(20))
                        ListTile(
                          dense: true,
                          leading: const Icon(AppIcons.receiptOutlined),
                          title: Text(expenseCategoryLabel(l, e.category)),
                          subtitle: Text([f.date(e.date), if (e.note.isNotEmpty) e.note].join(' · ')),
                          trailing: Text(f.money(e.amount), style: const TextStyle(fontWeight: FontWeight.w600)),
                        ),
                    ],
                  ),
          ),
          const SizedBox(height: Tokens.space4),
          Text(l.disclaimerManagement, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}
