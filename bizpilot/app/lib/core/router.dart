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
import '../features/more/more_screen.dart';
import '../features/more/settings_screen.dart';
import '../features/more/suppliers_screen.dart';
import '../features/onboarding/onboarding_screen.dart';
import '../features/sales/customer_detail_screen.dart';
import '../features/sales/invoice_detail_screen.dart';
import '../features/sales/sale_editor_screen.dart';
import '../features/sales/sales_screen.dart';
import '../shared/widgets.dart';
import '../state/providers.dart';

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
        builder: (context, state) => builder(state),
      );

  return GoRouter(
    navigatorKey: _rootKey,
    initialLocation: '/welcome',
    refreshListenable: refresh,
    redirect: (context, state) {
      final hasBusiness = ref.read(ledgerProvider).ledger != null;
      final atWelcome = state.matchedLocation == '/welcome';
      if (!hasBusiness && !atWelcome) return '/welcome';
      if (hasBusiness && atWelcome) return '/home';
      return null;
    },
    routes: [
      GoRoute(path: '/welcome', builder: (_, _) => const OnboardingScreen()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/sales', builder: (_, _) => const SalesScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/inventory', builder: (_, _) => const InventoryScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/finance', builder: (_, _) => const FinanceScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/more', builder: (_, _) => const MoreScreen())]),
        ],
      ),
      full('/sale/new', (s) => SaleEditorScreen(customerId: s.uri.queryParameters['customer'])),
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
    ],
  );
});

/// Bottom-navigation shell. Order mirrors automatically in RTL.
class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Scaffold(
      body: Column(children: [
        const SafeArea(bottom: false, child: DemoBanner()),
        Expanded(child: MediaQuery.removePadding(context: context, removeTop: true, child: shell)),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.space_dashboard_outlined), selectedIcon: const Icon(Icons.space_dashboard), label: l.navHome),
          NavigationDestination(icon: const Icon(Icons.receipt_long_outlined), selectedIcon: const Icon(Icons.receipt_long), label: l.navSales),
          NavigationDestination(icon: const Icon(Icons.inventory_2_outlined), selectedIcon: const Icon(Icons.inventory_2), label: l.navInventory),
          NavigationDestination(icon: const Icon(Icons.account_balance_wallet_outlined), selectedIcon: const Icon(Icons.account_balance_wallet), label: l.navFinance),
          NavigationDestination(icon: const Icon(Icons.menu), label: l.navMore),
        ],
      ),
    );
  }
}
