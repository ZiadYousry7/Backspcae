import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import 'inventory_screen.dart';

class PoDetailScreen extends ConsumerWidget {
  const PoDetailScreen({super.key, required this.poId});
  final String poId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final po = ledger.purchaseOrders[poId];
    if (po == null) return Scaffold(appBar: AppBar());
    final s = poStatusView(l, po.status);
    final supplier = ledger.suppliers[po.supplierId];
    return Scaffold(
      appBar: AppBar(title: Text(po.number)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(supplier?.name ?? '', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
                StatusChip(label: s.$1, tone: s.$2),
              ]),
              Text(f.date(po.date)),
              if (po.fromAdvisor) ...[
                const SizedBox(height: 6),
                StatusChip(label: l.fromAdvisor, tone: Tone.info, icon: AppIcons.autoAwesome),
              ],
              const Divider(height: Tokens.space5),
              ValueRow(l.orderValue, f.money(po.orderValue), bold: true),
              if (po.status == PoStatus.received) ...[
                ValueRow(l.paid, f.money(po.paid)),
                ValueRow(l.payable, f.money(po.payable), bold: true, tone: po.payable > Decimal.zero ? Tone.warning : Tone.positive),
              ],
            ]),
          ),
        ),
        SectionHeader(l.items),
        Card(
          child: Column(children: [
            for (final line in po.lines)
              ListTile(
                title: Text(ledger.products[line.productId]?.name ?? ''),
                subtitle: Text('${f.qty(line.qty)} ${l.pcs} × ${f.money(line.unitCost)}'),
                trailing: Text(f.money(roundHalfAway(line.qty * line.unitCost)), style: const TextStyle(fontWeight: FontWeight.w600)),
              ),
          ]),
        ),
        const SizedBox(height: Tokens.space4),
        if (po.status == PoStatus.draft) ...[
          Text(l.poApproveHint, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Tokens.space2),
          FilledButton.icon(
            icon: const Icon(AppIcons.verifiedOutlined),
            label: Text(l.approve),
            onPressed: () => runPosting(context, ref, (lg) => lg.approvePurchaseOrder(po.id), success: l.msgSaved),
          ),
        ],
        if (po.status == PoStatus.approved) ...[
          Text(l.receiveHint, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Tokens.space2),
          FilledButton.icon(
            icon: const Icon(AppIcons.moveToInboxOutlined),
            label: Text(l.receiveGoods),
            onPressed: () => runPosting(context, ref, (lg) => lg.receivePurchaseOrder(po.id, date: ref.read(clockProvider)()),
                success: l.msgSaved),
          ),
        ],
        if (po.status == PoStatus.draft || po.status == PoStatus.approved) ...[
          const SizedBox(height: Tokens.space2),
          TextButton(
            onPressed: () => runPosting(context, ref, (lg) => lg.cancelPurchaseOrder(po.id), success: l.msgSaved),
            child: Text(l.cancelPo),
          ),
        ],
        if (po.status == PoStatus.received && po.payable > Decimal.zero)
          FilledButton.icon(
            icon: const Icon(AppIcons.paymentsOutlined),
            label: Text(l.paySupplier),
            onPressed: () => _pay(context, ref, po),
          ),
      ]),
    );
  }

  Future<void> _pay(BuildContext context, WidgetRef ref, PurchaseOrder po) async {
    final l = context.l10n;
    final ledger = ref.read(ledgerProvider).ledger!;
    final amount = TextEditingController(text: po.payable.toString());
    var accountId = ledger.accounts.values.firstWhere((a) => a.kind == AccountKind.bank, orElse: () => ledger.accounts.values.first).id;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => AlertDialog(
          title: Text(l.paySupplier),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            NumberField(controller: amount, label: l.amount),
            const SizedBox(height: Tokens.space2),
            DropdownButtonFormField<String>(
              initialValue: accountId,
              decoration: InputDecoration(labelText: l.account),
              items: [for (final a in ledger.accounts.values) DropdownMenuItem(value: a.id, child: Text(a.name))],
              onChanged: (v) => set(() => accountId = v ?? accountId),
            ),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.confirm)),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    final a = parseDecimal(amount.text);
    if (a == null) {
      showMessage(context, l.errInvalidAmount, error: true);
      return;
    }
    runPosting(context, ref, (lg) => lg.paySupplier(poId: po.id, amount: a, accountId: accountId, date: ref.read(clockProvider)()),
        success: l.msgPaymentRecorded);
  }
}
