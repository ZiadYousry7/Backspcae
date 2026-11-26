import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class DiscountCalculatorScreen extends ConsumerStatefulWidget {
  const DiscountCalculatorScreen({super.key, this.productId});
  final String? productId;
  @override
  ConsumerState<DiscountCalculatorScreen> createState() => _DiscountCalculatorScreenState();
}

class _DiscountCalculatorScreenState extends ConsumerState<DiscountCalculatorScreen> {
  String? _productId;
  final _price = TextEditingController(text: '100');
  final _cost = TextEditingController(text: '70');
  final _baseline = TextEditingController(text: '100');
  final _campaign = TextEditingController(text: '0');
  final _expected = TextEditingController();
  double _discount = 10;

  @override
  void initState() {
    super.initState();
    if (widget.productId != null) _pick(widget.productId);
  }

  @override
  void dispose() {
    for (final c in [_price, _cost, _baseline, _campaign, _expected]) {
      c.dispose();
    }
    super.dispose();
  }

  void _pick(String? id) {
    final p = id == null ? null : ref.read(ledgerProvider).ledger?.products[id];
    setState(() {
      _productId = id;
      if (p != null) {
        _price.text = p.price.toString();
        _cost.text = p.avgCost.toString();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final price = parseDecimal(_price.text);
    final cost = parseDecimal(_cost.text);
    final minMargin = ledger.business.minMargin;
    final r = (price == null || cost == null || price <= Decimal.zero)
        ? null
        : evaluateDiscount(DiscountScenarioInput(
            listPrice: price,
            unitCost: cost,
            discount: Decimal.parse((_discount / 100).toStringAsFixed(4)),
            baselineQty: parseDecimal(_baseline.text),
            fixedCampaignCost: parseDecimal(_campaign.text),
            expectedPromoQty: parseDecimal(_expected.text),
            minMargin: minMargin,
          ));
    void refresh(String _) => setState(() {});

    return Scaffold(
      appBar: AppBar(title: Text(l.discountCalculator)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        DropdownButtonFormField<String?>(
          initialValue: _productId,
          isExpanded: true,
          decoration: InputDecoration(labelText: l.pickProduct),
          items: [
            const DropdownMenuItem<String?>(value: null, child: Text('—')),
            for (final p in ledger.products.values) DropdownMenuItem<String?>(value: p.id, child: Text(p.name, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: _pick,
        ),
        const SizedBox(height: Tokens.space3),
        Row(children: [
          Expanded(child: NumberField(controller: _price, label: l.listPrice, onChanged: refresh)),
          const SizedBox(width: Tokens.space3),
          Expanded(child: NumberField(controller: _cost, label: l.unitCost, onChanged: refresh)),
        ]),
        const SizedBox(height: Tokens.space3),
        Text('${l.discountLabel}: ${f.number(_discount, decimals: 0)}%', style: const TextStyle(fontWeight: FontWeight.w700)),
        Slider(
          value: _discount,
          min: 0,
          max: 50,
          divisions: 50,
          label: '${f.number(_discount, decimals: 0)}%',
          onChanged: (v) => setState(() => _discount = v),
        ),
        Row(children: [
          Expanded(child: NumberField(controller: _baseline, label: l.baselineQty, onChanged: refresh)),
          const SizedBox(width: Tokens.space3),
          Expanded(child: NumberField(controller: _campaign, label: l.campaignCost, onChanged: refresh)),
        ]),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _expected, label: l.expectedQty, helper: l.optional, onChanged: refresh),
        const SizedBox(height: Tokens.space4),
        if (r != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(Tokens.space4),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                ValueRow(l.newPrice, f.money(roundHalfAway(r.netPrice)), bold: true),
                ValueRow(l.marginBefore, f.pct(r.baseMargin)),
                ValueRow(l.marginAfter, f.pct(r.promoMargin), tone: r.belowFloor || r.belowCost ? Tone.danger : Tone.positive),
                ValueRow(l.markup, f.pct(r.promoMarkup)),
                if (r.priceFloor != null)
                  ValueRow(l.priceFloor(f.pct(minMargin, decimals: 0)), f.money(roundHalfAway(r.priceFloor!))),
                const Divider(),
                if (r.belowCost)
                  StatusChip(label: l.belowCostWarn, tone: Tone.danger, icon: AppIcons.dangerousOutlined)
                else ...[
                  ValueRow(l.requiredUplift, f.pct(r.requiredUplift, decimals: 0), bold: true, tone: Tone.warning),
                  if (r.requiredUplift != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: Tokens.space2),
                      child: Text(l.explanationUplift(
                          f.pct(r.requiredUplift, decimals: 0), f.decimal(r.volumeMultiplier!, decimals: 2))),
                    ),
                  if (r.breakEvenQty != null)
                    ValueRow(l.breakEvenQty, f.number(r.breakEvenQty!.toDouble(), decimals: 0)),
                  if (r.belowFloor) StatusChip(label: l.belowFloorWarn, tone: Tone.warning, icon: AppIcons.warningAmberRounded),
                ],
                if (r.incrementalProfit != null) ...[
                  const SizedBox(height: Tokens.space2),
                  ValueRow(l.incrementalProfit, f.money(roundHalfAway(r.incrementalProfit!)),
                      bold: true, tone: r.incrementalProfit! >= Decimal.zero ? Tone.positive : Tone.danger),
                ],
              ]),
            ),
          ),
        const SizedBox(height: Tokens.space3),
        Text(l.scenarioNote, style: Theme.of(context).textTheme.bodySmall),
      ]),
    );
  }
}
