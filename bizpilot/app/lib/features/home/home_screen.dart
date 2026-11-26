import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/reports.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final k = ref.watch(kpisProvider);
    final f = ref.watch(fmtProvider);
    final ledger = ref.watch(ledgerProvider).ledger;
    final preset = ref.watch(rangeProvider);
    if (k == null || ledger == null) return const SizedBox.shrink();

    final atRisk = k.lowStock.length + k.outOfStock.length;
    final tiles = <Widget>[
      KpiTile(
        title: l.kpiNetSales,
        value: f.money(k.netSales, compact: true),
        icon: Icons.trending_up,
        subtitle: k.targetProgress != null ? l.kpiTarget(f.pct(k.targetProgress, decimals: 0)) : l.invoicesCount(k.invoiceCount),
        subtitleTone: k.targetProgress == null
            ? Tone.neutral
            : (k.targetProgress! >= Decimal.one ? Tone.positive : Tone.warning),
        onTap: () => context.go('/sales'),
      ),
      KpiTile(
        title: l.kpiGrossProfit,
        value: f.money(k.grossProfit, compact: true),
        icon: Icons.show_chart,
        subtitle: l.kpiMargin(f.pct(k.grossMargin)),
        badge: k.costDataComplete ? null : StatusChip(label: l.partialCostData, tone: Tone.warning, icon: Icons.info_outline),
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiOperatingProfit,
        value: f.money(k.operatingProfit, compact: true),
        icon: Icons.account_balance_outlined,
        subtitle: l.basedOnRecordedExpenses,
        subtitleTone: k.operatingProfit < Decimal.zero ? Tone.danger : Tone.neutral,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiExpenses,
        value: f.money(k.expenses, compact: true),
        icon: Icons.receipt_outlined,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiCash,
        value: f.money(k.cashBalance, compact: true),
        icon: Icons.savings_outlined,
        subtitle: l.allAccounts,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiReceivables,
        value: f.money(k.receivables, compact: true),
        icon: Icons.call_received,
        subtitle: k.overdueReceivables > Decimal.zero ? l.overdueAmount(f.money(k.overdueReceivables, compact: true)) : null,
        subtitleTone: Tone.danger,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiPayables,
        value: f.money(k.payables, compact: true),
        icon: Icons.call_made,
        onTap: () => context.go('/inventory'),
      ),
      KpiTile(
        title: l.kpiInventoryValue,
        value: f.money(k.inventoryValue, compact: true),
        icon: Icons.inventory_2_outlined,
        subtitle: atRisk > 0 ? l.stockItemsAtRisk(atRisk) : null,
        subtitleTone: Tone.warning,
        onTap: () => context.go('/inventory'),
      ),
    ];

    final alerts = <(IconData, Tone, String, String)>[
      if (k.outOfStock.isNotEmpty) (Icons.remove_shopping_cart_outlined, Tone.danger, l.alertOutOfStock(k.outOfStock.length), '/advisor/purchase'),
      if (k.lowStock.isNotEmpty) (Icons.inventory_outlined, Tone.warning, l.alertLowStock(k.lowStock.length), '/advisor/purchase'),
      if (k.overdueCount > 0)
        (Icons.warning_amber_rounded, Tone.danger, l.alertOverdue(k.overdueCount, f.money(k.overdueReceivables, compact: true)), '/finance'),
      if (k.draftPos > 0) (Icons.assignment_late_outlined, Tone.info, l.alertDraftPos(k.draftPos), '/inventory'),
      if (k.draftInvoices > 0) (Icons.edit_note, Tone.info, l.alertDraftInvoices(k.draftInvoices), '/sales'),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(ledger.business.name, maxLines: 1, overflow: TextOverflow.ellipsis),
        actions: [
          Padding(
            padding: const EdgeInsetsDirectional.only(end: Tokens.space2),
            child: FilledButton.tonalIcon(
              onPressed: () => context.push('/advisor'),
              icon: const Icon(Icons.auto_awesome, size: 18),
              label: Text(l.aiPartner),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, Tokens.space6),
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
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
            ]),
          ),
          const SizedBox(height: Tokens.space3),
          LayoutBuilder(builder: (context, c) {
            final cols = c.maxWidth >= 900 ? 4 : (c.maxWidth >= 600 ? 3 : 2);
            return GridView(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: cols,
                mainAxisSpacing: Tokens.space3,
                crossAxisSpacing: Tokens.space3,
                // Taller only when the partial-cost warning badge is shown.
                mainAxisExtent: k.costDataComplete ? 108 : 136,
              ),
              children: tiles,
            );
          }),
          SectionHeader(l.quickActions),
          Wrap(spacing: Tokens.space2, runSpacing: Tokens.space2, children: [
            ActionChip(avatar: const Icon(Icons.add_shopping_cart, size: 18), label: Text(l.actionNewSale), onPressed: () => context.push('/sale/new')),
            ActionChip(avatar: const Icon(Icons.receipt_outlined, size: 18), label: Text(l.actionExpense), onPressed: () => context.push('/expense/new')),
            ActionChip(avatar: const Icon(Icons.payments_outlined, size: 18), label: Text(l.actionReceivePayment), onPressed: () => context.go('/sales')),
            ActionChip(avatar: const Icon(Icons.add_box_outlined, size: 18), label: Text(l.actionAddProduct), onPressed: () => context.push('/product/new')),
          ]),
          SectionHeader(l.alerts),
          Card(
            child: alerts.isEmpty
                ? Padding(
                    padding: const EdgeInsets.all(Tokens.space4),
                    child: Row(children: [
                      const Icon(Icons.check_circle_outline, color: Tokens.positive),
                      const SizedBox(width: Tokens.space2),
                      Expanded(child: Text(l.noAlerts)),
                    ]),
                  )
                : Column(children: [
                    for (final a in alerts)
                      ListTile(
                        leading: Icon(a.$1, color: a.$2.color(Theme.of(context).colorScheme)),
                        title: Text(a.$3),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => a.$4.startsWith('/advisor') ? context.push(a.$4) : context.go(a.$4),
                      ),
                  ]),
          ),
          SectionHeader(l.salesTrend),
          Card(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(Tokens.space3, Tokens.space4, Tokens.space3, Tokens.space3),
              child: _SalesTrend(k: k, f: f),
            ),
          ),
          SectionHeader(l.topProducts),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(Tokens.space4),
              child: k.topProducts.isEmpty
                  ? Text(l.noData)
                  : Column(children: [
                      for (final tp in k.topProducts)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Row(children: [
                              Expanded(child: Text(tp.$1.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
                              Text(f.money(tp.$2, compact: true), style: const TextStyle(fontWeight: FontWeight.w600)),
                            ]),
                            const SizedBox(height: 4),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: LinearProgressIndicator(
                                value: k.topProducts.first.$2 > Decimal.zero
                                    ? (tp.$2.toDouble() / k.topProducts.first.$2.toDouble()).clamp(0, 1)
                                    : 0,
                                minHeight: 8,
                              ),
                            ),
                          ]),
                        ),
                    ]),
            ),
          ),
          const SizedBox(height: Tokens.space4),
          Text(l.disclaimerManagement, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

class _SalesTrend extends StatelessWidget {
  const _SalesTrend({required this.k, required this.f});
  final Kpis k;
  final Fmt f;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final data = k.salesByDay;
    if (data.length < 2 || k.netSales <= Decimal.zero) {
      return SizedBox(height: 120, child: Center(child: Text(context.l10n.noData)));
    }
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final n = data.length;
    final spots = [
      for (var i = 0; i < n; i++)
        // Time flows in the reading direction (right-to-left in Arabic).
        FlSpot((rtl ? n - 1 - i : i).toDouble(), data[i].$2.toDouble()),
    ]..sort((a, b) => a.x.compareTo(b.x));
    final maxY = spots.map((s) => s.y).reduce((a, b) => a > b ? a : b);
    return Column(children: [
      SizedBox(
        height: 170,
        child: LineChart(LineChartData(
          minY: 0,
          maxY: maxY * 1.15,
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => FlLine(color: cs.outlineVariant.withValues(alpha: 0.4), strokeWidth: 1),
          ),
          borderData: FlBorderData(show: false),
          titlesData: const FlTitlesData(show: false),
          lineTouchData: LineTouchData(
            touchTooltipData: LineTouchTooltipData(
              getTooltipItems: (spots) => [
                for (final s in spots)
                  LineTooltipItem(
                    '${f.shortDate(data[rtl ? n - 1 - s.x.toInt() : s.x.toInt()].$1)}\n${f.money(Decimal.parse(s.y.toStringAsFixed(2)), compact: true)}',
                    TextStyle(color: cs.onInverseSurface, fontFamily: Tokens.fontFamily, fontSize: 12),
                  ),
              ],
            ),
          ),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              preventCurveOverShooting: true,
              color: cs.primary,
              barWidth: 3,
              dotData: FlDotData(show: n <= 8),
              belowBarData: BarAreaData(show: true, color: cs.primary.withValues(alpha: 0.10)),
            ),
          ],
        )),
      ),
      const SizedBox(height: Tokens.space2),
      Row(children: [
        Text(f.shortDate(data.first.$1), style: Theme.of(context).textTheme.labelSmall),
        const Spacer(),
        Text(f.shortDate(data.last.$1), style: Theme.of(context).textTheme.labelSmall),
      ]),
    ]);
  }
}
