import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/ledger.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

/// Add or edit a product. Opening stock is only offered on creation
/// (afterwards stock changes only through documents or adjustments).
class ProductEditorScreen extends ConsumerStatefulWidget {
  const ProductEditorScreen({super.key, this.productId});
  final String? productId;
  @override
  ConsumerState<ProductEditorScreen> createState() => _ProductEditorScreenState();
}

class _ProductEditorScreenState extends ConsumerState<ProductEditorScreen> {
  final _name = TextEditingController();
  final _sku = TextEditingController();
  final _category = TextEditingController();
  final _price = TextEditingController();
  final _cost = TextEditingController();
  final _case = TextEditingController(text: '1');
  final _opening = TextEditingController();
  final _rop = TextEditingController();
  final _lead = TextEditingController();
  final _moq = TextEditingController();
  final _shelf = TextEditingController();
  String? _supplierId;
  bool _loaded = false;

  bool get _isNew => widget.productId == null;

  @override
  void dispose() {
    for (final c in [_name, _sku, _category, _price, _cost, _case, _opening, _rop, _lead, _moq, _shelf]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    if (!_loaded && !_isNew) {
      final p = ledger.products[widget.productId]!;
      _name.text = p.name;
      _sku.text = p.sku;
      _category.text = p.category;
      _price.text = p.price.toString();
      _cost.text = p.avgCost.toString();
      _case.text = '${p.caseSize}';
      _rop.text = p.reorderPoint.toString();
      _lead.text = p.leadTimeDays?.toString() ?? '';
      _moq.text = p.moq > 0 ? '${p.moq}' : '';
      _shelf.text = p.shelfLifeDays?.toString() ?? '';
      _supplierId = p.supplierId;
    }
    _loaded = true;
    int? asInt(TextEditingController c) => parseDecimal(c.text)?.toBigInt().toInt();

    return Scaffold(
      appBar: AppBar(title: Text(_isNew ? l.addProduct : l.edit)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        TextField(controller: _name, decoration: InputDecoration(labelText: l.productName)),
        const SizedBox(height: Tokens.space3),
        Row(children: [
          Expanded(child: TextField(controller: _sku, decoration: InputDecoration(labelText: l.sku))),
          const SizedBox(width: Tokens.space3),
          Expanded(child: TextField(controller: _category, decoration: InputDecoration(labelText: l.category))),
        ]),
        const SizedBox(height: Tokens.space3),
        Row(children: [
          Expanded(child: NumberField(controller: _price, label: l.sellingPrice, suffix: f.currencyLabel, onChanged: (_) => setState(() {}))),
          const SizedBox(width: Tokens.space3),
          Expanded(
              child: _isNew
                  ? NumberField(controller: _cost, label: l.unitCost, suffix: f.currencyLabel, onChanged: (_) => setState(() {}))
                  : InputDecorator(decoration: InputDecoration(labelText: l.avgCost), child: Text(f.money(Decimal.parse(_cost.text))))),
        ]),
        Builder(builder: (_) {
          final price = parseDecimal(_price.text);
          final cost = parseDecimal(_cost.text);
          if (price == null || cost == null) return const SizedBox(height: Tokens.space3);
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: Tokens.space2),
            child: Text('${l.margin}: ${f.pct(Pricing.grossMargin(price, cost))} · ${l.markup}: ${f.pct(Pricing.markup(price, cost))}'),
          );
        }),
        Row(children: [
          Expanded(child: NumberField(controller: _case, label: l.caseSize)),
          const SizedBox(width: Tokens.space3),
          Expanded(child: _isNew ? NumberField(controller: _opening, label: l.openingStock) : NumberField(controller: _rop, label: l.reorderPoint)),
        ]),
        if (_isNew) ...[
          const SizedBox(height: Tokens.space3),
          NumberField(controller: _rop, label: l.reorderPoint),
        ],
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<String?>(
          initialValue: _supplierId,
          decoration: InputDecoration(labelText: l.supplier),
          items: [
            DropdownMenuItem<String?>(value: null, child: Text(l.optional)),
            for (final s in ledger.suppliers.values) DropdownMenuItem<String?>(value: s.id, child: Text(s.name)),
          ],
          onChanged: (v) => setState(() => _supplierId = v),
        ),
        const SizedBox(height: Tokens.space3),
        Row(children: [
          Expanded(child: NumberField(controller: _lead, label: l.leadTime)),
          const SizedBox(width: Tokens.space3),
          Expanded(child: NumberField(controller: _moq, label: l.moq)),
        ]),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _shelf, label: l.shelfLife),
        const SizedBox(height: Tokens.space5),
        FilledButton(
          onPressed: () {
            final price = parseDecimal(_price.text);
            final cost = parseDecimal(_cost.text);
            if (price == null || cost == null) {
              showMessage(context, l.errInvalidAmount, error: true);
              return;
            }
            final ok = runPosting(context, ref, (lg) {
              if (_isNew) {
                lg.addProduct(
                  name: _name.text,
                  sku: _sku.text,
                  category: _category.text,
                  price: price,
                  cost: cost,
                  caseSize: asInt(_case) ?? 1,
                  openingQty: parseDecimal(_opening.text),
                  reorderPoint: parseDecimal(_rop.text),
                  supplierId: _supplierId,
                  leadTimeDays: asInt(_lead),
                  moq: asInt(_moq) ?? 0,
                  shelfLifeDays: asInt(_shelf),
                  date: ref.read(clockProvider)(),
                );
              } else {
                if (_name.text.trim().isEmpty) throw PostingException('name_required');
                if (price < Decimal.zero) throw PostingException('invalid_amount');
                final p = lg.products[widget.productId]!;
                p
                  ..name = _name.text.trim()
                  ..sku = _sku.text.trim()
                  ..category = _category.text.trim()
                  ..price = price
                  ..caseSize = (asInt(_case) ?? 1).clamp(1, 100000)
                  ..reorderPoint = parseDecimal(_rop.text) ?? Decimal.zero
                  ..supplierId = _supplierId
                  ..leadTimeDays = asInt(_lead)
                  ..moq = asInt(_moq) ?? 0
                  ..shelfLifeDays = asInt(_shelf);
              }
            }, success: l.msgSaved);
            if (ok) context.canPop() ? context.pop() : context.go('/home');
          },
          child: Text(l.save),
        ),
      ]),
    );
  }
}
