import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class MoreScreen extends ConsumerWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    Widget tile(IconData i, String t, VoidCallback onTap, {String? sub}) => ListTile(
          leading: Icon(i),
          title: Text(t),
          subtitle: sub == null ? null : Text(sub),
          trailing: const Icon(Icons.chevron_right),
          onTap: onTap,
        );
    return Scaffold(
      appBar: AppBar(title: Text(l.navMore)),
      body: ListView(padding: const EdgeInsets.symmetric(vertical: Tokens.space2), children: [
        ListTile(
          leading: CircleAvatar(backgroundColor: Tokens.navy, child: Text(ledger.business.name.characters.first, style: const TextStyle(color: Colors.white))),
          title: Text(ledger.business.name, style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text(ledger.business.currency),
        ),
        const Divider(),
        tile(Icons.auto_awesome, l.aiPartner, () => context.push('/advisor')),
        tile(Icons.local_shipping_outlined, l.suppliers, () => context.push('/suppliers')),
        tile(Icons.settings_outlined, l.settings, () => context.push('/settings'), sub: '${l.language} · ${l.businessProfile}'),
        const Divider(),
        Padding(
          padding: const EdgeInsets.all(Tokens.space4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.about, style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: Tokens.space2),
            for (final d in [l.disclaimerManagement, l.disclaimerTax, l.disclaimerAi])
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Icon(Icons.info_outline, size: 16),
                  const SizedBox(width: 6),
                  Expanded(child: Text(d, style: Theme.of(context).textTheme.bodySmall)),
                ]),
              ),
          ]),
        ),
        ListTile(
          leading: const Icon(Icons.logout, color: Tokens.danger),
          title: Text(l.signOut, style: const TextStyle(color: Tokens.danger)),
          onTap: () => ref.read(ledgerProvider.notifier).signOut(),
        ),
        Center(child: Text('${l.appName} 0.1.0', style: Theme.of(context).textTheme.bodySmall)),
      ]),
    );
  }
}
