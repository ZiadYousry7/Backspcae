import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_info.dart';
import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/storage.dart';

/// Privacy policy or terms of use (text lives in the translations).
class LegalScreen extends ConsumerWidget {
  const LegalScreen({super.key, required this.terms});
  final bool terms;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    return Scaffold(
      appBar: AppBar(title: Text(terms ? l.termsOfUse : l.privacyPolicy)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Text(l.lastUpdated(f.date(legalUpdated)), style: const TextStyle(color: Tokens.muted)),
        const SizedBox(height: Tokens.space3),
        SelectableText(terms ? l.termsBody : l.privacyBody, style: const TextStyle(height: 1.6)),
      ]),
    );
  }
}

/// "Report a problem": the on-device error log, ready to copy to support.
class SupportScreen extends ConsumerStatefulWidget {
  const SupportScreen({super.key});
  @override
  ConsumerState<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends ConsumerState<SupportScreen> {
  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final storage = ref.watch(storageProvider);
    final errors = storage.errors().reversed.toList();
    final report = ['BizPilot $appVersion', ...errors].join('\n');
    return Scaffold(
      appBar: AppBar(title: Text(l.reportProblem)),
      body: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Text(l.version(appVersion), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: Tokens.space2),
        Text(errors.isEmpty ? l.noErrors : l.errorLogHint),
        const SizedBox(height: Tokens.space3),
        if (errors.isNotEmpty) ...[
          Container(
            padding: const EdgeInsets.all(Tokens.space3),
            decoration: BoxDecoration(color: Tokens.surfaceHigh, borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
            child: SelectableText(errors.join('\n\n'), style: const TextStyle(fontFamily: 'monospace', fontSize: 11)),
          ),
          const SizedBox(height: Tokens.space3),
          Row(children: [
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(AppIcons.trashSimple),
                label: Text(l.clearLog),
                onPressed: () async {
                  await storage.clearErrors();
                  if (mounted) setState(() {});
                },
              ),
            ),
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: FilledButton.icon(
                icon: const Icon(AppIcons.copyText),
                label: Text(l.copyText),
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: report));
                  if (context.mounted) showMessage(context, l.copied);
                },
              ),
            ),
          ]),
        ],
      ]),
    );
  }
}
