import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../state/storage.dart';
import 'invoice_share.dart';
import 'payment_sheet.dart';
import '../../data/ops.dart';

class InvoiceDetailScreen extends ConsumerWidget {
  const InvoiceDetailScreen({super.key, required this.invoiceId});
  final String invoiceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final now = ref.watch(clockProvider)();
    final inv = ledger.invoices[invoiceId];
    if (inv == null) {
      return Scaffold(appBar: AppBar(), body: EmptyState(icon: AppIcons.searchOff, title: l.errGeneric));
    }
    final isDraft = inv.status == InvoiceStatus.draft;
    final totals = inv.totals ?? ledger.previewTotals(inv.lines, inv.invoiceDiscount);
    final st = invoiceStatus(l, inv, now);
    final customer = inv.customerId == null ? l.walkIn : ledger.customers[inv.customerId]?.name ?? '';
    final pays = ledger.payments.where((p) => p.allocations.containsKey(inv.id)).toList();
    final rets = ledger.returns.where((r) => r.invoiceId == inv.id).toList();

    return Scaffold(
      appBar: AppBar(title: Text(inv.number ?? l.draftInvoice), actions: [
        if (isDraft)
          IconButton(tooltip: l.editDraft, icon: const Icon(AppIcons.pencil), onPressed: () => context.push('/sale/${inv.id}/edit')),
        if (inv.status == InvoiceStatus.confirmed)
          IconButton(tooltip: l.sharePdf, icon: const Icon(AppIcons.shareFile), onPressed: () => _sharePdf(context, ref, inv)),
      ]),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(customer, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
                StatusChip(label: st.$1, tone: st.$2, icon: st.$3),
              ]),
              const SizedBox(height: 4),
              Text('${f.date(inv.date)} · ${l.dueDate(f.date(inv.dueDate))}'),
              if (ref.watch(ledgerProvider).cloud?.pendingTargets.contains(inv.id) ?? false) ...[
                const SizedBox(height: 6),
                StatusChip(label: l.waitingToSync, tone: Tone.info, icon: AppIcons.cloudArrowUp),
              ],
              const SizedBox(height: Tokens.space3),
              Text(f.money(totals.total), style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
              if (!isDraft && inv.status != InvoiceStatus.voided)
                Text('${l.balance}: ${f.money(inv.balance)}',
                    style: TextStyle(color: inv.balance > Decimal.zero ? Tokens.danger : Tokens.positive, fontWeight: FontWeight.w600)),
            ]),
          ),
        ),
        SectionHeader(l.items),
        Card(
          child: Column(children: [
            for (var i = 0; i < inv.lines.length; i++)
              ListTile(
                title: Text(ledger.products[inv.lines[i].productId]?.name ?? ''),
                subtitle: Text(
                    '${f.qty(inv.lines[i].qty)} ${l.pcs} × ${f.money(inv.lines[i].unitPrice)}${inv.lines[i].returnedQty > Decimal.zero ? ' · ${l.returned}: ${f.qty(inv.lines[i].returnedQty)}' : ''}'),
                trailing: Text(f.money(totals.lines[i].net), style: const TextStyle(fontWeight: FontWeight.w600)),
              ),
          ]),
        ),
        const SizedBox(height: Tokens.space3),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(children: [
              ValueRow(l.gross, f.money(totals.gross)),
              ValueRow(l.discount, '− ${f.money(totals.discount)}'),
              ValueRow(l.net, f.money(totals.net)),
              if (totals.tax > Decimal.zero) ValueRow(l.tax, f.money(totals.tax)),
              const Divider(),
              ValueRow(l.total, f.money(totals.total), bold: true),
              ValueRow(l.grossProfitLabel, '${f.money(totals.grossProfit)} · ${f.pct(totals.margin)}'),
              if (!isDraft) ...[
                ValueRow(l.paid, f.money(inv.paid)),
                if (inv.returnedValue > Decimal.zero) ValueRow(l.returned, f.money(inv.returnedValue)),
                ValueRow(l.balance, f.money(inv.balance), bold: true),
              ],
            ]),
          ),
        ),
        if (pays.isNotEmpty || rets.isNotEmpty) ...[
          SectionHeader(l.payments),
          Card(
            child: Column(children: [
              for (final p in pays)
                ListTile(
                  leading: Icon(p.inflow ? AppIcons.callReceived : AppIcons.callMade, color: p.inflow ? Tokens.positive : Tokens.danger),
                  title: Text('${methodLabel(l, p.method)} · ${ledger.accounts[p.accountId]?.name ?? ''}'),
                  subtitle: Text(f.date(p.date)),
                  trailing: Text(f.money(p.allocations[inv.id]!)),
                ),
              for (final r in rets)
                ListTile(
                  leading: const Icon(AppIcons.assignmentReturnOutlined),
                  title: Text('${l.returned}: ${ledger.products[r.productId]?.name ?? ''} × ${f.qty(r.qty)}'),
                  subtitle: Text('${f.date(r.date)} · ${r.reason}'),
                  trailing: Text(f.money(r.netValue)),
                ),
            ]),
          ),
        ],
        const SizedBox(height: Tokens.space5),
        if (isDraft) ...[
          OutlinedButton.icon(
            icon: const Icon(AppIcons.pencil),
            label: Text(l.editDraft),
            onPressed: () => context.push('/sale/${inv.id}/edit'),
          ),
          const SizedBox(height: Tokens.space2),
          FilledButton.icon(
            icon: const Icon(AppIcons.check),
            label: Text(l.confirmSale),
            onPressed: () async {
              if (!await confirmDialog(context, title: l.confirmSale, message: l.confirmSaleHint)) return;
              if (!context.mounted) return;
              submitOp(context, ref, Op.saleConfirm(inv.id), success: l.msgSaved);
            },
          ),
          const SizedBox(height: Tokens.space2),
          OutlinedButton.icon(
            icon: const Icon(AppIcons.deleteOutline),
            label: Text(l.discardDraft),
            onPressed: () {
              if (submitOp(context, ref, Op.saleDiscard(inv.id))) context.pop();
            },
          ),
        ],
        if (inv.status == InvoiceStatus.confirmed) ...[
          Row(children: [
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(AppIcons.whatsapp),
                label: Text(l.shareWhatsApp, overflow: TextOverflow.ellipsis),
                onPressed: () => _whatsApp(context, ref, inv),
              ),
            ),
            const SizedBox(width: Tokens.space2),
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(AppIcons.filePdf),
                label: Text(l.sharePdf, overflow: TextOverflow.ellipsis),
                onPressed: () => _sharePdf(context, ref, inv),
              ),
            ),
            const SizedBox(width: Tokens.space2),
            IconButton.outlined(tooltip: l.printInvoice, icon: const Icon(AppIcons.printer), onPressed: () => _sharePdf(context, ref, inv, print: true)),
          ]),
          const SizedBox(height: Tokens.space2),
        ],
        if (inv.isOpen) ...[
          FilledButton.icon(
            icon: const Icon(AppIcons.paymentsOutlined),
            label: Text(l.recordPayment),
            onPressed: () => showPaymentSheet(context, ref, invoiceId: inv.id, openBalance: inv.balance),
          ),
          const SizedBox(height: Tokens.space2),
        ],
        if (inv.status == InvoiceStatus.confirmed) ...[
          OutlinedButton.icon(
            icon: const Icon(AppIcons.assignmentReturnOutlined),
            label: Text(l.returnItems),
            onPressed: () => _return(context, ref, inv),
          ),
          const SizedBox(height: Tokens.space2),
          if (inv.paid == Decimal.zero && inv.returnedValue == Decimal.zero)
            TextButton.icon(
              icon: const Icon(AppIcons.block, color: Tokens.danger),
              label: Text(l.voidInvoice, style: const TextStyle(color: Tokens.danger)),
              onPressed: () async {
                if (!await confirmDialog(context, title: l.voidInvoice, message: l.voidConfirm)) return;
                if (!context.mounted) return;
                submitOp(context, ref, Op.saleVoid(inv.id), success: l.msgSaved);
              },
            ),
        ],
      ]),
    );
  }

  Future<void> _whatsApp(BuildContext context, WidgetRef ref, SalesInvoice inv) async {
    final l = context.l10n;
    final ledger = ref.read(ledgerProvider).ledger!;
    final text = invoiceMessage(ledger: ledger, inv: inv, l: l, f: ref.read(fmtProvider));
    final phone = inv.customerId == null ? '' : ledger.customers[inv.customerId]?.phone ?? '';
    var opened = false;
    try {
      opened = await openWhatsApp(phone: phone, text: text);
    } catch (e) {
      ref.read(storageProvider).logError('whatsapp: $e');
    }
    if (!opened && context.mounted) {
      await showShareTextSheet(context, ref, title: l.shareWhatsApp, filename: '${inv.number}.txt', mimeType: 'text/plain', content: text);
    }
  }

  Future<void> _sharePdf(BuildContext context, WidgetRef ref, SalesInvoice inv, {bool print = false}) async {
    final l = context.l10n;
    final origin = shareOrigin(context);
    try {
      final bytes = await buildInvoicePdf(ledger: ref.read(ledgerProvider).ledger!, inv: inv, l: l, f: ref.read(fmtProvider));
      final name = inv.number ?? 'invoice';
      print ? await printInvoicePdf(bytes, name) : await shareInvoicePdf(bytes, name, origin: origin);
    } catch (e) {
      ref.read(storageProvider).logError('invoice pdf: $e');
      if (context.mounted) showMessage(context, l.errGeneric, error: true);
    }
  }

  Future<void> _return(BuildContext context, WidgetRef ref, SalesInvoice inv) async {
    final l = context.l10n;
    final ledger = ref.read(ledgerProvider).ledger!;
    final returnable = inv.lines.where((x) => x.qty - x.returnedQty > Decimal.zero).toList();
    if (returnable.isEmpty) return;
    var productId = returnable.first.productId;
    var restock = true;
    final qty = TextEditingController(text: '1');
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => AlertDialog(
          title: Text(l.returnItems),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              DropdownButtonFormField<String>(
                initialValue: productId,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.selectProduct),
                items: [
                  for (final x in returnable)
                    DropdownMenuItem(value: x.productId, child: Text(ledger.products[x.productId]?.name ?? '', overflow: TextOverflow.ellipsis)),
                ],
                onChanged: (v) => set(() => productId = v ?? productId),
              ),
              const SizedBox(height: Tokens.space2),
              NumberField(controller: qty, label: '${l.qty} (${l.pcs})'),
              const SizedBox(height: Tokens.space2),
              TextField(controller: reason, decoration: InputDecoration(labelText: l.reason)),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: restock,
                title: Text(l.restock),
                onChanged: (v) => set(() => restock = v),
              ),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.confirm)),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    final q = parseDecimal(qty.text);
    if (q == null) {
      showMessage(context, l.errInvalidAmount, error: true);
      return;
    }
    if (reason.text.trim().isEmpty) {
      showMessage(context, l.errReasonRequired, error: true);
      return;
    }
    submitOp(
      context,
      ref,
      Op.saleReturn(
        invoiceId: inv.id,
        productId: productId,
        qty: q,
        restock: restock,
        reason: reason.text,
        refundAccountId: ledger.accounts.keys.first,
        date: ref.read(clockProvider)(),
      ),
      success: l.msgSaved,
    );
  }
}
