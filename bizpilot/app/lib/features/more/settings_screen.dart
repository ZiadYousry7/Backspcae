import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});
  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  late final TextEditingController _name;
  late final TextEditingController _taxRate;
  late final TextEditingController _minMargin;
  late final TextEditingController _target;

  @override
  void initState() {
    super.initState();
    final b = ref.read(ledgerProvider).ledger!.business;
    String pct(Decimal v) => (v * Decimal.fromInt(100)).toString();
    _name = TextEditingController(text: b.name);
    _taxRate = TextEditingController(text: pct(b.taxRate));
    _minMargin = TextEditingController(text: pct(b.minMargin));
    _target = TextEditingController(text: b.monthlySalesTarget.toString());
  }

  @override
  void dispose() {
    for (final c in [_name, _taxRate, _minMargin, _target]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final s = ref.watch(settingsProvider);
    final b = ref.watch(ledgerProvider).ledger!.business;
    final f = ref.watch(fmtProvider);
    void update(void Function() fn) => runPosting(context, ref, (_) => fn());
    Decimal? frac(TextEditingController c) {
      final v = parseDecimal(c.text);
      return v == null ? null : safeDiv(v, Decimal.fromInt(100));
    }

    return Scaffold(
      appBar: AppBar(title: Text(l.settings)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        SectionHeader(l.language),
        SegmentedButton<String>(
          segments: const [ButtonSegment(value: 'en', label: Text('English')), ButtonSegment(value: 'ar', label: Text('العربية'))],
          selected: {s.locale.languageCode},
          onSelectionChanged: (v) => ref.read(settingsProvider.notifier).setLocale(Locale(v.first)),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(l.easternDigits),
          value: s.easternDigits,
          onChanged: (v) => ref.read(settingsProvider.notifier).setEasternDigits(v),
        ),
        SectionHeader(l.businessProfile),
        TextField(controller: _name, decoration: InputDecoration(labelText: l.businessName)),
        const SizedBox(height: Tokens.space3),
        DropdownButtonFormField<TaxMode>(
          initialValue: b.taxMode,
          decoration: InputDecoration(labelText: l.taxMode),
          items: [
            DropdownMenuItem(value: TaxMode.none, child: Text(l.taxNone)),
            DropdownMenuItem(value: TaxMode.exclusive, child: Text(l.taxExclusive)),
            DropdownMenuItem(value: TaxMode.inclusive, child: Text(l.taxInclusive)),
          ],
          onChanged: (v) => update(() => b.taxMode = v ?? b.taxMode),
        ),
        const SizedBox(height: Tokens.space3),
        Row(children: [
          Expanded(child: NumberField(controller: _taxRate, label: l.taxRate, suffix: '%')),
          const SizedBox(width: Tokens.space3),
          Expanded(child: NumberField(controller: _minMargin, label: l.minMargin, suffix: '%')),
        ]),
        const SizedBox(height: Tokens.space3),
        NumberField(controller: _target, label: l.monthlyTarget, suffix: f.currencyLabel),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(l.allowNegativeStock),
          value: b.allowNegativeStock,
          onChanged: (v) => update(() => b.allowNegativeStock = v),
        ),
        const SizedBox(height: Tokens.space3),
        FilledButton(
          onPressed: () {
            final tax = frac(_taxRate);
            final mm = frac(_minMargin);
            final target = parseDecimal(_target.text);
            if (_name.text.trim().isEmpty) {
              showMessage(context, l.errNameRequired, error: true);
              return;
            }
            if (tax == null || mm == null || target == null || tax < Decimal.zero || mm < Decimal.zero || mm >= Decimal.one) {
              showMessage(context, l.errInvalidAmount, error: true);
              return;
            }
            runPosting(context, ref, (_) {
              b
                ..name = _name.text.trim()
                ..taxRate = tax
                ..minMargin = mm
                ..monthlySalesTarget = target;
            }, success: l.msgSaved);
          },
          child: Text(l.save),
        ),
      ]),
    );
  }
}
