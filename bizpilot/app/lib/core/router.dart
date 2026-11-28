import 'package:animations/animations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../features/advisor/advisor_hub_screen.dart';
import '../features/advisor/discount_calculator_screen.dart';
import '../features/advisor/purchase_advisor_screen.dart';
import '../features/finance/expense_editor_screen.dart';
import '../features/finance/finance_screen.dart';
import '../features/home/home_screen.dart';
import '../features/inventory/inventory_screen.dart';
import '../features/inventory/po_detail_screen.dart';
import '../features/inventory/product_detail_screen.dart';
import '../features/inventory/product_editor_screen.dart';
import '../features/inventory/stock_count_screen.dart';
import '../features/more/data_screen.dart';
import '../features/more/legal_screen.dart';
import '../features/more/more_screen.dart';
import '../features/more/settings_screen.dart';
import '../features/more/suppliers_screen.dart';
import '../features/more/team_screen.dart';
import '../features/onboarding/onboarding_screen.dart';
import '../features/sales/customer_detail_screen.dart';
import '../features/sales/invoice_detail_screen.dart';
import '../features/sales/sale_editor_screen.dart';
import '../features/sales/sales_screen.dart';
import '../features/shell/quick_access.dart';
import '../shared/widgets.dart';
import 'theme.dart';
import '../state/providers.dart';
import '../features/more/account_screen.dart';

final _rootKey = GlobalKey<NavigatorState>();

class _RouterRefresh extends ChangeNotifier {
  void ping() => notifyListeners();
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = _RouterRefresh();
  ref.listen(ledgerProvider.select((s) => s.ledger != null), (_, _) => refresh.ping());
  ref.onDispose(refresh.dispose);

  GoRoute full(String path, Widget Function(GoRouterState s) builder) => GoRoute(
        path: path,
        parentNavigatorKey: _rootKey,
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: AppCanvas(child: builder(state)),
          transitionDuration: const Duration(milliseconds: 420),
          reverseTransitionDuration: const Duration(milliseconds: 320),
          transitionsBuilder: (context, animation, secondary, child) => SharedAxisTransition(
            animation: animation,
            secondaryAnimation: secondary,
            transitionType: SharedAxisTransitionType.scaled,
            fillColor: Tokens.bg1,
            child: child,
          ),
        ),
      );

  return GoRouter(
    navigatorKey: _rootKey,
    initialLocation: '/welcome',
    refreshListenable: refresh,
    redirect: (context, state) {
      final hasBusiness = ref.read(ledgerProvider).ledger != null;
      final atWelcome = state.matchedLocation == '/welcome';
      final public = state.matchedLocation.startsWith('/legal/') || state.matchedLocation == '/account';
      if (!hasBusiness && !atWelcome && !public) return '/welcome';
      if (hasBusiness && atWelcome) return '/home';
      return null;
    },
    routes: [
      GoRoute(
        path: '/welcome',
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: const OnboardingScreen(),
          transitionsBuilder: (context, a, s, child) => FadeTransition(opacity: a, child: child),
        ),
      ),
      StatefulShellRoute(
        builder: (context, state, shell) => AppShell(shell: shell),
        navigatorContainerBuilder: (context, shell, children) =>
            _FadeBranches(index: shell.currentIndex, children: children),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/sales', builder: (_, _) => const SalesScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/inventory', builder: (_, _) => const InventoryScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/finance', builder: (_, _) => const FinanceScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/more', builder: (_, _) => const MoreScreen())]),
        ],
      ),
      full('/sale/new', (s) => SaleEditorScreen(customerId: s.uri.queryParameters['customer'])),
      full('/sale/:id/edit', (s) => SaleEditorScreen(invoiceId: s.pathParameters['id'])),
      full('/invoice/:id', (s) => InvoiceDetailScreen(invoiceId: s.pathParameters['id']!)),
      full('/customer/:id', (s) => CustomerDetailScreen(customerId: s.pathParameters['id']!)),
      full('/product/new', (s) => const ProductEditorScreen()),
      full('/product/:id', (s) => ProductDetailScreen(productId: s.pathParameters['id']!)),
      full('/product/:id/edit', (s) => ProductEditorScreen(productId: s.pathParameters['id'])),
      full('/po/:id', (s) => PoDetailScreen(poId: s.pathParameters['id']!)),
      full('/expense/new', (s) => const ExpenseEditorScreen()),
      full('/advisor', (s) => const AdvisorHubScreen()),
      full('/advisor/purchase', (s) => const PurchaseAdvisorScreen()),
      full('/advisor/discount', (s) => DiscountCalculatorScreen(productId: s.uri.queryParameters['product'])),
      full('/settings', (s) => const SettingsScreen()),
      full('/suppliers', (s) => const SuppliersScreen()),
      full('/stock-count', (s) => const StockCountScreen()),
      full('/team', (s) => const TeamScreen()),
      full('/account', (s) => const AccountScreen()),
      full('/data', (s) => const DataScreen()),
      full('/support', (s) => const SupportScreen()),
      full('/legal/privacy', (s) => const LegalScreen(terms: false)),
      full('/legal/terms', (s) => const LegalScreen(terms: true)),
    ],
  );
});

/// Bottom-navigation shell: glass bar with a raised "+" (Easy Access) in the
/// middle. "More" lives in Quick Access and the Home header. Mirrors in RTL.
class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    void go(int i) => shell.goBranch(i, initialLocation: i == shell.currentIndex);
    return AppCanvas(
      child: Scaffold(
        extendBody: true,
        body: shell,
        bottomNavigationBar: BlueNavBar(
          index: shell.currentIndex,
          onSelect: go,
          onCenter: () => showQuickAccess(context, goBranch: go),
          centerLabel: l.quickAccess,
          items: [
            (AppIcons.spaceDashboardOutlined, AppIcons.houseFill, l.navHome),
            (AppIcons.receiptOutlined, AppIcons.receiptFill, l.navSales),
            (AppIcons.inventory2Outlined, AppIcons.packageFill, l.navInventory),
            (AppIcons.accountBalanceWalletOutlined, AppIcons.walletFill, l.navFinance),
          ],
        ),
      ),
    );
  }
}

/// Keeps every tab alive (state, scroll) and cross-fades the active one.
class _FadeBranches extends StatelessWidget {
  const _FadeBranches({required this.index, required this.children});
  final int index;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Stack(fit: StackFit.expand, children: [
        for (var i = 0; i < children.length; i++)
          IgnorePointer(
            ignoring: i != index,
            child: ExcludeSemantics(
              excluding: i != index,
              // The fade runs outside TickerMode: muting it froze the tab being
              // left at full opacity, so two tabs showed on top of each other.
              child: AnimatedOpacity(
                opacity: i == index ? 1 : 0,
                duration: const Duration(milliseconds: 280),
                curve: Curves.easeOut,
                child: AnimatedScale(
                  scale: i == index ? 1 : 0.985,
                  duration: const Duration(milliseconds: 280),
                  curve: Curves.easeOutCubic,
                  child: TickerMode(enabled: i == index, child: children[i]),
                ),
              ),
            ),
          ),
      ]);
}
