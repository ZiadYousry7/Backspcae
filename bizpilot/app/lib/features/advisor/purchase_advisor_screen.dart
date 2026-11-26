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
      Urgency.critical => (l.urgencyCritical, Tone.danger, Icons.priority_high),
      Urgency.high => (l.urgencyHigh, Tone.warning, Icons.schedule),
      Urgency.normal => (l.urgencyNormal, Tone.info, Icons.event_note),
      Urgency.none => (l.urgencyNone, Tone.positive, Icons.check),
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
        if (i.supplier != null && (i.result.urgency == Urgency.critical || i.result.urgency == Urgency.high)) i.product.id,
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
            icon: const Icon(Icons.post_add),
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
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.totalToBuy, style: Theme.of(context).textTheme.labelLarge),
              Text(f.money(selectedValue), style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
              Text(l.cashAvailable(f.money(cash))),
              if (selectedValue > cash) ...[
                const SizedBox(height: Tokens.space2),
                StatusChip(label: l.cashWarning, tone: Tone.danger, icon: Icons.warning_amber_rounded),
              ],
              const SizedBox(height: Tokens.space3),
              Row(children: [
                const Icon(Icons.verified_user_outlined, size: 16),
                const SizedBox(width: 6),
                Expanded(child: Text(l.noAutoSend, style: Theme.of(context).textTheme.bodySmall)),
              ]),
            ]),
          ),
        ),
        if (toOrder.isEmpty) EmptyState(icon: Icons.check_circle_outline, title: l.nothingToOrder),
        for (final it in toOrder) ...[
          const SizedBox(height: Tokens.space3),
          _AdvisorCard(
            item: it,
            f: f,
            selected: _selected!.contains(it.product.id),
            onSelected: it.supplier == null
                ? null
                : (v) => setState(() => v ? _selected!.add(it.product.id) : _selected!.remove(it.product.id)),
          ),
        ],
        if (rest.isNotEmpty) ...[
          SectionHeader('${l.urgencyNone} (${f.number(rest.length)})'),
          for (final it in rest)
            ListTile(
              dense: true,
              title: Text(it.product.name),
              subtitle: Text('${l.daysCover}: ${it.result.daysOfCover == null ? '—' : l.daysValue(f.number(it.result.daysOfCover!))}'),
              trailing: const Icon(Icons.check, color: Tokens.positive),
            ),
        ],
        const SizedBox(height: Tokens.space3),
        Text(l.dataSource(demandWindowDays), style: Theme.of(context).textTheme.bodySmall),
      ]),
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
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsetsDirectional.only(start: 4, end: Tokens.space3),
          leading: Checkbox(value: selected, onChanged: onSelected == null ? null : (v) => onSelected!(v ?? false)),
          title: Text(p.name, style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const SizedBox(height: 4),
            Wrap(spacing: 6, runSpacing: 4, children: [
              StatusChip(label: u.$1, tone: u.$2, icon: u.$3),
              StatusChip(label: '${l.confidence}: ${c.$1}', tone: c.$2),
            ]),
            const SizedBox(height: 6),
            Text('${l.recommendedQty}: ${f.number(r.recommendedQty)} ${l.pcs}$cases',
                style: const TextStyle(fontWeight: FontWeight.w600)),
            Text('${l.rangeQty(f.number(r.qtyLow), f.number(r.qtyHigh))} · ${l.daysCover}: ${r.daysOfCover == null ? '—' : f.number(r.daysOfCover!, decimals: 1)}'),
            if (r.orderValue != null) Text('${l.orderValue}: ${f.money(r.orderValue!)}'),
            if (item.supplier != null) Text('${l.supplier}: ${item.supplier!.name}') else Text(l.noSupplierWarn, style: const TextStyle(color: Tokens.danger)),
          ]),
          childrenPadding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, Tokens.space4),
          expandedCrossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l.howCalculated, style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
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
              Text(l.missingInputs, style: const TextStyle(fontWeight: FontWeight.w700, color: Tokens.warning)),
              for (final m in r.missingInputs) Text('• ${missingText(l, m)}'),
            ],
          ],
        ),
      ),
    );
  }
}
