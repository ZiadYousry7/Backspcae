import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import 'inventory_screen.dart';
import '../../data/ops.dart';

class ProductDetailScreen extends ConsumerWidget {
  const ProductDetailScreen({super.key, required this.productId});
  final String productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final p = ledger.products[productId];
    if (p == null) return Scaffold(appBar: AppBar());
    final qty = ledger.onHand(p.id);
    final st = stockStatusView(l, classifyStock(available: qty, reorderPoint: p.reorderPoint, maxStock: p.maxStock));
    final moves = ledger.movements.where((m) => m.productId == p.id).toList()
      ..sort((a, b) {
        final c = b.date.compareTo(a.date);
        return c != 0 ? c : b.id.compareTo(a.id);
      });
    final supplier = p.supplierId == null ? null : ledger.suppliers[p.supplierId];

    String movLabel(MovementType t) => switch (t) {
          MovementType.opening => l.movOpening,
          MovementType.purchaseReceipt => l.movPurchase,
          MovementType.sale => l.movSale,
          MovementType.saleReturn => l.movReturn,
          MovementType.adjustment => l.movAdjustment,
          MovementType.voidReversal => l.movVoid,
        };

    return Scaffold(
      appBar: AppBar(
        title: Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis),
        actions: [
          IconButton(tooltip: l.edit, icon: const Icon(AppIcons.editOutlined), onPressed: () => context.push('/product/${p.id}/edit')),
        ],
      ),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text('${p.sku} · ${p.category}')),
                StatusChip(label: st.$1, tone: st.$2, icon: st.$3),
              ]),
              const SizedBox(height: Tokens.space2),
              Text('${f.qty(qty)} ${l.pcs}', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
              Text(l.onHand),
              const Divider(height: Tokens.space5),
              ValueRow(l.price, f.money(p.price)),
              ValueRow(l.avgCost, f.money(p.avgCost)),
              ValueRow(l.margin, f.pct(Pricing.grossMargin(p.price, p.avgCost))),
              ValueRow(l.markup, f.pct(Pricing.markup(p.price, p.avgCost))),
              ValueRow(l.stockValue, f.money(roundHalfAway(qty * p.avgCost))),
              ValueRow(l.reorderPoint, '${f.qty(p.reorderPoint)} ${l.pcs}'),
              if (p.caseSize > 1) ValueRow(l.caseSize, f.number(p.caseSize)),
              if (supplier != null) ValueRow(l.supplier, supplier.name),
            ]),
          ),
        ),
        const SizedBox(height: Tokens.space3),
        Wrap(spacing: Tokens.space2, runSpacing: Tokens.space2, children: [
          FilledButton.tonalIcon(
            icon: const Icon(AppIcons.tune),
            label: Text(l.adjustStock),
            onPressed: () => _adjust(context, ref),
          ),
          FilledButton.tonalIcon(
            icon: const Icon(AppIcons.autoAwesome),
            label: Text(l.adviseBuy),
            onPressed: () => context.push('/advisor/purchase'),
          ),
          FilledButton.tonalIcon(
            icon: const Icon(AppIcons.percent),
            label: Text(l.checkDiscount),
            onPressed: () => context.push('/advisor/discount?product=${p.id}'),
          ),
        ]),
        SectionHeader(l.movements),
        Card(
          child: Column(children: [
            for (final m in moves.take(40))
              ListTile(
                dense: true,
                leading: Icon(m.qty > Decimal.zero ? AppIcons.southWest : AppIcons.northEast,
                    color: m.qty > Decimal.zero ? Tokens.positive : Tokens.danger),
                title: Text(movLabel(m.type)),
                subtitle: Text([f.date(m.date), if (m.reason.isNotEmpty && m.reason != 'opening') m.reason].join(' · ')),
                trailing: Text('${m.qty > Decimal.zero ? '+' : ''}${f.qty(m.qty)}',
                    style: const TextStyle(fontWeight: FontWeight.w600)),
              ),
          ]),
        ),
      ]),
    );
  }

  Future<void> _adjust(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final qty = TextEditingController();
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.adjustStock),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          NumberField(controller: qty, label: l.adjustQty, allowNegative: true, helper: l.adjustHint),
          const SizedBox(height: Tokens.space2),
          TextField(controller: reason, decoration: InputDecoration(labelText: l.reason)),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.save)),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final delta = parseDecimal(qty.text);
    if (delta == null) {
      showMessage(context, l.errInvalidAmount, error: true);
      return;
    }
    submitOp(context, ref, Op.stockAdjust(productId, delta, reason.text, date: ref.read(clockProvider)()), success: l.msgSaved);
  }
}
