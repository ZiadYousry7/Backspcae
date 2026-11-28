import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../cloud/cloud.dart';

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});
  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  bool _setup = false;
  final _name = TextEditingController();
  BusinessType _type = BusinessType.distribution;
  String _currency = 'EGP';

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final settings = ref.watch(settingsProvider);
    final t = Theme.of(context).textTheme;
    const white70 = Color(0xB3FFFFFF);
    final features = [
      (AppIcons.receiptFill, l.featureSales, Tokens.blueBright),
      (AppIcons.chartLineUp, l.featureCash, Tokens.mint),
      (AppIcons.autoAwesome, l.featureAi, const Color(0xFF6FA8FF)),
    ];

    return Scaffold(
      backgroundColor: Tokens.brandNavy,
      body: AuroraBackground(
        gradient: Tokens.navyGradient,
        child: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space3, Tokens.space4, 0),
                  child: Row(children: [
                    const Spacer(),
                    _LanguageSwitch(
                      code: settings.locale.languageCode,
                      onChanged: (c) => ref.read(settingsProvider.notifier).setLocale(Locale(c)),
                    ),
                  ]),
                ).animate().fadeIn(duration: Tokens.medium),
                Expanded(
                  child: ListView(padding: const EdgeInsets.all(Tokens.space5), children: [
                    const SizedBox(height: Tokens.space4),
                    const Center(child: LogoAssemble(size: 150)),
                    const SizedBox(height: Tokens.space3),
                    Center(
                      child: ShaderMask(
                        shaderCallback: (r) => const LinearGradient(colors: [Tokens.mint, Tokens.blueBright, Color(0xFF4D8BFF)]).createShader(r),
                        child: Text(l.appName,
                            style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800, letterSpacing: -0.5)),
                      ),
                    ).animate().fadeIn(delay: 1100.ms, duration: Tokens.slow).slideY(begin: 0.4, end: 0, curve: Curves.easeOutCubic),
                    const SizedBox(height: Tokens.space5),
                    Text(l.tagline,
                            textAlign: TextAlign.center,
                            style: t.headlineMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w800, height: 1.25))
                        .animate()
                        .fadeIn(delay: 1300.ms, duration: Tokens.slow)
                        .slideY(begin: 0.3, end: 0, curve: Curves.easeOutCubic),
                    const SizedBox(height: Tokens.space3),
                    Text(l.welcomeBody, textAlign: TextAlign.center, style: t.bodyLarge?.copyWith(color: white70, height: 1.5))
                        .animate()
                        .fadeIn(delay: 1450.ms, duration: Tokens.slow),
                    const SizedBox(height: Tokens.space5),
                    for (var i = 0; i < features.length; i++)
                      Padding(
                        padding: const EdgeInsets.only(bottom: Tokens.space3),
                        child: Container(
                          padding: const EdgeInsets.all(Tokens.space3),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.08),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
                          ),
                          child: Row(children: [
                            IconBadge(features[i].$1, color: features[i].$3, size: 44, onDark: true),
                            const SizedBox(width: Tokens.space3),
                            Expanded(
                              child: Text(features[i].$2,
                                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 15)),
                            ),
                          ]),
                        ),
                      )
                          .animate()
                          .fadeIn(delay: (1550 + i * 140).ms, duration: Tokens.medium)
                          .slideX(begin: 0.15, end: 0, curve: Curves.easeOutCubic),
                  ]),
                ),
                _BottomPanel(
                  setup: _setup,
                  onSignIn: ref.watch(cloudProvider) == null ? null : () => context.push('/account'),
                  onExplore: () => ref.read(ledgerProvider.notifier).loadDemo(arabic: settings.isArabic),
                  onSetup: () => setState(() => _setup = true),
                  onCancel: () => setState(() => _setup = false),
                  form: _form(context),
                  onCreate: () {
                    if (_name.text.trim().isEmpty) {
                      showMessage(context, l.errNameRequired, error: true);
                      return;
                    }
                    ref.read(ledgerProvider.notifier).createBusiness(
                        name: _name.text.trim(), type: _type, currency: _currency, arabic: settings.isArabic);
                  },
                ).animate().fadeIn(delay: 1700.ms, duration: Tokens.medium).slideY(begin: 0.4, end: 0, curve: Curves.easeOutCubic),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  Widget _form(BuildContext context) {
    final l = context.l10n;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      TextField(
        controller: _name,
        decoration: InputDecoration(labelText: l.businessName, prefixIcon: const Icon(AppIcons.storefrontOutlined)),
      ),
      const SizedBox(height: Tokens.space3),
      Row(children: [
        Expanded(
          flex: 3,
          child: DropdownButtonFormField<BusinessType>(
            initialValue: _type,
            isExpanded: true,
            decoration: InputDecoration(labelText: l.businessType),
            items: [
              DropdownMenuItem(value: BusinessType.distribution, child: Text(l.typeDistribution, overflow: TextOverflow.ellipsis)),
              DropdownMenuItem(value: BusinessType.retail, child: Text(l.typeRetail)),
              DropdownMenuItem(value: BusinessType.brand, child: Text(l.typeBrand, overflow: TextOverflow.ellipsis)),
              DropdownMenuItem(value: BusinessType.services, child: Text(l.typeServices)),
            ],
            onChanged: (v) => setState(() => _type = v ?? _type),
          ),
        ),
        const SizedBox(width: Tokens.space3),
        Expanded(
          flex: 2,
          child: DropdownButtonFormField<String>(
            initialValue: _currency,
            decoration: InputDecoration(labelText: l.currency),
            items: const ['EGP', 'SAR', 'AED', 'USD', 'EUR'].map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
            onChanged: (v) => setState(() => _currency = v ?? _currency),
          ),
        ),
      ]),
    ]);
  }
}

class _LanguageSwitch extends StatelessWidget {
  const _LanguageSwitch({required this.code, required this.onChanged});
  final String code;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget seg(String c, String label) {
      final on = c == code;
      return Pressable(
        onTap: () => onChanged(c),
        child: AnimatedContainer(
          duration: Tokens.medium,
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          decoration: BoxDecoration(color: on ? Colors.white : Colors.transparent, borderRadius: BorderRadius.circular(16)),
          child: Text(label,
              style: TextStyle(color: on ? Tokens.navy : Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(19),
        border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [seg('en', 'English'), seg('ar', 'العربية')]),
    );
  }
}

class _BottomPanel extends StatelessWidget {
  const _BottomPanel({
    required this.setup,
    required this.onExplore,
    required this.onSetup,
    required this.onCancel,
    required this.onCreate,
    required this.form,
    this.onSignIn,
  });
  final bool setup;
  final VoidCallback onExplore, onSetup, onCancel, onCreate;

  /// Shown only in builds with cloud sync.
  final VoidCallback? onSignIn;
  final Widget form;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final cs = Theme.of(context).colorScheme;
    final t = Theme.of(context).textTheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(Tokens.space5, Tokens.space5, Tokens.space5, Tokens.space4),
      decoration: BoxDecoration(
        color: cs.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 30, offset: const Offset(0, -6))],
      ),
      child: AnimatedSize(
        duration: Tokens.medium,
        curve: Curves.easeOutCubic,
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (!setup) ...[
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: Tokens.brandGradient,
                borderRadius: BorderRadius.circular(Tokens.radiusSmall),
                boxShadow: [BoxShadow(color: Tokens.navy.withValues(alpha: 0.35), blurRadius: 16, offset: const Offset(0, 8))],
              ),
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: Colors.transparent, shadowColor: Colors.transparent),
                icon: const Icon(AppIcons.storefrontOutlined, color: Colors.white),
                label: Text(l.exploreDemo, style: const TextStyle(color: Colors.white)),
                onPressed: onExplore,
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(top: 8, bottom: Tokens.space3),
              child: Text(l.exploreDemoHint, textAlign: TextAlign.center, style: t.bodySmall),
            ),
            OutlinedButton.icon(
              icon: const Icon(AppIcons.addBusinessOutlined),
              label: Text(l.setupMyBusiness),
              onPressed: onSetup,
            ),
            if (onSignIn != null)
              TextButton.icon(icon: const Icon(AppIcons.signIn), label: Text(l.signIn), onPressed: onSignIn),
          ] else ...[
            form,
            const SizedBox(height: Tokens.space4),
            FilledButton(onPressed: onCreate, child: Text(l.createBusiness)),
            TextButton(onPressed: onCancel, child: Text(l.cancel)),
            Text(l.localModeNote, textAlign: TextAlign.center, style: t.bodySmall),
          ],
          const SizedBox(height: Tokens.space3),
          Row(children: [
            Icon(AppIcons.infoOutline, size: 15, color: cs.onSurfaceVariant),
            const SizedBox(width: 6),
            Expanded(child: Text(l.disclaimerManagement, style: t.bodySmall?.copyWith(color: cs.onSurfaceVariant))),
          ]),
          Wrap(alignment: WrapAlignment.center, children: [
            TextButton(onPressed: () => context.push('/legal/privacy'), child: Text(l.privacyPolicy)),
            TextButton(onPressed: () => context.push('/legal/terms'), child: Text(l.termsOfUse)),
          ]),
        ]),
      ),
    );
  }
}
