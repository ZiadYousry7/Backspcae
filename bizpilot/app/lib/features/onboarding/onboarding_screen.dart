import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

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
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: ListView(padding: const EdgeInsets.all(Tokens.space5), children: [
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'en', label: Text('English')),
                    ButtonSegment(value: 'ar', label: Text('العربية')),
                  ],
                  selected: {settings.locale.languageCode},
                  onSelectionChanged: (s) => ref.read(settingsProvider.notifier).setLocale(Locale(s.first)),
                ),
              ),
              const SizedBox(height: Tokens.space6),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(color: Tokens.navy, borderRadius: BorderRadius.circular(18)),
                  child: const Icon(Icons.explore_outlined, color: Colors.white, size: 36),
                ),
              ),
              const SizedBox(height: Tokens.space4),
              Text(l.welcomeTitle, style: t.headlineMedium?.copyWith(fontWeight: FontWeight.w800)),
              const SizedBox(height: Tokens.space2),
              Text(l.tagline, style: t.titleMedium?.copyWith(color: cs.primary, fontWeight: FontWeight.w600)),
              const SizedBox(height: Tokens.space3),
              Text(l.welcomeBody, style: t.bodyLarge?.copyWith(color: cs.onSurfaceVariant)),
              const SizedBox(height: Tokens.space6),
              if (!_setup) ...[
                FilledButton.icon(
                  icon: const Icon(Icons.storefront_outlined),
                  label: Text(l.exploreDemo),
                  onPressed: () => ref.read(ledgerProvider.notifier).loadDemo(arabic: settings.isArabic),
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 6, bottom: Tokens.space4),
                  child: Text(l.exploreDemoHint, textAlign: TextAlign.center, style: t.bodySmall),
                ),
                OutlinedButton.icon(
                  icon: const Icon(Icons.add_business_outlined),
                  label: Text(l.setupMyBusiness),
                  onPressed: () => setState(() => _setup = true),
                ),
              ] else ...[
                TextField(controller: _name, decoration: InputDecoration(labelText: l.businessName)),
                const SizedBox(height: Tokens.space3),
                DropdownButtonFormField<BusinessType>(
                  initialValue: _type,
                  decoration: InputDecoration(labelText: l.businessType),
                  items: [
                    DropdownMenuItem(value: BusinessType.distribution, child: Text(l.typeDistribution)),
                    DropdownMenuItem(value: BusinessType.retail, child: Text(l.typeRetail)),
                    DropdownMenuItem(value: BusinessType.brand, child: Text(l.typeBrand)),
                    DropdownMenuItem(value: BusinessType.services, child: Text(l.typeServices)),
                  ],
                  onChanged: (v) => setState(() => _type = v ?? _type),
                ),
                const SizedBox(height: Tokens.space3),
                DropdownButtonFormField<String>(
                  initialValue: _currency,
                  decoration: InputDecoration(labelText: l.currency),
                  items: const ['EGP', 'SAR', 'AED', 'USD', 'EUR']
                      .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                      .toList(),
                  onChanged: (v) => setState(() => _currency = v ?? _currency),
                ),
                const SizedBox(height: Tokens.space4),
                FilledButton(
                  onPressed: () {
                    if (_name.text.trim().isEmpty) {
                      showMessage(context, l.errNameRequired, error: true);
                      return;
                    }
                    ref.read(ledgerProvider.notifier).createBusiness(
                        name: _name.text.trim(), type: _type, currency: _currency, arabic: settings.isArabic);
                  },
                  child: Text(l.createBusiness),
                ),
                TextButton(onPressed: () => setState(() => _setup = false), child: Text(l.cancel)),
                Text(l.localModeNote, textAlign: TextAlign.center, style: t.bodySmall),
              ],
              const SizedBox(height: Tokens.space6),
              Row(children: [
                Icon(Icons.info_outline, size: 16, color: cs.onSurfaceVariant),
                const SizedBox(width: 6),
                Expanded(child: Text(l.disclaimerManagement, style: t.bodySmall?.copyWith(color: cs.onSurfaceVariant))),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}
