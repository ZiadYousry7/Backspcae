import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../data/ops.dart';

/// Physical stock count: enter what is on the shelf; only differences are
/// posted (as adjustments with reason "Stock count").
class StockCountScreen extends ConsumerStatefulWidget {
  const StockCountScreen({super.key});
  @override
  ConsumerState<StockCountScreen> createState() => _StockCountScreenState();
}

class _StockCountScreenState extends ConsumerState<StockCountScreen> {
  final Map<String, TextEditingController> _c = {};
  String _query = '';

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, Decimal> get _counted => {
        for (final e in _c.entries) e.key: ?parseDecimal(e.value.text),
      };

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final q = _query.toLowerCase();
    final list = ledger.products.values
        .where((p) => p.active && (p.name.toLowerCase().contains(q) || p.sku.toLowerCase().contains(q)))
        .toList()
      ..sort((a, b) => a.name.compareTo(b.name));
    final counted = _counted;
    final diffs = counted.entries.where((e) => e.value != ledger.onHand(e.key)).length;
    final valueDiff = sumDecimals(counted.entries.map((e) => (e.value - ledger.onHand(e.key)) * ledger.products[e.key]!.avgCost));

    return Scaffold(
      appBar: AppBar(title: Text(l.stockCount)),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, Tokens.space3),
          child: Row(children: [
            Expanded(
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${l.variance}: ${f.number(diffs)}', style: const TextStyle(fontWeight: FontWeight.w700)),
                Text(f.money(valueDiff),
                    style: TextStyle(color: valueDiff < Decimal.zero ? Tokens.danger : Tokens.positive, fontWeight: FontWeight.w600)),
              ]),
            ),
            FilledButton.icon(
              icon: const Icon(AppIcons.clipboardCheck),
              label: Text(l.postCount),
              onPressed: diffs == 0 ? null : () => _post(context),
            ),
          ]),
        ),
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, Tokens.space4), children: [
        Text(l.stockCountHint, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: Tokens.space3),
        TextField(
          decoration: InputDecoration(prefixIcon: const Icon(AppIcons.search), hintText: l.searchProducts),
          onChanged: (v) => setState(() => _query = v),
        ),
        const SizedBox(height: Tokens.space3),
        for (final p in list)
          Builder(builder: (context) {
            final expected = ledger.onHand(p.id);
            final ctrl = _c.putIfAbsent(p.id, TextEditingController.new);
            final v = parseDecimal(ctrl.text);
            final d = v == null ? null : v - expected;
            return Card(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Tokens.space3, Tokens.space2, Tokens.space3, Tokens.space2),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                      Text('${l.expected}: ${f.qty(expected)}', style: const TextStyle(color: Tokens.muted, fontSize: 12)),
                      if (d != null && d != Decimal.zero)
                        Text('${l.variance}: ${d > Decimal.zero ? '+' : ''}${f.qty(d)}',
                            style: TextStyle(color: d < Decimal.zero ? Tokens.danger : Tokens.positive, fontSize: 12, fontWeight: FontWeight.w700)),
                    ]),
                  ),
                  SizedBox(
                    width: 104,
                    child: NumberField(controller: ctrl, label: l.counted, onChanged: (_) => setState(() {})),
                  ),
                ]),
              ),
            );
          }),
      ]),
    );
  }

  Future<void> _post(BuildContext context) async {
    final l = context.l10n;
    if (!await confirmDialog(context, title: l.postCount, message: l.stockCountHint)) return;
    if (!context.mounted) return;
    final counted = _counted;
    final ledger = ref.read(ledgerProvider).ledger!;
    final n = counted.entries.where((e) => e.value != ledger.onHand(e.key)).length;
    if (!submitOp(context, ref, Op.stockCount(counted, reason: l.countReason, date: ref.read(clockProvider)()))) return;
    showSuccess(context, n == 0 ? l.noDifferences : l.countPosted(n));
    context.canPop() ? context.pop() : context.go('/inventory');
  }
}
