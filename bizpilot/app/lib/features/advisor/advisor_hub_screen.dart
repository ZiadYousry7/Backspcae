import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';

class AdvisorHubScreen extends StatelessWidget {
  const AdvisorHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final cs = Theme.of(context).colorScheme;
    Widget card(IconData icon, String title, String desc, VoidCallback? onTap, {Widget? badge}) => Card(
          child: ListTile(
            contentPadding: const EdgeInsets.all(Tokens.space3),
            leading: CircleAvatar(backgroundColor: cs.primaryContainer, child: Icon(icon, color: cs.onPrimaryContainer)),
            title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(desc),
              if (badge != null) ...[const SizedBox(height: 6), badge],
            ]),
            trailing: onTap == null ? null : const Icon(Icons.chevron_right),
            onTap: onTap,
          ),
        );
    return Scaffold(
      appBar: AppBar(title: Text(l.aiPartner)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Container(
          padding: const EdgeInsets.all(Tokens.space4),
          decoration: BoxDecoration(color: Tokens.navy, borderRadius: BorderRadius.circular(Tokens.radius)),
          child: Row(children: [
            const Icon(Icons.auto_awesome, color: Colors.white),
            const SizedBox(width: Tokens.space3),
            Expanded(child: Text(l.advisorIntro, style: const TextStyle(color: Colors.white))),
          ]),
        ),
        const SizedBox(height: Tokens.space4),
        card(Icons.shopping_cart_checkout, l.purchaseAdvisor, l.purchaseAdvisorDesc, () => context.push('/advisor/purchase')),
        const SizedBox(height: Tokens.space3),
        card(Icons.percent, l.discountCalculator, l.discountCalculatorDesc, () => context.push('/advisor/discount')),
        const SizedBox(height: Tokens.space3),
        card(Icons.chat_bubble_outline, l.aiChat, l.aiChatDesc, null,
            badge: StatusChip(label: l.comingSoon, tone: Tone.info, icon: Icons.schedule)),
        const SizedBox(height: Tokens.space4),
        Text(l.disclaimerAi, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
      ]),
    );
  }
}
