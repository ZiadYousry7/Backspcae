import 'package:flutter_animate/flutter_animate.dart';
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
    Widget feature(int i, IconData icon, Color color, String title, String desc, VoidCallback? onTap, {Widget? badge}) =>
        SoftCard(
          onTap: onTap,
          child: Row(children: [
            IconBadge(icon, color: color, size: 54),
            const SizedBox(width: Tokens.space4),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 2),
                Text(desc, style: TextStyle(color: cs.onSurfaceVariant)),
                if (badge != null) ...[const SizedBox(height: 8), badge],
              ]),
            ),
            if (onTap != null)
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(color: color.withValues(alpha: 0.12), shape: BoxShape.circle),
                child: Icon(AppIcons.arrowRight, size: 16, color: color),
              ),
          ]),
        ).enter(i + 1);

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: ClipRRect(
            borderRadius: const BorderRadius.vertical(bottom: Radius.circular(34)),
            child: AuroraBackground(
              gradient: const LinearGradient(
                begin: AlignmentDirectional.topStart,
                end: AlignmentDirectional.bottomEnd,
                colors: [Color(0xFF0B1F3A), Color(0xFF0F4C6B), Color(0xFF12A39B)],
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Tokens.space2, Tokens.space2, Tokens.space4, Tokens.space6),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    IconButton(
                      onPressed: () => context.pop(),
                      icon: const Icon(AppIcons.arrowLeft, color: Colors.white),
                      style: IconButton.styleFrom(backgroundColor: Colors.white.withValues(alpha: 0.12)),
                    ).animate().fadeIn(),
                    Padding(
                      padding: const EdgeInsetsDirectional.only(start: Tokens.space2, top: Tokens.space3),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Container(
                          width: 64,
                          height: 64,
                          decoration: BoxDecoration(
                            gradient: Tokens.aiGradient,
                            borderRadius: BorderRadius.circular(20),
                            boxShadow: [BoxShadow(color: Tokens.teal.withValues(alpha: 0.55), blurRadius: 28)],
                          ),
                          child: const Icon(AppIcons.autoAwesome, color: Colors.white, size: 34),
                        )
                            .animate()
                            .scale(begin: const Offset(0.5, 0.5), duration: 800.ms, curve: Curves.elasticOut)
                            .then()
                            .shimmer(duration: 1200.ms, color: Colors.white.withValues(alpha: 0.6)),
                        const SizedBox(height: Tokens.space4),
                        Text(l.aiPartner,
                                style: Theme.of(context)
                                    .textTheme
                                    .headlineMedium
                                    ?.copyWith(color: Colors.white, fontWeight: FontWeight.w800))
                            .animate()
                            .fadeIn(delay: 150.ms)
                            .slideY(begin: 0.3, end: 0),
                        const SizedBox(height: Tokens.space2),
                        Text(l.advisorIntro, style: const TextStyle(color: Color(0xD9FFFFFF), height: 1.5))
                            .animate()
                            .fadeIn(delay: 300.ms),
                      ]),
                    ),
                  ]),
                ),
              ),
            ),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.all(Tokens.space4),
          sliver: SliverList.list(children: [
            feature(0, AppIcons.basketFill, Tokens.teal, l.purchaseAdvisor, l.purchaseAdvisorDesc,
                () => context.push('/advisor/purchase')),
            const SizedBox(height: Tokens.space3),
            feature(1, AppIcons.percentFill, Tokens.gold, l.discountCalculator, l.discountCalculatorDesc,
                () => context.push('/advisor/discount')),
            const SizedBox(height: Tokens.space3),
            feature(2, AppIcons.chatFill, Tokens.sky, l.aiChat, l.aiChatDesc, null,
                badge: StatusChip(label: l.comingSoon, tone: Tone.info, icon: AppIcons.schedule)),
            const SizedBox(height: Tokens.space5),
            Row(children: [
              Icon(AppIcons.verifiedUserOutlined, size: 16, color: cs.onSurfaceVariant),
              const SizedBox(width: 6),
              Expanded(child: Text(l.disclaimerAi, style: Theme.of(context).textTheme.bodySmall)),
            ]),
          ]),
        ),
      ]),
    );
  }
}
