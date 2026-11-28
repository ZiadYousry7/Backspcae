import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/format.dart';
import '../core/icons.dart';
import '../core/theme.dart';
import '../l10n/app_localizations.dart';
import '../state/providers.dart';
import '../sync/engine.dart';

/// Cloud sync status in one line (synced / syncing / waiting / offline).
/// Shows nothing in local mode. Tap → account & sync screen.
class SyncBadge extends ConsumerWidget {
  const SyncBadge({super.key, this.onDark = false});
  final bool onDark;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final link = ref.watch(ledgerProvider.select((s) => s.cloud));
    if (link == null) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    final (icon, text, color) = syncView(l, link);
    final c = onDark ? Colors.white : color;
    return InkWell(
      borderRadius: BorderRadius.circular(20),
      onTap: () => context.push('/account'),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 14, color: c),
          const SizedBox(width: 6),
          Flexible(child: Text(text, style: TextStyle(color: c, fontSize: 12, fontWeight: FontWeight.w600))),
          if (link.rejected.isNotEmpty) ...[
            const SizedBox(width: 6),
            Icon(AppIcons.warningAmberRounded, size: 14, color: onDark ? Colors.white : Tokens.warning),
          ],
        ]),
      ),
    );
  }
}

(IconData, String, Color) syncView(AppLocalizations l, CloudLink link) {
  if (link.phase == SyncPhase.needsUpdate) return (AppIcons.warningAmberRounded, l.syncNeedsUpdate, Tokens.warning);
  if (link.phase == SyncPhase.syncing) return (AppIcons.arrowsClockwise, l.syncSyncing, Tokens.blue);
  if (link.phase == SyncPhase.offline) {
    return (AppIcons.cloudSlash, link.pending > 0 ? '${l.syncOffline} · ${l.syncPending(link.pending)}' : l.syncOffline, Tokens.muted);
  }
  if (link.pending > 0) return (AppIcons.cloudArrowUp, l.syncPending(link.pending), Tokens.blue);
  return (AppIcons.cloudCheck, l.syncSynced, Tokens.positive);
}

String lastSyncedText(AppLocalizations l, Fmt f, DateTime? t) {
  if (t == null) return '';
  final hm = '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
  return l.lastSynced('${f.shortDate(t)} $hm');
}
