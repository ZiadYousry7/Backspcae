import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../data/ops.dart';

class SuppliersScreen extends ConsumerWidget {
  const SuppliersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final list = ledger.suppliers.values.toList();
    return Scaffold(
      appBar: AppBar(title: Text(l.suppliers)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _edit(context, ref),
        icon: const Icon(AppIcons.add),
        label: Text(l.addSupplier),
      ),
      body: list.isEmpty
          ? EmptyState(icon: AppIcons.localShippingOutlined, title: l.noSuppliers)
          : ListView.separated(
              itemCount: list.length,
              separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16),
              itemBuilder: (context, i) {
                final s = list[i];
                return ListTile(
                  onTap: () => _edit(context, ref, s),
                  leading: const CircleAvatar(child: Icon(AppIcons.localShippingOutlined)),
                  title: Text(s.name),
                  subtitle: Text('${s.phone} · ${l.leadTime}: ${f.number(s.leadTimeDays)} · ${l.termsDays}: ${f.number(s.termsDays)}'),
                  trailing: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(l.payable, style: Theme.of(context).textTheme.labelSmall),
                      Text(f.money(ledger.supplierPayable(s.id)), style: const TextStyle(fontWeight: FontWeight.w700)),
                    ],
                  ),
                );
              },
            ),
    );
  }

  Future<void> _edit(BuildContext context, WidgetRef ref, [Supplier? s]) async {
    final l = context.l10n;
    final name = TextEditingController(text: s?.name ?? '');
    final phone = TextEditingController(text: s?.phone ?? '');
    final lead = TextEditingController(text: '${s?.leadTimeDays ?? 3}');
    final terms = TextEditingController(text: '${s?.termsDays ?? 30}');
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s == null ? l.addSupplier : l.editSupplier),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: name, decoration: InputDecoration(labelText: l.supplier)),
            const SizedBox(height: Tokens.space2),
            TextField(controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: l.phone)),
            const SizedBox(height: Tokens.space2),
            NumberField(controller: lead, label: l.leadTime),
            const SizedBox(height: Tokens.space2),
            NumberField(controller: terms, label: l.termsDays),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.save)),
        ],
      ),
    );
    if (ok == true && context.mounted) {
      int asInt(TextEditingController c, int d) => parseDecimal(c.text)?.toBigInt().toInt() ?? d;
      submitOp(
        context,
        ref,
        s == null
            ? Op.supplierAdd(name.text, phone: phone.text, leadTimeDays: asInt(lead, 3), termsDays: asInt(terms, 30))
            : Op.supplierUpdate(s.id, name: name.text, phone: phone.text, leadTimeDays: asInt(lead, 3), termsDays: asInt(terms, 30)),
        success: l.msgSaved,
      );
    }
  }
}
