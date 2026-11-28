import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../cloud/app_update.dart';
import '../core/icons.dart';
import '../core/theme.dart';
import '../l10n/app_localizations.dart';
import 'fx.dart';

/// Covers the whole app when the owner requires a newer build (set in the
/// cloud, `app_config.min_build`). Local data stays on the phone and syncs
/// after the update.
class UpdateGate extends ConsumerWidget {
  const UpdateGate({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final u = ref.watch(appUpdateProvider);
    if (!u.mustUpdate) return child;
    final l = AppLocalizations.of(context);
    return Stack(children: [
      child,
      Positioned.fill(
        child: Material(
          color: Tokens.brandNavy,
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(Tokens.space5),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                const BrandMark(size: 72, glow: true),
                const SizedBox(height: Tokens.space5),
                Text(l.updateRequired,
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800)),
                const SizedBox(height: Tokens.space3),
                Text(l.updateRequiredBody,
                    textAlign: TextAlign.center, style: const TextStyle(color: Color(0xCCFFFFFF), height: 1.5)),
                const SizedBox(height: Tokens.space5),
                if (u.storeUrl != null)
                  FilledButton.icon(
                    icon: const Icon(AppIcons.downloadSimple),
                    label: Text(l.updateNow),
                    onPressed: () => launchUrl(Uri.parse(u.storeUrl!), mode: LaunchMode.externalApplication),
                  ),
              ]),
            ),
          ),
        ),
      ),
    ]);
  }
}

/// One-line notice: a new store version exists, or a downloaded code update
/// will apply on the next start. Nothing when up to date.
class UpdateBanner extends ConsumerWidget {
  const UpdateBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final u = ref.watch(appUpdateProvider);
    if (!u.patchReady && !u.newVersion) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: Tokens.space3),
      child: SoftCard(
        child: Row(children: [
          const IconBadge(AppIcons.downloadSimple, color: Tokens.blue),
          const SizedBox(width: Tokens.space3),
          Expanded(
            child: Text(u.patchReady ? l.updateDownloaded : l.newVersionAvailable,
                style: const TextStyle(fontWeight: FontWeight.w600)),
          ),
          if (!u.patchReady && u.storeUrl != null)
            TextButton(
              onPressed: () => launchUrl(Uri.parse(u.storeUrl!), mode: LaunchMode.externalApplication),
              child: Text(l.updateNow),
            ),
        ]),
      ),
    );
  }
}
