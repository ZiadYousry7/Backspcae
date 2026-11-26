import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/advisor.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

(String, Tone, IconData) urgencyView(AppLocalizations l, Urgency u) => switch (u) {
  Urgency.critical => (l.urgencyCritical, Tone.danger, AppIcons.priorityHigh),
  Urgency.high => (l.urgencyHigh, Tone.warning, AppIcons.schedule),
  Urgency.normal => (l.urgencyNormal, Tone.info, AppIcons.eventNote),
  Urgency.none => (l.urgencyNone, Tone.positive, AppIcons.check),
};

(String, Tone) confidenceView(AppLocalizations l, ConfidenceLabel c) => switch (c) {
  ConfidenceLabel.high => (l.confHigh, Tone.positive),
  ConfidenceLabel.medium => (l.confMedium, Tone.warning),
  ConfidenceLabel.low => (l.confLow, Tone.danger),
};

String assumptionText(AppLocalizations l, String code) {
  final parts = code.split(':');
  final arg = parts.length > 1 ? parts[1] : '';
  return switch (parts.first) {
    'no_seasonality' => l.asNoSeasonality,
    'stockout_days_excluded' => l.asStockoutExcluded(arg),
    'lead_time_default' => l.asLeadDefault,
    'short_history_safety_days' => l.asShortHistory(arg),
    'shelf_life_cap' => l.asShelfLifeCap,
    'max_stock_cap' => l.asMaxStockCap,
    _ => code,
  };
}

String missingText(AppLocalizations l, String code) => switch (code) {
  'unit_cost' => l.missUnitCost,
  'lead_time' => l.missLeadTime,
  'moq_or_pack' => l.missMoq,
  'supplier' => l.missSupplier,
  _ => code,
};

class PurchaseAdvisorScreen extends ConsumerStatefulWidget {
  const PurchaseAdvisorScreen({super.key});
  @override
  ConsumerState<PurchaseAdvisorScreen> createState() => _PurchaseAdvisorScreenState();
}

class _PurchaseAdvisorScreenState extends ConsumerState<PurchaseAdvisorScreen> {
  Set<String>? _selected;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final items = ref.watch(advisorProvider);
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final toOrder = items.where((i) => i.result.shouldOrder).toList();
    final rest = items.where((i) => !i.result.shouldOrder).toList();
    _selected ??= {
      for (final i in toOrder)
        if (i.supplier != null && (i.result.urgency == Urgency.critical || i.result.urgency == Urgency.high))
          i.product.id,
    };
    final selectedItems = toOrder.where((i) => _selected!.contains(i.product.id)).toList();
    final selectedValue = sumDecimals(selectedItems.map((i) => i.result.orderValue ?? Decimal.zero));
    final cash = ledger.cashTotal;

    return Scaffold(
      appBar: AppBar(title: Text(l.purchaseAdvisor)),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(Tokens.space3),
          child: FilledButton.icon(
            icon: const Icon(AppIcons.postAdd),
            label: Text('${l.createDraftPos} · ${l.selectedCount(selectedItems.length)}'),
            onPressed: selectedItems.isEmpty
                ? null
                : () {
                    var count = 0;
                    final ok = runPosting(context, ref, (lg) {
                      count = draftOrdersFromAdvice(lg, selectedItems, ref.read(clockProvider)()).length;
                    });
                    if (ok) {
                      showMessage(context, l.draftsCreated(count));
                      context.pop();
                      context.go('/inventory');
                    }
                  },
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, Tokens.space4),
        children: [
          SoftCard(
            gradient: Tokens.heroGradient,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const IconBadge(AppIcons.basketFill, color: Tokens.tealLight, size: 40, onDark: true),
                    const SizedBox(width: Tokens.space3),
                    Expanded(
                      child: Text(
                        l.totalToBuy,
                        style: const TextStyle(color: Color(0xCCFFFFFF), fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Tokens.space3),
                CountUp(
                  value: selectedValue.toDouble(),
                  format: (v) => f.moneyOf(v),
                  style: Theme.of(context).textTheme.headlineMedium
                      ?.copyWith(color: Colors.white, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(l.cashAvailable(f.money(cash)), style: const TextStyle(color: Color(0xCCFFFFFF))),
                if (selectedValue > cash) ...[
                  const SizedBox(height: Tokens.space2),
                  StatusChip(label: l.cashWarning, tone: Tone.danger, icon: AppIcons.warningAmberRounded),
                ],
                const SizedBox(height: Tokens.space3),
                Row(
                  children: [
                    const Icon(AppIcons.verifiedUserOutlined, size: 16, color: Tokens.tealLight),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(l.noAutoSend, style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 12)),
                    ),
                  ],
                ),
              ],
            ),
          ).enter(0),
          if (toOrder.isEmpty) EmptyState(icon: AppIcons.checkCircleOutline, title: l.nothingToOrder),
          for (final it in toOrder) ...[
            const SizedBox(height: Tokens.space3),
            _AdvisorCard(
              item: it,
              f: f,
              selected: _selected!.contains(it.product.id),
              onSelected: it.supplier == null
                  ? null
                  : (v) => setState(() => v ? _selected!.add(it.product.id) : _selected!.remove(it.product.id)),
            ).enter(toOrder.indexOf(it) + 1),
          ],
          if (rest.isNotEmpty) ...[
            SectionHeader('${l.urgencyNone} (${f.number(rest.length)})'),
            for (final it in rest)
              ListTile(
                dense: true,
                title: Text(it.product.name),
                subtitle: Text(
                  '${l.daysCover}: ${it.result.daysOfCover == null ? '—' : l.daysValue(f.number(it.result.daysOfCover!))}',
                ),
                trailing: const Icon(AppIcons.check, color: Tokens.positive),
              ),
          ],
          const SizedBox(height: Tokens.space3),
          Text(l.dataSource(demandWindowDays), style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

class _AdvisorCard extends StatelessWidget {
  const _AdvisorCard({required this.item, required this.f, required this.selected, required this.onSelected});
  final AdvisorItem item;
  final Fmt f;
  final bool selected;
  final ValueChanged<bool>? onSelected;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final r = item.result;
    final u = urgencyView(l, r.urgency);
    final c = confidenceView(l, r.confidence.label);
    final p = item.product;
    final cases = p.caseSize > 1 ? ' (${f.number(r.recommendedQty / p.caseSize)} × ${p.caseSize})' : '';
    final cs = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Tokens.radius),
        boxShadow: Tokens.softShadow(context),
      ),
      child: Material(
        color: cs.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Tokens.radius),
          side: BorderSide(color: cs.outlineVariant),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          children: [
            Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                tilePadding: const EdgeInsetsDirectional.only(start: 4, end: Tokens.space3),
                leading: Checkbox(
                  value: selected,
                  onChanged: onSelected == null ? null : (v) => onSelected!(v ?? false),
                ),
                title: Text(p.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 4),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        StatusChip(label: u.$1, tone: u.$2, icon: u.$3),
                        StatusChip(label: '${l.confidence}: ${c.$1}', tone: c.$2),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '${l.recommendedQty}: ${f.number(r.recommendedQty)} ${l.pcs}$cases',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    Text(
                      '${l.rangeQty(f.number(r.qtyLow), f.number(r.qtyHigh))} · ${l.daysCover}: ${r.daysOfCover == null ? '—' : f.number(r.daysOfCover!, decimals: 1)}',
                    ),
                    if (r.orderValue != null) Text('${l.orderValue}: ${f.money(r.orderValue!)}'),
                    if (item.supplier != null)
                      Text('${l.supplier}: ${item.supplier!.name}')
                    else
                      Text(l.noSupplierWarn, style: const TextStyle(color: Tokens.danger)),
                  ],
                ),
                childrenPadding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, Tokens.space4),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.howCalculated,
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 4),
                  ValueRow(l.avgDemand, '${f.number(r.avgDailyDemand, decimals: 1)} ${l.pcs}'),
                  ValueRow(l.leadTime, f.number(r.leadTimeUsed)),
                  ValueRow(l.onHand, f.qty(item.onHand)),
                  ValueRow(l.inbound, f.qty(item.inbound)),
                  ValueRow(l.safetyStock, f.number(r.safetyStock, decimals: 0)),
                  ValueRow(l.reorderPoint, f.number(r.reorderPoint, decimals: 0)),
                  ValueRow(l.orderUpTo, f.number(r.orderUpTo, decimals: 0)),
                  ValueRow('${l.confidence} (${Confidence.methodVersion})', f.pctD(r.confidence.score)),
                  Text(l.confidenceMethod, style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: Tokens.space2),
                  Text(l.assumptionsLabel, style: const TextStyle(fontWeight: FontWeight.w700)),
                  for (final a in r.assumptions) Text('• ${assumptionText(l, a)}'),
                  if (r.missingInputs.isNotEmpty) ...[
                    const SizedBox(height: Tokens.space2),
                    Text(
                      l.missingInputs,
                      style: const TextStyle(fontWeight: FontWeight.w700, color: Tokens.warning),
                    ),
                    for (final m in r.missingInputs) Text('• ${missingText(l, m)}'),
                  ],
                ],
              ),
            ),
            PositionedDirectional(
              start: 0,
              top: 0,
              bottom: 0,
              child: Container(width: 5, color: u.$2.color(Theme.of(context).colorScheme)),
            ),
          ],
        ),
      ),
    );
  }
}
