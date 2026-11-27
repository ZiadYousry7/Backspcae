import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

(String, Tone, IconData) stockStatusView(AppLocalizations l, StockStatus s) => switch (s) {
  StockStatus.out => (l.stockOut, Tone.danger, AppIcons.removeShoppingCartOutlined),
  StockStatus.low => (l.stockLow, Tone.warning, AppIcons.trendingDown),
  StockStatus.ok => (l.stockOk, Tone.positive, AppIcons.checkCircleOutline),
  StockStatus.over => (l.stockOver, Tone.info, AppIcons.inventory),
};

(String, Tone) poStatusView(AppLocalizations l, PoStatus s) => switch (s) {
  PoStatus.draft => (l.poDraft, Tone.warning),
  PoStatus.approved => (l.poApproved, Tone.info),
  PoStatus.received => (l.poReceived, Tone.positive),
  PoStatus.cancelled => (l.poCancelled, Tone.neutral),
};

class InventoryScreen extends ConsumerStatefulWidget {
  const InventoryScreen({super.key});
  @override
  ConsumerState<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends ConsumerState<InventoryScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.navInventory),
          actions: [
            IconButton(
              tooltip: l.stockCount,
              icon: const Icon(AppIcons.clipboardCheck),
              onPressed: () => context.push('/stock-count'),
            ),
            IconButton(
              tooltip: l.purchaseAdvisor,
              icon: const Icon(AppIcons.autoAwesome),
              onPressed: () => context.push('/advisor/purchase'),
            ),
          ],
          bottom: TabBar(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            tabs: [
              Tab(text: l.products),
              Tab(text: l.purchasing),
            ],
          ),
        ),
        floatingActionButton: Padding(
          // Lifted above the floating navigation bar.
          padding: const EdgeInsets.only(bottom: 92),
          child: FloatingActionButton.extended(
            onPressed: () => context.push('/product/new'),
            icon: const Icon(AppIcons.add),
            label: Text(l.addProduct),
          ),
        ),
        body: TabBarView(children: [_products(context), _purchasing(context)]),
      ),
    );
  }

  Widget _products(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final q = _query.toLowerCase();
    final list =
        ledger.products.values
            .where(
              (p) =>
                  p.name.toLowerCase().contains(q) ||
                  p.sku.toLowerCase().contains(q) ||
                  p.category.toLowerCase().contains(q),
            )
            .toList()
          ..sort((a, b) => a.name.compareTo(b.name));
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, Tokens.space2),
          child: TextField(
            decoration: InputDecoration(prefixIcon: const Icon(AppIcons.search), hintText: l.searchProducts),
            onChanged: (v) => setState(() => _query = v),
          ),
        ),
        Expanded(
          child: list.isEmpty
              ? EmptyState(icon: AppIcons.inventory2Outlined, title: l.noProducts)
              : ListView.separated(
                  padding: const EdgeInsets.only(bottom: 96),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16),
                  itemBuilder: (context, i) {
                    final p = list[i];
                    final qty = ledger.onHand(p.id);
                    final st = stockStatusView(
                      l,
                      classifyStock(available: qty, reorderPoint: p.reorderPoint, maxStock: p.maxStock),
                    );
                    final caseQty = qty.toDouble() / p.caseSize;
                    final cases = p.caseSize > 1
                        ? ' (${f.number(caseQty, decimals: caseQty == caseQty.roundToDouble() ? 0 : 1)} ${l.unitCase(p.caseSize).split(' ').first})'
                        : '';
                    return ListTile(
                      onTap: () => context.push('/product/${p.id}'),
                      leading: IconBadge(AppIcons.package, color: st.$2.color(Theme.of(context).colorScheme)),
                      title: Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                      subtitle: Text('${p.sku} · ${f.qty(qty)} ${l.pcs}$cases'),
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(f.money(p.price), style: const TextStyle(fontWeight: FontWeight.w600)),
                          const SizedBox(height: 4),
                          StatusChip(label: st.$1, tone: st.$2, icon: st.$3),
                        ],
                      ),
                    ).enter(i);
                  },
                ),
        ),
      ],
    );
  }

  Widget _purchasing(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    final pos = ledger.purchaseOrders.values.toList()
      ..sort((a, b) {
        if (a.status == PoStatus.draft && b.status != PoStatus.draft) return -1;
        if (b.status == PoStatus.draft && a.status != PoStatus.draft) return 1;
        return b.date.compareTo(a.date);
      });
    return ListView(
      padding: const EdgeInsets.only(bottom: 96),
      children: [
        Padding(
          padding: const EdgeInsets.all(Tokens.space4),
          child: Card(
            color: Theme.of(context).colorScheme.primaryContainer,
            child: ListTile(
              leading: const Icon(AppIcons.autoAwesome),
              title: Text(l.purchaseAdvisor, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text(l.purchaseAdvisorDesc),
              trailing: const Icon(AppIcons.chevronRight),
              onTap: () => context.push('/advisor/purchase'),
            ),
          ),
        ),
        ListTile(
          leading: const Icon(AppIcons.localShippingOutlined),
          title: Text(l.suppliers),
          trailing: const Icon(AppIcons.chevronRight),
          onTap: () => context.push('/suppliers'),
        ),
        SectionHeader(l.purchaseOrders),
        if (pos.isEmpty) EmptyState(icon: AppIcons.assignmentOutlined, title: l.noPos),
        for (final po in pos)
          ListTile(
            onTap: () => context.push('/po/${po.id}'),
            leading: Icon(po.fromAdvisor ? AppIcons.autoAwesome : AppIcons.assignmentOutlined),
            title: Text(
              '${po.number} · ${ledger.suppliers[po.supplierId]?.name ?? ''}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            subtitle: Text(f.date(po.date)),
            trailing: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(f.money(po.orderValue), style: const TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Builder(
                  builder: (_) {
                    final s = poStatusView(l, po.status);
                    return StatusChip(label: s.$1, tone: s.$2);
                  },
                ),
              ],
            ),
          ),
      ],
    );
  }
}
