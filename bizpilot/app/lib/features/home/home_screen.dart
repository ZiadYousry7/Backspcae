import 'dart:math' as math;

import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/reports.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../shell/command_palette.dart';
import '../../shared/sync_badge.dart';
import '../../shared/update_gate.dart';

String _rangeLabel(AppLocalizations l, RangePreset p) => switch (p) {
      RangePreset.today => l.rangeToday,
      RangePreset.last7 => l.rangeLast7,
      RangePreset.thisMonth => l.rangeThisMonth,
      RangePreset.lastMonth => l.rangeLastMonth,
    };

/// 3-point moving average: keeps the shape, drops day-to-day noise.
List<double> _smooth(List<double> v) => [
      for (var i = 0; i < v.length; i++)
        () {
          var sum = 0.0, n = 0;
          for (var j = math.max(0, i - 1); j <= math.min(v.length - 1, i + 1); j++) {
            sum += v[j];
            n++;
          }
          return sum / n;
        }(),
    ];

/// Home: one clear summary card, quick actions, what needs attention, then
/// the details. Motion only on entry or when the user touches something.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final k = ref.watch(kpisProvider);
    final f = ref.watch(fmtProvider);
    final ledger = ref.watch(ledgerProvider).ledger;
    if (k == null || ledger == null) return const SizedBox.shrink();
    final preset = ref.watch(rangeProvider);
    final advice = ref.watch(advisorProvider).where((i) => i.result.shouldOrder).toList();
    final adviceValue = sumDecimals(advice.map((i) => i.result.orderValue ?? Decimal.zero));
    final shell = StatefulNavigationShell.maybeOf(context);
    void goBranch(int i) => shell?.goBranch(i);
    String compact(double v) => f.moneyOf(v, compact: true);
    final hour = DateTime.now().hour;
    final greeting = hour < 12 ? l.goodMorning : (hour < 17 ? l.goodAfternoon : l.goodEvening);
    final atRisk = k.lowStock.length + k.outOfStock.length;

    final alerts = <(IconData, Tone, String, VoidCallback)>[
      if (k.outOfStock.isNotEmpty)
        (AppIcons.prohibit, Tone.danger, l.alertOutOfStock(k.outOfStock.length), () => context.push('/advisor/purchase')),
      if (k.overdueCount > 0)
        (AppIcons.warningAmberRounded, Tone.danger, l.alertOverdue(k.overdueCount, f.money(k.overdueReceivables, compact: true)), () => goBranch(3)),
      if (k.lowStock.isNotEmpty)
        (AppIcons.trendingDown, Tone.warning, l.alertLowStock(k.lowStock.length), () => context.push('/advisor/purchase')),
      if (k.draftPos > 0) (AppIcons.clipboardText, Tone.info, l.alertDraftPos(k.draftPos), () => goBranch(2)),
      if (k.draftInvoices > 0) (AppIcons.editNote, Tone.info, l.alertDraftInvoices(k.draftInvoices), () => goBranch(1)),
    ].take(3).toList();

    final tiles = <Widget>[
      KpiTile(
        title: l.kpiReceivables,
        value: f.money(k.receivables, compact: true),
        amount: k.receivables.toDouble(),
        format: compact,
        icon: AppIcons.handCoins,
        tone: Tone.warning,
        subtitle: k.overdueReceivables > Decimal.zero ? l.overdueAmount(f.money(k.overdueReceivables, compact: true)) : null,
        subtitleTone: Tone.danger,
        onTap: () => goBranch(3),
      ),
      KpiTile(
        title: l.kpiPayables,
        value: f.money(k.payables, compact: true),
        amount: k.payables.toDouble(),
        format: compact,
        icon: AppIcons.truck,
        tone: Tone.info,
        onTap: () => goBranch(2),
      ),
      KpiTile(
        title: l.kpiExpenses,
        value: f.money(k.expenses, compact: true),
        amount: k.expenses.toDouble(),
        format: compact,
        icon: AppIcons.receiptOutlined,
        tone: Tone.danger,
        onTap: () => goBranch(3),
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
        onTap: () => goBranch(2),
      ),
    ];

    return Scaffold(
      body: RefreshIndicator(
        color: Tokens.blue,
        onRefresh: () async {
          HapticFeedback.mediumImpact();
          await Future.wait([
            ref.read(ledgerProvider.notifier).syncNow(),
            Future<void>.delayed(const Duration(milliseconds: 400)),
          ]);
        },
        child: CustomScrollView(physics: const AlwaysScrollableScrollPhysics(), slivers: [
          SliverSafeArea(
            bottom: false,
            sliver: SliverPadding(
              padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, 140),
              sliver: SliverList.list(children: [
                Row(children: [
                  const BrandMark(size: 44),
                  const SizedBox(width: Tokens.space3),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(greeting, style: const TextStyle(color: Tokens.muted, fontSize: 13)),
                      Text(ledger.business.name,
                          maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                    ]),
                  ),
                  _RoundButton(icon: AppIcons.search, label: l.searchTitle, onTap: () => showCommandPalette(context, goBranch: goBranch)),
                  const SizedBox(width: 8),
                  _RoundButton(icon: AppIcons.gearFill, label: l.navMore, onTap: () => goBranch(4)),
                ]).animate().fadeIn(duration: Tokens.medium).slideY(begin: -0.3, end: 0, curve: Curves.easeOutCubic),
                const SizedBox(height: Tokens.space4),
                SlidingSegments(
                  labels: [for (final p in RangePreset.values) _rangeLabel(l, p)],
                  index: preset.index,
                  onChanged: (i) => ref.read(rangeProvider.notifier).set(RangePreset.values[i]),
                ).enter(1),
                const SizedBox(height: Tokens.space4),
                _HeroCard(k: k, preset: preset).enter(2, dy: 0.1),
                if (ref.watch(ledgerProvider).cloud != null) ...[
                  const SizedBox(height: Tokens.space2),
                  const Center(child: SyncBadge()),
                ] else if (ledger.business.isDemo) ...[
                  const SizedBox(height: Tokens.space2),
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const Icon(AppIcons.scienceOutlined, size: 13, color: Tokens.faint),
                    const SizedBox(width: 6),
                    Flexible(child: Text(l.demoBanner, style: const TextStyle(color: Tokens.faint, fontSize: 11))),
                  ]),
                ],
                const SizedBox(height: Tokens.space4),
                const UpdateBanner(),
                _QuickRow(goBranch: goBranch).enter(3),
                const SizedBox(height: Tokens.space4),
                _InsightCard(count: advice.length, value: f.money(adviceValue, compact: true)).enter(4),
                SectionHeader(l.alerts),
                SoftCard(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: alerts.isEmpty
                      ? ListTile(leading: const IconBadge(AppIcons.checkCircle, color: Tokens.positive), title: Text(l.noAlerts))
                      : Column(children: [
                          for (var i = 0; i < alerts.length; i++)
                            ListTile(
                              leading: IconBadge(alerts[i].$1, color: alerts[i].$2.color(Theme.of(context).colorScheme)),
                              title: Text(alerts[i].$3, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                              trailing: const Icon(AppIcons.chevronRight, size: 16, color: Tokens.faint),
                              onTap: alerts[i].$4,
                            ).enter(i, dy: 0.15),
                        ]),
                ).enter(5),
                SectionHeader(_rangeLabel(l, preset)),
                GridView(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  padding: EdgeInsets.zero,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    mainAxisSpacing: Tokens.space3,
                    crossAxisSpacing: Tokens.space3,
                    mainAxisExtent: 128,
                  ),
                  children: [for (var i = 0; i < tiles.length; i++) tiles[i].enter(i + 6)],
                ),
                SectionHeader(l.salesTrend),
                RepaintBoundary(child: _TrendCard(k: k, preset: preset)),
                const SizedBox(height: Tokens.space4),
                Text(l.disclaimerManagement, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: label,
        child: Semantics(
          button: true,
          label: label,
          child: Pressable(
            onTap: onTap,
            scale: 0.9,
            child: Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Tokens.line),
                boxShadow: Tokens.softShadow(context),
              ),
              child: Icon(icon, size: 21, color: Tokens.text),
            ),
          ),
        ),
      );
}

// ============================================================ hero card

/// One summary card. Tap a chip (or swipe the card) to switch between
/// sales, profit and cash; the number animates to the new value.
class _HeroCard extends ConsumerStatefulWidget {
  const _HeroCard({required this.k, required this.preset});
  final Kpis k;
  final RangePreset preset;
  @override
  ConsumerState<_HeroCard> createState() => _HeroCardState();
}

class _HeroCardState extends ConsumerState<_HeroCard> {
  int _metric = 0;

  void _select(int i) {
    if (i == _metric) return;
    HapticFeedback.selectionClick();
    setState(() => _metric = i);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final k = widget.k;
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final labels = [l.kpiNetSales, l.kpiGrossProfit, l.kpiCash];
    final values = [k.netSales.toDouble(), k.grossProfit.toDouble(), k.cashBalance.toDouble()];
    final notes = [
      k.targetProgress != null ? l.kpiTarget(f.pct(k.targetProgress, decimals: 0)) : l.invoicesCount(k.invoiceCount),
      l.kpiMargin(f.pct(k.grossMargin)),
      k.overdueReceivables > Decimal.zero ? l.overdueAmount(f.money(k.overdueReceivables, compact: true)) : l.allAccounts,
    ];
    final ring = switch (_metric) {
      0 => k.targetProgress?.toDouble(),
      1 => ((k.grossMargin?.toDouble() ?? 0) / 0.4),
      _ => null,
    };
    final ringLabel = switch (_metric) {
      0 => f.pct(k.targetProgress, decimals: 0),
      1 => f.pct(k.grossMargin, decimals: 0),
      _ => '',
    };

    return TiltCard(
      maxAngle: 0.07,
      radius: 28,
      child: GestureDetector(
        onHorizontalDragEnd: (d) {
          final v = d.primaryVelocity ?? 0;
          if (v.abs() < 200) return;
          final forward = (v < 0) != rtl;
          _select(((_metric + (forward ? 1 : -1)) % 3 + 3) % 3);
        },
        child: Container(
          decoration: BoxDecoration(
            gradient: Tokens.deck[_metric],
            borderRadius: BorderRadius.circular(28),
            boxShadow: Tokens.glow(Tokens.deck[_metric].colors.last, strength: 0.35, blur: 26),
          ),
          clipBehavior: Clip.antiAlias,
          child: Stack(children: [
            PositionedDirectional(
              end: -60,
              top: -70,
              child: Container(
                width: 210,
                height: 210,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white.withValues(alpha: 0.10), width: 26)),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(Tokens.space4 + 2),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                  Expanded(
                    child: AnimatedSwitcher(
                      duration: Tokens.medium,
                      transitionBuilder: (child, a) => FadeTransition(
                        opacity: a,
                        child: SlideTransition(position: Tween(begin: const Offset(0, 0.25), end: Offset.zero).animate(a), child: child),
                      ),
                      child: Column(
                        key: ValueKey('m$_metric${widget.preset}'),
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(labels[_metric], style: const TextStyle(color: Color(0xD9FFFFFF), fontSize: 14, fontWeight: FontWeight.w600)),
                          const SizedBox(height: 2),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: AlignmentDirectional.centerStart,
                            child: CountUp(
                              value: values[_metric],
                              format: (v) => f.moneyOf(v, cents: false),
                              style: const TextStyle(
                                  color: Colors.white, fontSize: 34, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.15),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(notes[_metric], style: const TextStyle(color: Color(0xE6FFFFFF), fontSize: 13, fontWeight: FontWeight.w600)),
                        ],
                      ),
                    ),
                  ),
                  AnimatedSwitcher(
                    duration: Tokens.medium,
                    transitionBuilder: (child, a) => ScaleTransition(scale: a, child: child),
                    child: ring == null
                        ? const SizedBox(key: ValueKey('noring'), width: 8)
                        : RingProgress(
                            key: ValueKey('ring$_metric${widget.preset}'),
                            progress: ring,
                            size: 66,
                            stroke: 7,
                            gradient: const [Color(0xFFBAE6FD), Colors.white],
                            child: Text(ringLabel, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14)),
                          ),
                  ),
                ]),
                const SizedBox(height: Tokens.space3),
                AnimatedSize(
                  duration: Tokens.medium,
                  curve: Curves.easeOutCubic,
                  child: _metric == 0
                      ? Sparkline(
                          key: ValueKey('sp${widget.preset}'),
                          values: _smooth([for (final d in k.salesByDay) d.$2.toDouble()]),
                          color: Colors.white,
                          height: 44,
                          rtl: rtl,
                        )
                      : const SizedBox(height: 4, width: double.infinity),
                ),
                const SizedBox(height: Tokens.space3),
                Row(children: [
                  for (var i = 0; i < 3; i++)
                    Expanded(
                      child: Padding(
                        padding: EdgeInsetsDirectional.only(end: i < 2 ? 8 : 0),
                        child: Semantics(
                          button: true,
                          selected: i == _metric,
                          child: Pressable(
                            onTap: () => _select(i),
                            scale: 0.94,
                            child: AnimatedContainer(
                              duration: Tokens.medium,
                              curve: Curves.easeOutCubic,
                              padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 6),
                              decoration: BoxDecoration(
                                color: i == _metric ? Colors.white : Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Text(labels[i],
                                  textAlign: TextAlign.center,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: i == _metric ? Tokens.deck[_metric].colors.first : Colors.white,
                                  )),
                            ),
                          ),
                        ),
                      ),
                    ),
                ]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

// ============================================================ quick row

class _QuickRow extends StatelessWidget {
  const _QuickRow({required this.goBranch});
  final void Function(int) goBranch;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final actions = <(IconData, String, Color, VoidCallback)>[
      (AppIcons.addShoppingCart, l.actionNewSale, Tokens.blue, () => context.push('/sale/new')),
      (AppIcons.money, l.actionReceivePayment, Tokens.positive, () => goBranch(1)),
      (AppIcons.receiptOutlined, l.actionExpense, Tokens.warning, () => context.push('/expense/new')),
      (AppIcons.plusSquare, l.actionAddProduct, Tokens.cyan, () => context.push('/product/new')),
    ];
    return SoftCard(
      padding: const EdgeInsets.symmetric(vertical: Tokens.space4, horizontal: Tokens.space2),
      child: Row(children: [
        for (var i = 0; i < actions.length; i++)
          Expanded(
            child: Semantics(
              button: true,
              label: actions[i].$2,
              child: Pressable(
                onTap: actions[i].$4,
                scale: 0.88,
                child: Column(children: [
                  IconBadge(actions[i].$1, color: actions[i].$3, size: 52, solid: i == 0),
                  const SizedBox(height: 8),
                  Text(actions[i].$2,
                      textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                ]),
              ),
            ),
          ),
      ]),
    );
  }
}

// ========================================================= insight card

class _InsightCard extends StatelessWidget {
  const _InsightCard({required this.count, required this.value});
  final int count;
  final String value;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Pressable(
      onTap: () => context.push('/advisor/purchase'),
      child: Container(
        padding: const EdgeInsets.all(1.6),
        decoration: BoxDecoration(gradient: Tokens.aiGradient, borderRadius: BorderRadius.circular(Tokens.radius), boxShadow: Tokens.softShadow(context)),
        child: Container(
          padding: const EdgeInsets.all(Tokens.space4),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Tokens.radius - 1.6)),
          child: Row(children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(gradient: Tokens.aiGradient, borderRadius: BorderRadius.circular(16)),
              child: const Icon(AppIcons.autoAwesome, color: Colors.white, size: 24),
            ).animate().scale(begin: const Offset(0.4, 0.4), duration: 700.ms, delay: 300.ms, curve: Curves.elasticOut),
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(l.insightHeadline, style: const TextStyle(color: Tokens.blue, fontSize: 12, fontWeight: FontWeight.w800)),
                const SizedBox(height: 2),
                Text(count > 0 ? l.insightOrder(count, value) : l.insightAllGood,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, height: 1.35)),
              ]),
            ),
            const SizedBox(width: Tokens.space2),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              decoration: BoxDecoration(color: Tokens.blue, borderRadius: BorderRadius.circular(12)),
              child: Text(l.review, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12)),
            ),
          ]),
        ),
      ),
    );
  }
}

// =========================================================== trend chart

/// Switch line / bars; touch to read any day (haptic tick). The chart grows
/// in once when it appears or when the period changes.
class _TrendCard extends ConsumerStatefulWidget {
  const _TrendCard({required this.k, required this.preset});
  final Kpis k;
  final RangePreset preset;
  @override
  ConsumerState<_TrendCard> createState() => _TrendCardState();
}

class _TrendCardState extends ConsumerState<_TrendCard> {
  int _mode = 0;
  int? _lastTouched;

  void _tick(int? i) {
    if (i != null && i != _lastTouched) HapticFeedback.selectionClick();
    _lastTouched = i;
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final data = widget.k.salesByDay;
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final n = data.length;
    int xOf(int i) => rtl ? n - 1 - i : i;
    int iOf(double x) => rtl ? n - 1 - x.toInt() : x.toInt();
    final empty = n < 2 || widget.k.netSales <= Decimal.zero;
    final maxY = empty ? 1.0 : data.map((d) => d.$2.toDouble()).reduce(math.max);
    const tooltipStyle = TextStyle(color: Colors.white, fontFamily: Tokens.fontFamily, fontSize: 12, fontWeight: FontWeight.w700);

    Widget chartFor(double g) {
      if (empty) return Center(child: Text(l.noData));
      if (_mode == 0) {
        final spots = [for (var i = 0; i < n; i++) FlSpot(xOf(i).toDouble(), data[i].$2.toDouble() * g)]..sort((a, b) => a.x.compareTo(b.x));
        return LineChart(
          LineChartData(
            minY: 0,
            maxY: maxY * 1.18,
            gridData: FlGridData(
              show: true,
              drawVerticalLine: false,
              getDrawingHorizontalLine: (_) => const FlLine(color: Tokens.line, strokeWidth: 1, dashArray: [4, 4]),
            ),
            borderData: FlBorderData(show: false),
            titlesData: const FlTitlesData(show: false),
            lineTouchData: LineTouchData(
              touchCallback: (e, r) => _tick(r?.lineBarSpots?.firstOrNull?.spotIndex),
              getTouchedSpotIndicator: (bar, idx) => [
                for (final _ in idx)
                  TouchedSpotIndicatorData(
                    const FlLine(color: Color(0x662563EB), strokeWidth: 1.5, dashArray: [4, 4]),
                    FlDotData(
                      show: true,
                      getDotPainter: (s, p, b, i) => FlDotCirclePainter(radius: 6, color: Colors.white, strokeWidth: 3, strokeColor: Tokens.blue),
                    ),
                  ),
              ],
              touchTooltipData: LineTouchTooltipData(
                getTooltipColor: (_) => Tokens.ink,
                getTooltipItems: (spots) => [
                  for (final s in spots) LineTooltipItem('${f.shortDate(data[iOf(s.x)].$1)}\n${f.moneyOf(s.y, compact: true)}', tooltipStyle),
                ],
              ),
            ),
            lineBarsData: [
              LineChartBarData(
                spots: spots,
                isCurved: true,
                preventCurveOverShooting: true,
                gradient: const LinearGradient(colors: [Tokens.mint, Tokens.blueBright, Tokens.blue]),
                barWidth: 3.5,
                isStrokeCapRound: true,
                dotData: FlDotData(show: n <= 8),
                belowBarData: BarAreaData(
                  show: true,
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Tokens.blue.withValues(alpha: 0.18), Tokens.blue.withValues(alpha: 0)],
                  ),
                ),
              ),
            ],
          ),
          duration: Duration.zero,
        );
      }
      return BarChart(
        BarChartData(
          maxY: maxY * 1.18,
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => const FlLine(color: Tokens.line, strokeWidth: 1, dashArray: [4, 4]),
          ),
          borderData: FlBorderData(show: false),
          titlesData: const FlTitlesData(show: false),
          barTouchData: BarTouchData(
            touchCallback: (e, r) => _tick(r?.spot?.touchedBarGroupIndex),
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => Tokens.ink,
              getTooltipItem: (gr, gi, rod, ri) =>
                  BarTooltipItem('${f.shortDate(data[iOf(gr.x.toDouble())].$1)}\n${f.moneyOf(rod.toY, compact: true)}', tooltipStyle),
            ),
          ),
          barGroups: [
            for (var x = 0; x < n; x++)
              BarChartGroupData(x: x, barRods: [
                BarChartRodData(
                  toY: data[iOf(x.toDouble())].$2.toDouble() * g,
                  width: math.max(4, 220 / n),
                  borderRadius: BorderRadius.circular(6),
                  gradient: const LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Tokens.blue, Tokens.blueBright, Tokens.mint]),
                  backDrawRodData: BackgroundBarChartRodData(show: true, toY: maxY * 1.18, color: const Color(0xFFF1F5FD)),
                ),
              ]),
          ],
        ),
        duration: Duration.zero,
      );
    }

    return SoftCard(
      padding: const EdgeInsets.all(Tokens.space3),
      child: Column(children: [
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.kpiNetSales, style: const TextStyle(color: Tokens.muted, fontSize: 12)),
              Text(f.money(widget.k.netSales, compact: true), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            ]),
          ),
          SizedBox(width: 150, child: SlidingSegments(labels: [l.chartLine, l.chartBars], index: _mode, onChanged: (i) => setState(() => _mode = i))),
        ]),
        const SizedBox(height: Tokens.space3),
        SizedBox(
          height: 190,
          child: TweenAnimationBuilder<double>(
            key: ValueKey('grow$_mode${widget.preset}'),
            tween: Tween(begin: reduceMotion(context) ? 1 : 0, end: 1),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (_, g, _) => chartFor(g),
          ),
        ),
        if (!empty) ...[
          const SizedBox(height: Tokens.space2),
          Row(children: [
            Text(f.shortDate(data.first.$1), style: const TextStyle(color: Tokens.muted, fontSize: 11)),
            const Spacer(),
            Text(f.shortDate(data.last.$1), style: const TextStyle(color: Tokens.muted, fontSize: 11)),
          ]),
        ],
      ]),
    );
  }
}
