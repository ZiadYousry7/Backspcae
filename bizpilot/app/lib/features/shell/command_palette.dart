import 'dart:ui';

import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

/// Global search: actions, products, customers and invoices in one box.
Future<void> showCommandPalette(BuildContext context, {required void Function(int branch) goBranch}) =>
    showGeneralDialog<void>(
      context: context,
      barrierDismissible: true,
      barrierLabel: context.l10n.close,
      barrierColor: Colors.transparent,
      transitionDuration: const Duration(milliseconds: 320),
      pageBuilder: (_, _, _) => _Palette(goBranch: goBranch),
      transitionBuilder: (context, a, _, child) {
        final c = CurvedAnimation(parent: a, curve: Curves.easeOutCubic);
        return AnimatedBuilder(
          animation: c,
          builder: (context, _) => BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 12 * c.value, sigmaY: 12 * c.value),
            child: ColoredBox(
              color: Tokens.bg0.withValues(alpha: 0.6 * c.value),
              child: SlideTransition(
                position: Tween(begin: const Offset(0, -0.04), end: Offset.zero).animate(c),
                child: FadeTransition(opacity: c, child: child),
              ),
            ),
          ),
        );
      },
    );

class _Palette extends ConsumerStatefulWidget {
  const _Palette({required this.goBranch});
  final void Function(int branch) goBranch;
  @override
  ConsumerState<_Palette> createState() => _PaletteState();
}

class _PaletteState extends ConsumerState<_Palette> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger;
    final f = ref.watch(fmtProvider);
    final router = GoRouter.of(context);
    final q = _q.trim().toLowerCase();
    bool hit(String s) => q.isEmpty || s.toLowerCase().contains(q);

    final results = <(IconData, Color, String, String, VoidCallback)>[];
    for (final a in [
      (AppIcons.addShoppingCart, Tokens.blue, l.actionNewSale, () => router.push('/sale/new')),
      (AppIcons.receiptOutlined, Tokens.warning, l.actionExpense, () => router.push('/expense/new')),
      (AppIcons.plusSquare, Tokens.cyan, l.actionAddProduct, () => router.push('/product/new')),
      (AppIcons.basketFill, Tokens.indigo, l.purchaseAdvisor, () => router.push('/advisor/purchase')),
      (AppIcons.percentFill, Tokens.blueBright, l.discountCalculator, () => router.push('/advisor/discount')),
      (AppIcons.gearFill, Tokens.muted, l.settings, () => router.push('/settings')),
    ]) {
      if (hit(a.$3)) results.add((a.$1, a.$2, a.$3, l.actionsLabel, a.$4));
    }
    if (ledger != null && q.isNotEmpty) {
      for (final p in ledger.products.values.where((p) => hit(p.name) || hit(p.sku)).take(6)) {
        results.add((AppIcons.package, Tokens.cyan, p.name, '${l.products} · ${f.qty(ledger.onHand(p.id))} ${l.pcs}',
            () => router.push('/product/${p.id}')));
      }
      for (final c in ledger.customers.values.where((c) => hit(c.name) || hit(c.phone)).take(6)) {
        results.add((AppIcons.user, Tokens.blueBright, c.name, '${l.customers} · ${f.money(ledger.customerBalance(c.id))}',
            () => router.push('/customer/${c.id}')));
      }
      for (final i in ledger.invoices.values.where((i) => i.number != null && hit(i.number!)).take(6)) {
        results.add((AppIcons.receipt, Tokens.indigo, i.number!,
            '${l.invoice} · ${i.status == InvoiceStatus.confirmed ? f.money(i.total) : ''}', () => router.push('/invoice/${i.id}')));
      }
    }

    return SafeArea(
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Material(
              color: Colors.transparent,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                TextField(
                  autofocus: true,
                  onChanged: (v) => setState(() => _q = v),
                  style: const TextStyle(fontSize: 17, color: Tokens.text),
                  decoration: InputDecoration(
                    hintText: l.searchAll,
                    prefixIcon: const Icon(AppIcons.search, color: Tokens.blueBright),
                    suffixIcon: IconButton(
                      tooltip: l.close,
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(AppIcons.close),
                    ),
                    fillColor: const Color(0xFF0E1E50),
                  ),
                ),
                const SizedBox(height: Tokens.space3),
                ConstrainedBox(
                  constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.62),
                  child: results.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(Tokens.space5),
                          child: Text(l.noResults, style: const TextStyle(color: Tokens.muted)),
                        )
                      : SoftCard(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: ListView.builder(
                            shrinkWrap: true,
                            itemCount: results.length,
                            itemBuilder: (context, i) {
                              final r = results[i];
                              return ListTile(
                                leading: IconBadge(r.$1, color: r.$2, size: 40),
                                title: Text(r.$3, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                                subtitle: Text(r.$4, maxLines: 1, overflow: TextOverflow.ellipsis),
                                trailing: const Icon(AppIcons.chevronRight, size: 16),
                                onTap: () {
                                  Navigator.of(context).pop();
                                  r.$5();
                                },
                              ).animate().fadeIn(delay: (18 * (i < 12 ? i : 12)).ms, duration: 200.ms).slideX(begin: 0.05, end: 0);
                            },
                          ),
                        ),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
