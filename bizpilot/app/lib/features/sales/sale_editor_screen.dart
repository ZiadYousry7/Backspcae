import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/ledger.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class SaleEditorScreen extends ConsumerStatefulWidget {
  const SaleEditorScreen({super.key, this.customerId, this.invoiceId});
  final String? customerId;

  /// When set, edits this existing draft instead of creating a new sale.
  final String? invoiceId;
  @override
  ConsumerState<SaleEditorScreen> createState() => _SaleEditorScreenState();
}

class _SaleEditorScreenState extends ConsumerState<SaleEditorScreen> {
  late String? _customerId = widget.customerId;
  final List<InvoiceLine> _lines = [];
  final _invDiscount = TextEditingController();
  late DateTime _date = ref.read(clockProvider)();

  @override
  void initState() {
    super.initState();
    final id = widget.invoiceId;
    final draft = id == null ? null : ref.read(ledgerProvider).ledger?.invoices[id];
    if (draft != null && draft.status == InvoiceStatus.draft) {
      _customerId = draft.customerId;
      _date = draft.date;
      _lines.addAll(draft.lines.map((x) => InvoiceLine(productId: x.productId, qty: x.qty, unitPrice: x.unitPrice, discount: x.discount)));
      if (draft.invoiceDiscount > Decimal.zero) _invDiscount.text = draft.invoiceDiscount.toString();
    }
  }

  @override
  void dispose() {
    _invDiscount.dispose();
    super.dispose();
  }

  Decimal get _invoiceDiscount => parseDecimal(_invDiscount.text) ?? Decimal.zero;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final totals = ledger.previewTotals(_lines, _invoiceDiscount);
    final biz = ledger.business;
    return Scaffold(
      appBar: AppBar(title: Text(widget.invoiceId == null ? l.newSale : l.editDraft)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        DateField(value: _date, format: f.date, onChanged: (d) => setState(() => _date = pickedDay(d, ref.read(clockProvider)()))),
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<String?>(
          initialValue: _customerId,
          decoration: InputDecoration(labelText: l.customer, prefixIcon: const Icon(AppIcons.personOutline)),
          items: [
            DropdownMenuItem<String?>(value: null, child: Text(l.walkIn)),
            for (final c in ledger.customers.values) DropdownMenuItem<String?>(value: c.id, child: Text(c.name)),
          ],
          onChanged: (v) => setState(() => _customerId = v),
        ),
        SectionHeader(l.items, action: l.addItem, onAction: () => _addLine(context)),
        if (_lines.isEmpty)
          Card(
            child: InkWell(
              onTap: () => _addLine(context),
              child: Padding(
                padding: const EdgeInsets.all(Tokens.space5),
                child: Column(children: [
                  const Icon(AppIcons.addShoppingCart, size: 32),
                  const SizedBox(height: Tokens.space2),
                  Text(l.addItem),
                ]),
              ),
            ),
          )
        else
          Card(
            child: Column(children: [
              for (var i = 0; i < _lines.length; i++)
                ListTile(
                  title: Text(ledger.products[_lines[i].productId]!.name),
                  subtitle: Text(
                      '${f.qty(_lines[i].qty)} ${l.pcs} × ${f.money(_lines[i].unitPrice)}${_lines[i].discount > Decimal.zero ? ' · −${f.pct(_lines[i].discount, decimals: 0)}' : ''}'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    Text(f.money(totals.lines[i].net + totals.lines[i].invoiceDiscount),
                        style: const TextStyle(fontWeight: FontWeight.w600)),
                    IconButton(
                      tooltip: l.cancel,
                      icon: const Icon(AppIcons.close),
                      onPressed: () => setState(() => _lines.removeAt(i)),
                    ),
                  ]),
                ),
            ]),
          ),
        const SizedBox(height: Tokens.space3),
        NumberField(
          controller: _invDiscount,
          label: l.invoiceDiscount,
          suffix: f.currencyLabel,
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: Tokens.space3),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(children: [
              ValueRow(l.gross, f.money(totals.gross)),
              ValueRow(l.discount, '− ${f.money(totals.discount)}'),
              ValueRow(l.net, f.money(totals.net)),
              if (biz.taxMode != TaxMode.none) ValueRow(l.tax, f.money(totals.tax)),
              const Divider(),
              ValueRow(l.total, f.money(totals.total), bold: true),
              ValueRow(l.estMargin, f.pct(totals.margin),
                  tone: (totals.margin ?? Decimal.zero) < biz.minMargin ? Tone.warning : Tone.positive),
            ]),
          ),
        ),
        const SizedBox(height: Tokens.space3),
        Text(l.confirmSaleHint, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: Tokens.space4),
        Row(children: [
          Expanded(
            child: OutlinedButton(
              onPressed: _lines.isEmpty ? null : () => _save(context, confirm: false),
              child: Text(l.saveDraft),
            ),
          ),
          const SizedBox(width: Tokens.space3),
          Expanded(
            child: FilledButton(
              onPressed: _lines.isEmpty ? null : () => _save(context, confirm: true),
              child: Text(l.confirmSale),
            ),
          ),
        ]),
      ]),
    );
  }

  void _save(BuildContext context, {required bool confirm}) {
    final l = context.l10n;
    String? number;
    String? id;
    final editing = widget.invoiceId;
    List<InvoiceLine> lines() => [
          for (final x in _lines) InvoiceLine(productId: x.productId, qty: x.qty, unitPrice: x.unitPrice, discount: x.discount),
        ];
    final ok = runPosting(context, ref, (lg) {
      if (editing != null) {
        lg.updateDraft(editing, customerId: _customerId, date: _date, lines: lines(), invoiceDiscount: _invoiceDiscount);
        id = editing;
        if (confirm) number = lg.confirmInvoice(editing).number;
        return;
      }
      final inv = lg.createDraftInvoice(customerId: _customerId, date: _date, lines: lines(), invoiceDiscount: _invoiceDiscount);
      id = inv.id;
      if (confirm) {
        try {
          number = lg.confirmInvoice(inv.id).number;
        } on PostingException {
          lg.discardDraft(inv.id);
          rethrow;
        }
      }
    });
    if (!ok) return;
    showSuccess(context, number != null ? l.msgInvoiceConfirmed(number!) : l.msgSaved);
    if (editing != null) {
      context.canPop() ? context.pop() : context.go('/invoice/$editing');
      return;
    }
    if (context.canPop()) context.pop();
    if (id != null) context.push('/invoice/$id');
  }

  Future<void> _addLine(BuildContext context) async {
    final line = await showModalBottomSheet<InvoiceLine>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _AddLineSheet(),
    );
    if (line != null) setState(() => _lines.add(line));
  }
}

class _AddLineSheet extends ConsumerStatefulWidget {
  const _AddLineSheet();
  @override
  ConsumerState<_AddLineSheet> createState() => _AddLineSheetState();
}

class _AddLineSheetState extends ConsumerState<_AddLineSheet> {
  Product? _product;
  String _query = '';
  bool _cases = true;
  final _qty = TextEditingController(text: '1');
  final _price = TextEditingController();
  final _disc = TextEditingController(text: '0');

  @override
  void dispose() {
    _qty.dispose();
    _price.dispose();
    _disc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final height = MediaQuery.of(context).size.height * 0.8;
    if (_product == null) {
      final items = ledger.products.values
          .where((p) => p.active && (p.name.toLowerCase().contains(_query.toLowerCase()) || p.sku.toLowerCase().contains(_query.toLowerCase())))
          .toList();
      return SizedBox(
        height: height,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Tokens.space4),
            child: TextField(
              autofocus: false,
              decoration: InputDecoration(prefixIcon: const Icon(AppIcons.search), hintText: l.searchProducts),
              onChanged: (v) => setState(() => _query = v),
            ),
          ),
          Expanded(
            child: ListView(children: [
              for (final p in items)
                ListTile(
                  title: Text(p.name),
                  subtitle: Text('${p.sku} · ${l.inStock(f.qty(ledger.onHand(p.id)))}'),
                  trailing: Text(f.money(p.price)),
                  onTap: () => setState(() {
                    _product = p;
                    _price.text = p.price.toString();
                    _cases = p.caseSize > 1;
                  }),
                ),
            ]),
          ),
        ]),
      );
    }
    final p = _product!;
    return Padding(
      padding: EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, MediaQuery.of(context).viewInsets.bottom + Tokens.space5),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(p.name, style: Theme.of(context).textTheme.titleLarge),
        Text(l.inStock(f.qty(ledger.onHand(p.id)))),
        const SizedBox(height: Tokens.space3),
        if (p.caseSize > 1)
          SegmentedButton<bool>(
            segments: [
              ButtonSegment(value: false, label: Text(l.unitPiece)),
              ButtonSegment(value: true, label: Text(l.unitCase(p.caseSize))),
            ],
            selected: {_cases},
            onSelectionChanged: (s) => setState(() => _cases = s.first),
          ),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _qty, label: l.qty),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _price, label: l.sellingPrice, suffix: f.currencyLabel),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _disc, label: l.discountPct, suffix: '%'),
        const SizedBox(height: Tokens.space4),
        FilledButton(
          onPressed: () {
            final q = parseDecimal(_qty.text);
            final price = parseDecimal(_price.text);
            final disc = parseDecimal(_disc.text) ?? Decimal.zero;
            if (q == null || q <= Decimal.zero || price == null || price < Decimal.zero) {
              showMessage(context, l.errInvalidAmount, error: true);
              return;
            }
            if (disc < Decimal.zero || disc >= Decimal.fromInt(100)) {
              showMessage(context, l.errInvalidDiscount, error: true);
              return;
            }
            final baseQty = _cases && p.caseSize > 1 ? q * Decimal.fromInt(p.caseSize) : q;
            Navigator.pop(
              context,
              InvoiceLine(
                productId: p.id,
                qty: baseQty,
                unitPrice: price,
                discount: safeDiv(disc, Decimal.fromInt(100)),
              ),
            );
          },
          child: Text(l.add),
        ),
      ]),
    );
  }
}
