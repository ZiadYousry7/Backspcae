import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import 'command_palette.dart';

/// Easy Access: every frequent action one tap away from any tab.
/// Opens over a blurred backdrop; tiles pop in with a staggered spring.
Future<void> showQuickAccess(BuildContext context, {required void Function(int branch) goBranch}) {
  final l = context.l10n;
  final router = GoRouter.of(context);
  final actions = <(IconData, String, Color, VoidCallback)>[
    (AppIcons.addShoppingCart, l.actionNewSale, Tokens.blue, () => router.push('/sale/new')),
    (AppIcons.money, l.actionReceivePayment, Tokens.positive, () => goBranch(1)),
    (AppIcons.receiptOutlined, l.actionExpense, Tokens.warning, () => router.push('/expense/new')),
    (AppIcons.plusSquare, l.actionAddProduct, Tokens.cyan, () => router.push('/product/new')),
    (AppIcons.basketFill, l.purchaseAdvisor, Tokens.indigo, () => router.push('/advisor/purchase')),
    (AppIcons.percentFill, l.discountCalculator, Tokens.blueBright, () => router.push('/advisor/discount')),
    (AppIcons.search, l.searchTitle, Tokens.royal, () => showCommandPalette(context, goBranch: goBranch)),
    (AppIcons.gearFill, l.navMore, Tokens.muted, () => goBranch(4)),
  ];
  return showGeneralDialog<void>(
    context: context,
    barrierDismissible: true,
    barrierLabel: l.close,
    barrierColor: Colors.transparent,
    transitionDuration: const Duration(milliseconds: 380),
    pageBuilder: (dialogContext, _, _) => _QuickAccessPanel(actions: actions),
    transitionBuilder: (context, a, _, child) {
      // No blur: backdrop blur is very costly on phones. A dim + slide is cheap.
      final curved = CurvedAnimation(parent: a, curve: Curves.easeOutCubic);
      return ColoredBox(
        color: Tokens.ink.withValues(alpha: 0.38 * curved.value),
        child: SlideTransition(
          position: Tween(begin: const Offset(0, 0.12), end: Offset.zero).animate(curved),
          child: FadeTransition(opacity: curved, child: child),
        ),
      );
    },
  );
}

class _QuickAccessPanel extends StatelessWidget {
  const _QuickAccessPanel({required this.actions});
  final List<(IconData, String, Color, VoidCallback)> actions;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final bottom = MediaQuery.paddingOf(context).bottom;
    return SafeArea(
      child: Align(
        alignment: Alignment.bottomCenter,
        child: Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 96 + (bottom > 0 ? 0 : 8)),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Material(
              color: Colors.white,
              borderRadius: BorderRadius.circular(30),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 20, 18, 18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const Icon(AppIcons.lightning, color: Tokens.blue, size: 20),
                        const SizedBox(width: 8),
                        Text(l.quickAccess, style: Theme.of(context).textTheme.titleLarge),
                      ],
                    ).animate().fadeIn(duration: Tokens.fast).slideY(begin: 0.4, end: 0),
                    const SizedBox(height: Tokens.space4),
                    GridView(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 4,
                        mainAxisSpacing: 14,
                        crossAxisSpacing: 8,
                        mainAxisExtent: 112,
                      ),
                      children: [
                        for (var i = 0; i < actions.length; i++)
                          Pressable(
                                onTap: () {
                                  Navigator.of(context).pop();
                                  actions[i].$4();
                                },
                                child: Column(
                                  children: [
                                    IconBadge(actions[i].$1, color: actions[i].$3, size: 54, solid: i < 2),
                                    const SizedBox(height: 8),
                                    Text(
                                      actions[i].$2,
                                      textAlign: TextAlign.center,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Tokens.text),
                                    ),
                                  ],
                                ),
                              )
                              .animate()
                              .fadeIn(delay: (30 * i).ms, duration: 220.ms)
                              .scaleXY(begin: 0.5, end: 1, delay: (30 * i).ms, duration: 420.ms, curve: Curves.easeOutBack)
                              .slideY(begin: 0.6, end: 0, delay: (30 * i).ms, duration: 380.ms, curve: Curves.easeOutCubic),
                      ],
                    ),
                    const SizedBox(height: Tokens.space4),
                    Center(
                      child: Pressable(
                        onTap: () => Navigator.of(context).pop(),
                        child: Container(
                          width: 56,
                          height: 56,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: Tokens.surfaceHigh,
                            border: Border.all(color: Tokens.line),
                          ),
                          child: const Icon(AppIcons.close, color: Tokens.text),
                        ),
                      ).animate().rotate(begin: -0.25, end: 0, duration: 380.ms, curve: Curves.easeOutBack).fadeIn(),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
