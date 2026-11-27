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
      KpiTile(
        title: l.collections,
        value: f.money(k.collections, compact: true),
        amount: k.collections.toDouble(),
        format: compact,
        icon: AppIcons.money,
        tone: Tone.positive,
        subtitle: l.invoicesCount(k.invoiceCount),
        onTap: () => goBranch(1),
      ),
      KpiTile(
        title: l.kpiOperatingProfit,
        value: f.money(k.operatingProfit, compact: true),
        amount: k.operatingProfit.toDouble(),
        format: compact,
        icon: AppIcons.coins,
        tone: Tone.info,
        subtitle: l.basedOnRecordedExpenses,
        subtitleTone: k.operatingProfit < Decimal.zero ? Tone.danger : Tone.neutral,
        onTap: () => goBranch(3),
      ),
    ];

    final alerts = <(IconData, Tone, String, VoidCallback)>[
      if (k.outOfStock.isNotEmpty)
        (AppIcons.prohibit, Tone.danger, l.alertOutOfStock(k.outOfStock.length), () => context.push('/advisor/purchase')),
      if (k.lowStock.isNotEmpty)
        (AppIcons.trendingDown, Tone.warning, l.alertLowStock(k.lowStock.length), () => context.push('/advisor/purchase')),
      if (k.overdueCount > 0)
        (AppIcons.warningAmberRounded, Tone.danger, l.alertOverdue(k.overdueCount, f.money(k.overdueReceivables, compact: true)), () => goBranch(3)),
      if (k.draftPos > 0) (AppIcons.clipboardText, Tone.info, l.alertDraftPos(k.draftPos), () => goBranch(2)),
      if (k.draftInvoices > 0) (AppIcons.editNote, Tone.info, l.alertDraftInvoices(k.draftInvoices), () => goBranch(1)),
    ];

    return Scaffold(
      body: RefreshIndicator(
        color: Tokens.cyan,
        backgroundColor: Tokens.surfaceHigh,
        onRefresh: () async {
          HapticFeedback.mediumImpact();
          ref.read(ledgerProvider.notifier).run((_) {});
          await Future<void>.delayed(const Duration(milliseconds: 500));
        },
        child: CustomScrollView(physics: const AlwaysScrollableScrollPhysics(), slivers: [
          SliverSafeArea(
            bottom: false,
            sliver: SliverPadding(
              padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, 0),
              sliver: SliverList.list(children: [
                // ---------------------------------------------------- header
                Row(children: [
                  const BrandMark(size: 46, glow: true),
                  const SizedBox(width: Tokens.space3),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(greeting, style: const TextStyle(color: Tokens.muted, fontSize: 13)),
                      Text(ledger.business.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                    ]),
                  ),
                  _RoundButton(
                    icon: AppIcons.search,
                    label: l.searchTitle,
                    onTap: () => showCommandPalette(context, goBranch: goBranch),
                  ),
                  const SizedBox(width: 8),
                  _RoundButton(icon: AppIcons.gearFill, label: l.navMore, onTap: () => goBranch(4)),
                  const SizedBox(width: 8),
                  _AiButton(label: l.aiPartner),
                ]).animate().fadeIn(duration: Tokens.medium).slideY(begin: -0.4, end: 0, curve: Curves.easeOutCubic),
                if (ledger.business.isDemo) ...[
                  const SizedBox(height: Tokens.space3),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: _Chip(icon: AppIcons.scienceOutlined, text: l.demoBanner, color: Tokens.warning),
                  ),
                ],
                const SizedBox(height: Tokens.space4),
                SlidingSegments(
                  labels: [for (final p in RangePreset.values) _rangeLabel(l, p)],
                  index: preset.index,
                  onChanged: (i) => ref.read(rangeProvider.notifier).set(RangePreset.values[i]),
                ).enter(1),
                const SizedBox(height: Tokens.space4),
              ]),
            ),
          ),
          // ------------------------------------------------- swipeable deck
          SliverToBoxAdapter(child: _Deck(k: k, preset: preset).enter(2, dy: 0.12)),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space4, Tokens.space4, 140),
            sliver: SliverList.list(children: [
              _QuickRow(goBranch: goBranch).enter(3),
              const SizedBox(height: Tokens.space4),
              _InsightCard(count: advice.length, value: f.money(adviceValue, compact: true)).enter(4),
              SectionHeader(_rangeLabel(l, preset)),
              LayoutBuilder(builder: (context, c) {
                final cols = c.maxWidth >= 900 ? 3 : 2;
                return GridView(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  padding: EdgeInsets.zero,
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: cols,
                    mainAxisSpacing: Tokens.space3,
                    crossAxisSpacing: Tokens.space3,
                    mainAxisExtent: 128,
                  ),
                  children: [for (var i = 0; i < tiles.length; i++) TiltCard(maxAngle: 0.12, child: tiles[i]).enter(i + 5)],
                );
              }),
              SectionHeader(l.salesTrend),
              _TrendCard(k: k),
              SectionHeader(l.alerts),
              SoftCard(
                padding: const EdgeInsets.symmetric(vertical: Tokens.space2),
                child: alerts.isEmpty
                    ? ListTile(leading: const IconBadge(AppIcons.checkCircle, color: Tokens.positive), title: Text(l.noAlerts))
                    : Column(children: [
                        for (var i = 0; i < alerts.length; i++)
                          ListTile(
                            leading: IconBadge(alerts[i].$1, color: alerts[i].$2.color(Theme.of(context).colorScheme)),
                            title: Text(alerts[i].$3, style: const TextStyle(fontWeight: FontWeight.w600)),
                            trailing: const Icon(AppIcons.chevronRight, size: 16, color: Tokens.muted),
                            onTap: alerts[i].$4,
                          ).enter(i, dy: 0.15),
                      ]),
              ),
              SectionHeader(l.topProducts),
              SoftCard(child: _TopProducts(k: k, f: f)),
              const SizedBox(height: Tokens.space4),
              Text(l.disclaimerManagement, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
        ]),
      ),
    );
  }
}

// ============================================================ header bits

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
                color: const Color(0xFF0E1E50),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Tokens.line),
              ),
              child: Icon(icon, size: 21, color: Tokens.ice),
            ),
          ),
        ),
      );
}

class _AiButton extends StatelessWidget {
  const _AiButton({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) {
    Widget button = Pressable(
      onTap: () => context.push('/advisor'),
      scale: 0.9,
      child: Container(
        width: 46,
        height: 46,
        decoration: BoxDecoration(
          gradient: Tokens.aiGradient,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
          boxShadow: Tokens.glow(Tokens.cyan, strength: 0.55, blur: 20),
        ),
        child: const Icon(AppIcons.autoAwesome, size: 22, color: Colors.white),
      ),
    );
    if (!reduceMotion(context)) {
      button = button.animate(onPlay: (c) => c.repeat()).shimmer(delay: 2200.ms, duration: 1400.ms, color: Colors.white.withValues(alpha: 0.6));
    }
    return Tooltip(message: label, child: Semantics(button: true, label: label, child: button));
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.icon, required this.text, required this.color});
  final IconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: 0.3)),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 6),
          Flexible(
            child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
          ),
        ]),
      );
}

// ================================================================== deck

/// Three "bank-card" summaries. Swipe: cards rotate in 3D (cover-flow);
/// touch: the card tilts toward the finger.
class _Deck extends ConsumerStatefulWidget {
  const _Deck({required this.k, required this.preset});
  final Kpis k;
  final RangePreset preset;
  @override
  ConsumerState<_Deck> createState() => _DeckState();
}

class _DeckState extends ConsumerState<_Deck> {
  final _pc = PageController(viewportFraction: 0.86);
  int _page = 0;

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final cards = [_salesCard(context), _profitCard(context), _cashCard(context)];
    return Column(children: [
      SizedBox(
        height: 224,
        child: PageView.builder(
          controller: _pc,
          clipBehavior: Clip.none,
          itemCount: cards.length,
          onPageChanged: (i) {
            HapticFeedback.selectionClick();
            setState(() => _page = i);
          },
          itemBuilder: (context, i) => AnimatedBuilder(
            animation: _pc,
            builder: (context, child) {
              final page = _pc.hasClients && _pc.position.haveDimensions ? (_pc.page ?? 0) : 0.0;
              final d = (i - page).clamp(-1.0, 1.0);
              final m = Matrix4.identity()
                ..setEntry(3, 2, 0.0012)
                ..rotateY(-d * 0.45)
                ..scaleByDouble(1 - 0.1 * d.abs(), 1 - 0.1 * d.abs(), 1, 1);
              return Opacity(
                opacity: (1 - 0.35 * d.abs()).clamp(0.0, 1.0),
                child: Transform(alignment: Alignment.center, transform: m, child: child),
              );
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: TiltCard(maxAngle: 0.14, radius: 28, child: cards[i]),
            ),
          ),
        ),
      ),
      const SizedBox(height: Tokens.space3),
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var i = 0; i < cards.length; i++)
          GestureDetector(
            onTap: () => _pc.animateToPage(i, duration: Tokens.medium, curve: Curves.easeOutCubic),
            child: AnimatedContainer(
              duration: Tokens.medium,
              curve: Curves.easeOutBack,
              margin: const EdgeInsets.symmetric(horizontal: 4),
              width: i == _page ? 26 : 8,
              height: 8,
              decoration: BoxDecoration(
                gradient: i == _page ? Tokens.aiGradient : null,
                color: i == _page ? null : const Color(0x33FFFFFF),
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
      ]),
      const SizedBox(height: 6),
      Text(l.tapToExplore, style: const TextStyle(color: Tokens.faint, fontSize: 11)),
    ]);
  }

  Widget _face({required int index, required String label, required IconData icon, required List<Widget> body}) => Container(
        decoration: BoxDecoration(
          gradient: Tokens.deck[index],
          borderRadius: BorderRadius.circular(28),
          border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
          boxShadow: Tokens.glow(Tokens.deck[index].colors.first, strength: 0.45, blur: 30),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(children: [
          // Decorative light rings (card "hologram").
          PositionedDirectional(
            end: -60,
            top: -70,
            child: Container(
              width: 220,
              height: 220,
              decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white.withValues(alpha: 0.10), width: 28)),
            ),
          ),
          PositionedDirectional(
            end: 30,
            bottom: -90,
            child: Container(
              width: 180,
              height: 180,
              decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.06)),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(Tokens.space4 + 2),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(11)),
                  child: Icon(icon, size: 18, color: Colors.white),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(label,
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xDDFFFFFF), fontWeight: FontWeight.w700)),
                ),
                const BrandMark(size: 26),
              ]),
              const Spacer(),
              ...body,
            ]),
          ),
        ]),
      );

  Widget _salesCard(BuildContext context) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final k = widget.k;
    final rtl = Directionality.of(context) == TextDirection.rtl;
    return _face(index: 0, label: l.salesCard, icon: AppIcons.trendingUp, body: [
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.kpiNetSales, style: const TextStyle(color: Color(0xB3FFFFFF), fontSize: 13)),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: AlignmentDirectional.centerStart,
              child: CountUp(
                key: ValueKey('ns${widget.preset}'),
                value: k.netSales.toDouble(),
                format: (v) => f.moneyOf(v, cents: false),
                style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.15),
              ),
            ),
          ]),
        ),
        if (k.targetProgress != null)
          RingProgress(
            key: ValueKey('ring${widget.preset}'),
            progress: k.targetProgress!.toDouble(),
            size: 62,
            stroke: 7,
            child: Text(f.pct(k.targetProgress, decimals: 0),
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
          ),
      ]),
      const SizedBox(height: 4),
      Sparkline(
        key: ValueKey('sp${widget.preset}'),
        values: _smooth([for (final d in k.salesByDay) d.$2.toDouble()]),
        color: const Color(0xFFBFF3FF),
        height: 46,
        rtl: rtl,
      ),
    ]);
  }

  Widget _profitCard(BuildContext context) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final k = widget.k;
    final margin = (k.grossMargin?.toDouble() ?? 0).clamp(0.0, 1.0);
    return _face(index: 1, label: l.profitCard, icon: AppIcons.chartLineUp, body: [
      Text(l.kpiGrossProfit, style: const TextStyle(color: Color(0xB3FFFFFF), fontSize: 13)),
      FittedBox(
        fit: BoxFit.scaleDown,
        alignment: AlignmentDirectional.centerStart,
        child: CountUp(
          key: ValueKey('gp${widget.preset}'),
          value: k.grossProfit.toDouble(),
          format: (v) => f.moneyOf(v, cents: false),
          style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.15),
        ),
      ),
      const SizedBox(height: 10),
      Row(children: [
        Flexible(
          child: Text(l.kpiMargin(f.pct(k.grossMargin)),
              maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text('${l.kpiOperatingProfit} ${f.money(k.operatingProfit, compact: true)}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.end,
              style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 12)),
        ),
      ]),
      const SizedBox(height: 8),
      _Bar(value: margin / 0.4, colors: const [Color(0xFFBFF3FF), Colors.white]),
    ]);
  }

  Widget _cashCard(BuildContext context) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final k = widget.k;
    final overdueShare = k.receivables > Decimal.zero ? k.overdueReceivables.toDouble() / k.receivables.toDouble() : 0.0;
    return _face(index: 2, label: l.cashCard, icon: AppIcons.wallet, body: [
      Text(l.kpiCash, style: const TextStyle(color: Color(0xB3FFFFFF), fontSize: 13)),
      FittedBox(
        fit: BoxFit.scaleDown,
        alignment: AlignmentDirectional.centerStart,
        child: CountUp(
          value: k.cashBalance.toDouble(),
          format: (v) => f.moneyOf(v, cents: false),
          style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w800, letterSpacing: -0.8, height: 1.15),
        ),
      ),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(child: _MiniStat(label: l.kpiReceivables, value: f.money(k.receivables, compact: true))),
        Expanded(child: _MiniStat(label: l.kpiPayables, value: f.money(k.payables, compact: true))),
      ]),
      const SizedBox(height: 8),
      _Bar(value: overdueShare, colors: const [Color(0xFFFCA5A5), Color(0xFFFDE68A)]),
    ]);
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.label, required this.value});
  final String label, value;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xB3FFFFFF), fontSize: 11)),
        Text(value, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15)),
      ]);
}

class _Bar extends StatelessWidget {
  const _Bar({required this.value, required this.colors});
  final double value;
  final List<Color> colors;
  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: value.clamp(0.0, 1.0)),
        duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 1100),
        curve: Curves.easeOutCubic,
        builder: (_, v, _) => ClipRRect(
          borderRadius: BorderRadius.circular(6),
          child: Stack(children: [
            Container(height: 6, color: Colors.white.withValues(alpha: 0.18)),
            FractionallySizedBox(
              widthFactor: v,
              child: Container(height: 6, decoration: BoxDecoration(gradient: LinearGradient(colors: colors))),
            ),
          ]),
        ),
      );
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
                  IconBadge(actions[i].$1, color: actions[i].$3, size: 54, solid: i == 0),
                  const SizedBox(height: 8),
                  Text(actions[i].$2,
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Tokens.text)),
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
    Widget orb = Container(
      width: 50,
      height: 50,
      decoration: BoxDecoration(gradient: Tokens.aiGradient, borderRadius: BorderRadius.circular(17), boxShadow: Tokens.glow(Tokens.cyan, strength: 0.5, blur: 18)),
      child: const Icon(AppIcons.autoAwesome, color: Colors.white, size: 26),
    );
    if (!reduceMotion(context)) {
      orb = orb.animate(onPlay: (c) => c.repeat(reverse: true)).scaleXY(begin: 1, end: 1.08, duration: 1200.ms, curve: Curves.easeInOut);
    }
    return Pressable(
      onTap: () => context.push('/advisor/purchase'),
      child: Container(
        padding: const EdgeInsets.all(1.6),
        decoration: BoxDecoration(
          gradient: Tokens.aiGradient,
          borderRadius: BorderRadius.circular(Tokens.radius),
          boxShadow: Tokens.glow(Tokens.blue, strength: 0.3, blur: 26),
        ),
        child: Container(
          padding: const EdgeInsets.all(Tokens.space4),
          decoration: BoxDecoration(gradient: Tokens.glassGradient, borderRadius: BorderRadius.circular(Tokens.radius - 1.6)),
          child: Row(children: [
            orb,
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(l.insightHeadline.toUpperCase(),
                    style: const TextStyle(color: Tokens.cyan, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 0.8)),
                const SizedBox(height: 2),
                Text(count > 0 ? l.insightOrder(count, value) : l.insightAllGood,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, height: 1.35)),
              ]),
            ),
            const SizedBox(width: Tokens.space2),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              decoration: BoxDecoration(gradient: Tokens.heroGradient, borderRadius: BorderRadius.circular(12)),
              child: Text(l.review, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12)),
            ),
          ]),
        ),
      ),
    );
  }
}

// =========================================================== trend chart

/// Interactive chart: switch line / bars, touch to read any day (haptic tick).
class _TrendCard extends ConsumerStatefulWidget {
  const _TrendCard({required this.k});
  final Kpis k;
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

    Widget chart;
    if (empty) {
      chart = SizedBox(height: 190, child: Center(child: Text(l.noData)));
    } else if (_mode == 0) {
      final spots = [for (var i = 0; i < n; i++) FlSpot(xOf(i).toDouble(), data[i].$2.toDouble())]..sort((a, b) => a.x.compareTo(b.x));
      chart = LineChart(
        LineChartData(
          minY: 0,
          maxY: maxY * 1.18,
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => const FlLine(color: Color(0x1AFFFFFF), strokeWidth: 1, dashArray: [4, 4]),
          ),
          borderData: FlBorderData(show: false),
          titlesData: const FlTitlesData(show: false),
          lineTouchData: LineTouchData(
            touchCallback: (e, r) => _tick(r?.lineBarSpots?.firstOrNull?.spotIndex),
            getTouchedSpotIndicator: (bar, idx) => [
              for (final _ in idx)
                TouchedSpotIndicatorData(
                  const FlLine(color: Color(0x8022D3EE), strokeWidth: 1.5, dashArray: [4, 4]),
                  FlDotData(
                    show: true,
                    getDotPainter: (s, p, b, i) => FlDotCirclePainter(radius: 6, color: Colors.white, strokeWidth: 3, strokeColor: Tokens.blue),
                  ),
                ),
            ],
            touchTooltipData: LineTouchTooltipData(
              getTooltipColor: (_) => const Color(0xFF1C3A8F),
              getTooltipItems: (spots) => [
                for (final s in spots)
                  LineTooltipItem('${f.shortDate(data[iOf(s.x)].$1)}\n${f.moneyOf(s.y, compact: true)}', tooltipStyle),
              ],
            ),
          ),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              preventCurveOverShooting: true,
              gradient: const LinearGradient(colors: [Tokens.cyan, Tokens.blue, Tokens.indigo]),
              barWidth: 3.5,
              isStrokeCapRound: true,
              dotData: FlDotData(show: n <= 8),
              shadow: const Shadow(color: Color(0x803B82F6), blurRadius: 12, offset: Offset(0, 6)),
              belowBarData: BarAreaData(
                show: true,
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Tokens.blue.withValues(alpha: 0.35), Tokens.blue.withValues(alpha: 0)],
                ),
              ),
            ),
          ],
        ),
        duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 600),
      );
    } else {
      chart = BarChart(
        BarChartData(
          maxY: maxY * 1.18,
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => const FlLine(color: Color(0x1AFFFFFF), strokeWidth: 1, dashArray: [4, 4]),
          ),
          borderData: FlBorderData(show: false),
          titlesData: const FlTitlesData(show: false),
          barTouchData: BarTouchData(
            touchCallback: (e, r) => _tick(r?.spot?.touchedBarGroupIndex),
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => const Color(0xFF1C3A8F),
              getTooltipItem: (g, gi, rod, ri) =>
                  BarTooltipItem('${f.shortDate(data[iOf(g.x.toDouble())].$1)}\n${f.moneyOf(rod.toY, compact: true)}', tooltipStyle),
            ),
          ),
          barGroups: [
            for (var x = 0; x < n; x++)
              BarChartGroupData(x: x, barRods: [
                BarChartRodData(
                  toY: data[iOf(x.toDouble())].$2.toDouble(),
                  width: math.max(4, 220 / n),
                  borderRadius: BorderRadius.circular(6),
                  gradient: const LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Tokens.royal, Tokens.cyan]),
                  backDrawRodData: BackgroundBarChartRodData(show: true, toY: maxY * 1.18, color: const Color(0x0DFFFFFF)),
                ),
              ]),
          ],
        ),
        duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 600),
      );
    }

    return SoftCard(
      padding: const EdgeInsets.fromLTRB(Tokens.space3, Tokens.space3, Tokens.space3, Tokens.space3),
      child: Column(children: [
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.kpiNetSales, style: const TextStyle(color: Tokens.muted, fontSize: 12)),
              Text(f.money(widget.k.netSales, compact: true), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            ]),
          ),
          SizedBox(
            width: 150,
            child: SlidingSegments(labels: [l.chartLine, l.chartBars], index: _mode, onChanged: (i) => setState(() => _mode = i)),
          ),
        ]),
        const SizedBox(height: Tokens.space3),
        SizedBox(
          height: 190,
          child: AnimatedSwitcher(
            duration: Tokens.medium,
            transitionBuilder: (child, a) => FadeTransition(opacity: a, child: ScaleTransition(scale: Tween(begin: 0.96, end: 1.0).animate(a), child: child)),
            child: KeyedSubtree(key: ValueKey(_mode), child: chart),
          ),
        ),
        if (!empty) ...[
          const SizedBox(height: Tokens.space2),
          Row(children: [
            Text(f.shortDate(data.first.$1), style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Tokens.muted)),
            const Spacer(),
            Text(f.shortDate(data.last.$1), style: Theme.of(context).textTheme.labelSmall?.copyWith(color: Tokens.muted)),
          ]),
        ],
      ]),
    );
  }
}

// ========================================================= top products

class _TopProducts extends StatelessWidget {
  const _TopProducts({required this.k, required this.f});
  final Kpis k;
  final Fmt f;

  @override
  Widget build(BuildContext context) {
    if (k.topProducts.isEmpty) return Text(context.l10n.noData);
    final max = k.topProducts.first.$2.toDouble();
    const colors = [Tokens.cyan, Tokens.blueBright, Tokens.indigo, Tokens.blue, Tokens.ice];
    return Column(children: [
      for (var i = 0; i < k.topProducts.length; i++)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 7),
          child: Row(children: [
            Container(
              width: 30,
              height: 30,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: colors[i].withValues(alpha: 0.16), borderRadius: BorderRadius.circular(10)),
              child: Text('${i + 1}', style: TextStyle(color: colors[i], fontWeight: FontWeight.w800, fontSize: 13)),
            ),
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(
                    child: Text(k.topProducts[i].$1.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                  ),
                  Text(f.money(k.topProducts[i].$2, compact: true), style: const TextStyle(fontWeight: FontWeight.w800)),
                ]),
                const SizedBox(height: 6),
                _Bar(
                  value: max <= 0 ? 0 : k.topProducts[i].$2.toDouble() / max,
                  colors: [colors[i], colors[(i + 1) % colors.length]],
                ),
              ]),
            ),
          ]),
        ).enter(i, dy: 0.1),
    ]);
  }
}
