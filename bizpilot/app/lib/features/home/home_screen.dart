import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/reports.dart';
import '../../l10n/app_localizations.dart';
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
    if (k == null || ledger == null) return const SizedBox.shrink();
    final advice = ref.watch(advisorProvider).where((i) => i.result.shouldOrder).toList();
    final adviceValue = sumDecimals(advice.map((i) => i.result.orderValue ?? Decimal.zero));
    final atRisk = k.lowStock.length + k.outOfStock.length;
    String compact(double v) => f.moneyOf(v, compact: true);

    final tiles = <KpiTile>[
      KpiTile(
        title: l.kpiGrossProfit,
        value: f.money(k.grossProfit, compact: true),
        amount: k.grossProfit.toDouble(),
        format: compact,
        icon: AppIcons.chartLineUp,
        tone: Tone.positive,
        subtitle: l.kpiMargin(f.pct(k.grossMargin)),
        badge: k.costDataComplete ? null : StatusChip(label: l.partialCostData, tone: Tone.warning, icon: AppIcons.infoOutline),
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiOperatingProfit,
        value: f.money(k.operatingProfit, compact: true),
        amount: k.operatingProfit.toDouble(),
        format: compact,
        icon: AppIcons.coins,
        tone: Tone.brand,
        subtitle: l.basedOnRecordedExpenses,
        subtitleTone: k.operatingProfit < Decimal.zero ? Tone.danger : Tone.neutral,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiCash,
        value: f.money(k.cashBalance, compact: true),
        amount: k.cashBalance.toDouble(),
        format: compact,
        icon: AppIcons.wallet,
        tone: Tone.info,
        subtitle: l.allAccounts,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiReceivables,
        value: f.money(k.receivables, compact: true),
        amount: k.receivables.toDouble(),
        format: compact,
        icon: AppIcons.handCoins,
        tone: Tone.warning,
        subtitle: k.overdueReceivables > Decimal.zero ? l.overdueAmount(f.money(k.overdueReceivables, compact: true)) : null,
        subtitleTone: Tone.danger,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiExpenses,
        value: f.money(k.expenses, compact: true),
        amount: k.expenses.toDouble(),
        format: compact,
        icon: AppIcons.receiptOutlined,
        tone: Tone.danger,
        onTap: () => context.go('/finance'),
      ),
      KpiTile(
        title: l.kpiPayables,
        value: f.money(k.payables, compact: true),
        amount: k.payables.toDouble(),
        format: compact,
        icon: AppIcons.truck,
        tone: Tone.neutral,
        onTap: () => context.go('/inventory'),
      ),
      KpiTile(
        title: l.kpiInventoryValue,
        value: f.money(k.inventoryValue, compact: true),
        amount: k.inventoryValue.toDouble(),
        format: compact,
        icon: AppIcons.package,
        tone: Tone.brand,
        subtitle: atRisk > 0 ? l.stockItemsAtRisk(atRisk) : null,
        subtitleTone: Tone.warning,
        onTap: () => context.go('/inventory'),
      ),
      KpiTile(
        title: l.collections,
        value: f.money(k.collections, compact: true),
        amount: k.collections.toDouble(),
        format: compact,
        icon: AppIcons.money,
        tone: Tone.positive,
        subtitle: l.invoicesCount(k.invoiceCount),
        onTap: () => context.go('/sales'),
      ),
    ];

    final alerts = <(IconData, Tone, String, String)>[
      if (k.outOfStock.isNotEmpty) (AppIcons.prohibit, Tone.danger, l.alertOutOfStock(k.outOfStock.length), '/advisor/purchase'),
      if (k.lowStock.isNotEmpty) (AppIcons.trendingDown, Tone.warning, l.alertLowStock(k.lowStock.length), '/advisor/purchase'),
      if (k.overdueCount > 0)
        (AppIcons.warningAmberRounded, Tone.danger, l.alertOverdue(k.overdueCount, f.money(k.overdueReceivables, compact: true)), '/finance'),
      if (k.draftPos > 0) (AppIcons.clipboardText, Tone.info, l.alertDraftPos(k.draftPos), '/inventory'),
      if (k.draftInvoices > 0) (AppIcons.editNote, Tone.info, l.alertDraftInvoices(k.draftInvoices), '/sales'),
    ];

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: Column(children: [
            _Hero(k: k, f: f, businessName: ledger.business.name, isDemo: ledger.business.isDemo),
            // Same sliver as the hero, so the card paints over the hero's edge.
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Tokens.space4),
              child: Transform.translate(offset: const Offset(0, -34), child: const _QuickActions().enter(1, dy: 0.2)),
            ),
          ]),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, 120),
          sliver: SliverList.list(children: [
            Transform.translate(
              offset: const Offset(0, -18),
              child: _InsightCard(count: advice.length, value: f.money(adviceValue, compact: true)).enter(2),
            ),
            SectionHeader(_rangeLabel(l, ref.watch(rangeProvider))),
            LayoutBuilder(builder: (context, c) {
              final cols = c.maxWidth >= 900 ? 4 : (c.maxWidth >= 600 ? 3 : 2);
              return GridView(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                padding: EdgeInsets.zero,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: cols,
                  mainAxisSpacing: Tokens.space3,
                  crossAxisSpacing: Tokens.space3,
                  mainAxisExtent: k.costDataComplete ? 124 : 150,
                ),
                children: [for (var i = 0; i < tiles.length; i++) tiles[i].enter(i + 3)],
              );
            }),
            SectionHeader(l.alerts),
            SoftCard(
              padding: const EdgeInsets.symmetric(vertical: Tokens.space2),
              child: alerts.isEmpty
                  ? ListTile(
                      leading: const IconBadge(AppIcons.checkCircle, color: Tokens.positive),
                      title: Text(l.noAlerts),
                    )
                  : Column(children: [
                      for (var i = 0; i < alerts.length; i++)
                        ListTile(
                          leading: IconBadge(alerts[i].$1, color: alerts[i].$2.color(Theme.of(context).colorScheme)),
                          title: Text(alerts[i].$3, style: const TextStyle(fontWeight: FontWeight.w600)),
                          trailing: const Icon(AppIcons.chevronRight, size: 18),
                          onTap: () => alerts[i].$4.startsWith('/advisor') ? context.push(alerts[i].$4) : context.go(alerts[i].$4),
                        ).enter(i, dy: 0.15),
                    ]),
            ),
            SectionHeader(l.salesTrend),
            SoftCard(
              padding: const EdgeInsets.fromLTRB(Tokens.space3, Tokens.space4, Tokens.space3, Tokens.space3),
              child: _SalesTrend(k: k, f: f),
            ),
            SectionHeader(l.topProducts),
            SoftCard(child: _TopProducts(k: k, f: f)),
            const SizedBox(height: Tokens.space4),
            Text(l.disclaimerManagement, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
          ]),
        ),
      ]),
    );
  }
}

/// 3-point moving average: keeps the shape, drops day-to-day noise.
List<double> _smooth(List<double> v) => [
      for (var i = 0; i < v.length; i++)
        [for (var j = i - 1; j <= i + 1; j++) if (j >= 0 && j < v.length) v[j]].fold<double>(0, (a, b) => a + b) /
            [for (var j = i - 1; j <= i + 1; j++) if (j >= 0 && j < v.length) 1].length,
    ];

String _rangeLabel(AppLocalizations l, RangePreset p) => switch (p) {
      RangePreset.today => l.rangeToday,
      RangePreset.last7 => l.rangeLast7,
      RangePreset.thisMonth => l.rangeThisMonth,
      RangePreset.lastMonth => l.rangeLastMonth,
    };

class _Hero extends ConsumerWidget {
  const _Hero({required this.k, required this.f, required this.businessName, required this.isDemo});
  final Kpis k;
  final Fmt f;
  final String businessName;
  final bool isDemo;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final preset = ref.watch(rangeProvider);
    final hour = DateTime.now().hour;
    final greeting = hour < 12 ? l.goodMorning : (hour < 17 ? l.goodAfternoon : l.goodEvening);
    final progress = k.targetProgress?.toDouble();
    const white70 = Color(0xB3FFFFFF);
    final rtl = Directionality.of(context) == TextDirection.rtl;

    return ClipRRect(
      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(34)),
      child: AuroraBackground(
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, 52),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const BrandMark(size: 42, glow: true),
                const SizedBox(width: Tokens.space3),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(greeting, style: const TextStyle(color: white70, fontSize: 13)),
                    Text(businessName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
                  ]),
                ),
                _AiButton(label: l.aiPartner),
              ]).animate().fadeIn(duration: Tokens.medium).slideY(begin: -0.3, end: 0),
              if (isDemo) ...[
                const SizedBox(height: Tokens.space3),
                _GlassPill(icon: AppIcons.scienceOutlined, text: l.demoBanner),
              ],
              const SizedBox(height: Tokens.space4),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  for (final p in RangePreset.values)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: Tokens.space2),
                      child: _GlassChip(
                        label: _rangeLabel(l, p),
                        selected: p == preset,
                        onTap: () => ref.read(rangeProvider.notifier).set(p),
                      ),
                    ),
                ]),
              ),
              const SizedBox(height: Tokens.space5),
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(l.kpiNetSales, style: const TextStyle(color: white70, fontSize: 14, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 2),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerStart,
                      child: CountUp(
                        key: ValueKey(preset),
                        value: k.netSales.toDouble(),
                        format: (v) => f.moneyOf(v, cents: false),
                        style: const TextStyle(
                            color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.15),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(spacing: 8, runSpacing: 6, children: [
                      _GlassPill(icon: AppIcons.chartLineUp, text: '${l.kpiGrossProfit} ${f.money(k.grossProfit, compact: true)}'),
                      _GlassPill(icon: AppIcons.percent, text: l.kpiMargin(f.pct(k.grossMargin))),
                    ]),
                  ]),
                ),
                if (progress != null)
                  Column(children: [
                    RingProgress(
                      key: ValueKey('ring$preset'),
                      progress: progress,
                      size: 78,
                      stroke: 8,
                      child: Text(f.pct(k.targetProgress, decimals: 0),
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15)),
                    ),
                    const SizedBox(height: 4),
                    Text(l.target, style: const TextStyle(color: white70, fontSize: 12)),
                  ]),
              ]),
              const SizedBox(height: Tokens.space3),
              Sparkline(
                key: ValueKey('spark$preset'),
                values: _smooth([for (final d in k.salesByDay) d.$2.toDouble()]),
                color: Tokens.tealLight,
                height: 60,
                rtl: rtl,
              ).animate().fadeIn(delay: 250.ms, duration: Tokens.slow),
            ]),
          ),
        ),
      ),
    );
  }
}

class _GlassChip extends StatelessWidget {
  const _GlassChip({required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        child: AnimatedContainer(
          duration: Tokens.medium,
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? Colors.white : Colors.white.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: Colors.white.withValues(alpha: selected ? 0 : 0.18)),
          ),
          child: Text(label,
              style: TextStyle(
                color: selected ? Tokens.navy : Colors.white,
                fontWeight: selected ? FontWeight.w800 : FontWeight.w500,
                fontSize: 13,
              )),
        ),
      );
}

class _GlassPill extends StatelessWidget {
  const _GlassPill({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 14, color: Tokens.tealLight),
          const SizedBox(width: 6),
          Flexible(
            child: Text(text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
          ),
        ]),
      );
}

class _AiButton extends StatelessWidget {
  const _AiButton({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) {
    Widget button = Pressable(
      onTap: () => context.push('/advisor'),
      child: Container(
        width: 48,
        height: 48,
        decoration: BoxDecoration(
          gradient: Tokens.aiGradient,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
          boxShadow: [BoxShadow(color: Tokens.teal.withValues(alpha: 0.55), blurRadius: 20, offset: const Offset(0, 6))],
        ),
        child: const Icon(AppIcons.autoAwesome, size: 24, color: Colors.white),
      ),
    );
    if (!reduceMotion(context)) {
      button = button
          .animate(onPlay: (c) => c.repeat())
          .shimmer(delay: 2200.ms, duration: 1400.ms, color: Colors.white.withValues(alpha: 0.55));
    }
    return Tooltip(message: label, child: Semantics(button: true, label: label, child: button));
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions();

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final actions = <(IconData, String, Color, VoidCallback)>[
      (AppIcons.addShoppingCart, l.actionNewSale, Tokens.teal, () => context.push('/sale/new')),
      (AppIcons.money, l.actionReceivePayment, Tokens.positive, () => context.go('/sales')),
      (AppIcons.receiptOutlined, l.actionExpense, Tokens.warning, () => context.push('/expense/new')),
      (AppIcons.plusSquare, l.actionAddProduct, Tokens.sky, () => context.push('/product/new')),
    ];
    return SoftCard(
      padding: const EdgeInsets.symmetric(vertical: Tokens.space4, horizontal: Tokens.space2),
      child: Row(children: [
        for (final a in actions)
          Expanded(
            child: Pressable(
              onTap: a.$4,
              child: Column(children: [
                IconBadge(a.$1, color: a.$3, size: 50),
                const SizedBox(height: 8),
                Text(a.$2,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(fontWeight: FontWeight.w700)),
              ]),
            ),
          ),
      ]),
    );
  }
}

class _InsightCard extends StatelessWidget {
  const _InsightCard({required this.count, required this.value});
  final int count;
  final String value;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final cs = Theme.of(context).colorScheme;
    Widget spark = Container(
      width: 46,
      height: 46,
      decoration: BoxDecoration(gradient: Tokens.aiGradient, borderRadius: BorderRadius.circular(15)),
      child: const Icon(AppIcons.autoAwesome, color: Colors.white, size: 24),
    );
    if (!reduceMotion(context)) {
      spark = spark
          .animate(onPlay: (c) => c.repeat(reverse: true))
          .scaleXY(begin: 1, end: 1.08, duration: 1200.ms, curve: Curves.easeInOut);
    }
    return Pressable(
      onTap: () => context.push('/advisor/purchase'),
      child: Container(
        padding: const EdgeInsets.all(1.6),
        decoration: BoxDecoration(
          gradient: Tokens.aiGradient,
          borderRadius: BorderRadius.circular(Tokens.radius),
          boxShadow: [BoxShadow(color: Tokens.teal.withValues(alpha: 0.18), blurRadius: 24, offset: const Offset(0, 10))],
        ),
        child: Container(
          padding: const EdgeInsets.all(Tokens.space4),
          decoration: BoxDecoration(color: cs.surface, borderRadius: BorderRadius.circular(Tokens.radius - 1.6)),
          child: Row(children: [
            spark,
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(l.insightHeadline.toUpperCase(),
                    style: const TextStyle(
                        color: Tokens.teal, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 0.8)),
                const SizedBox(height: 2),
                Text(count > 0 ? l.insightOrder(count, value) : l.insightAllGood,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700)),
              ]),
            ),
            const SizedBox(width: Tokens.space2),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: cs.primaryContainer, borderRadius: BorderRadius.circular(12)),
              child: Text(l.review, style: TextStyle(color: cs.onPrimaryContainer, fontWeight: FontWeight.w800, fontSize: 12)),
            ),
          ]),
        ),
      ),
    );
  }
}

class _TopProducts extends StatelessWidget {
  const _TopProducts({required this.k, required this.f});
  final Kpis k;
  final Fmt f;

  @override
  Widget build(BuildContext context) {
    if (k.topProducts.isEmpty) return Text(context.l10n.noData);
    final max = k.topProducts.first.$2.toDouble();
    final colors = [Tokens.teal, Tokens.sky, Tokens.gold, Tokens.positive, Tokens.warning];
    return Column(children: [
      for (var i = 0; i < k.topProducts.length; i++)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 7),
          child: Row(children: [
            Container(
              width: 28,
              height: 28,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: colors[i % colors.length].withValues(alpha: 0.14), shape: BoxShape.circle),
              child: Text('${i + 1}',
                  style: TextStyle(color: colors[i % colors.length], fontWeight: FontWeight.w800, fontSize: 12)),
            ),
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(
                      child: Text(k.topProducts[i].$1.name,
                          maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600))),
                  Text(f.money(k.topProducts[i].$2, compact: true), style: const TextStyle(fontWeight: FontWeight.w800)),
                ]),
                const SizedBox(height: 6),
                TweenAnimationBuilder<double>(
                  tween: Tween(begin: 0, end: max <= 0 ? 0 : (k.topProducts[i].$2.toDouble() / max).clamp(0, 1)),
                  duration: reduceMotion(context) ? Duration.zero : Duration(milliseconds: 700 + i * 120),
                  curve: Curves.easeOutCubic,
                  builder: (_, v, _) => ClipRRect(
                    borderRadius: BorderRadius.circular(6),
                    child: Stack(children: [
                      Container(height: 8, color: colors[i % colors.length].withValues(alpha: 0.12)),
                      FractionallySizedBox(
                        widthFactor: v,
                        child: Container(
                          height: 8,
                          decoration: BoxDecoration(
                            gradient: LinearGradient(colors: [colors[i % colors.length], colors[(i + 1) % colors.length]]),
                          ),
                        ),
                      ),
                    ]),
                  ),
                ),
              ]),
            ),
          ]),
        ).enter(i, dy: 0.1),
    ]);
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
      for (var i = 0; i < n; i++) FlSpot((rtl ? n - 1 - i : i).toDouble(), data[i].$2.toDouble()),
    ]..sort((a, b) => a.x.compareTo(b.x));
    final maxY = spots.map((s) => s.y).reduce((a, b) => a > b ? a : b);
    return Column(children: [
      SizedBox(
        height: 180,
        child: LineChart(
          LineChartData(
            minY: 0,
            maxY: maxY * 1.15,
            gridData: FlGridData(
              show: true,
              drawVerticalLine: false,
              getDrawingHorizontalLine: (_) => FlLine(color: cs.outlineVariant.withValues(alpha: 0.5), strokeWidth: 1, dashArray: [4, 4]),
            ),
            borderData: FlBorderData(show: false),
            titlesData: const FlTitlesData(show: false),
            lineTouchData: LineTouchData(
              touchTooltipData: LineTouchTooltipData(
                getTooltipColor: (_) => Tokens.navy,
                getTooltipItems: (spots) => [
                  for (final s in spots)
                    LineTooltipItem(
                      '${f.shortDate(data[rtl ? n - 1 - s.x.toInt() : s.x.toInt()].$1)}\n${f.moneyOf(s.y, compact: true)}',
                      const TextStyle(color: Colors.white, fontFamily: Tokens.fontFamily, fontSize: 12, fontWeight: FontWeight.w700),
                    ),
                ],
              ),
            ),
            lineBarsData: [
              LineChartBarData(
                spots: spots,
                isCurved: true,
                preventCurveOverShooting: true,
                gradient: const LinearGradient(colors: [Tokens.teal, Tokens.sky]),
                barWidth: 3.5,
                isStrokeCapRound: true,
                dotData: FlDotData(show: n <= 8),
                belowBarData: BarAreaData(
                  show: true,
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Tokens.teal.withValues(alpha: 0.28), Tokens.sky.withValues(alpha: 0)],
                  ),
                ),
              ),
            ],
          ),
          duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 700),
        ),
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
