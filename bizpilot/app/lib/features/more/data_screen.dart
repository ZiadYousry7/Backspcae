import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/export.dart';
import '../../data/ledger.dart';
import '../../data/reports.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../state/storage.dart';
import '../../shared/sync_badge.dart';
import 'account_screen.dart';

/// Data & privacy: where data lives, backup / restore, CSV export,
/// delete everything, legal pages and the problem log.
class DataScreen extends ConsumerWidget {
  const DataScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final stored = ref.watch(storageProvider).available;
    Widget tile(IconData i, String t, String? sub, VoidCallback onTap, {Color color = Tokens.blue}) => ListTile(
          leading: IconBadge(i, color: color),
          title: Text(t, style: TextStyle(color: color == Tokens.danger ? Tokens.danger : null)),
          subtitle: sub == null ? null : Text(sub),
          trailing: const Icon(AppIcons.chevronRight),
          onTap: onTap,
        );
    return Scaffold(
      appBar: AppBar(title: Text(l.dataPrivacy)),
      body: ListView(padding: const EdgeInsets.symmetric(vertical: Tokens.space2), children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, Tokens.space3),
          child: SoftCard(
            child: Row(children: [
              IconBadge(stored ? AppIcons.database : AppIcons.warningAmberRounded, color: stored ? Tokens.positive : Tokens.warning),
              const SizedBox(width: Tokens.space3),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(stored ? l.storageOn : l.storageOff, style: const TextStyle(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  if (ref.watch(ledgerProvider).cloud != null)
                    const SyncBadge()
                  else
                    Text(l.localModeNote, style: Theme.of(context).textTheme.bodySmall),
                ]),
              ),
            ]),
          ).enter(0),
        ),
        tile(AppIcons.downloadSimple, l.backup, l.backupHint, () => _backup(context, ref)),
        tile(AppIcons.uploadSimple, l.restore, l.restoreHint, () => _restore(context, ref)),
        tile(AppIcons.fileText, l.exportData, l.exportHint, () => _export(context, ref)),
        const Divider(),
        tile(AppIcons.shieldCheckered, l.privacyPolicy, null, () => context.push('/legal/privacy')),
        tile(AppIcons.fileText, l.termsOfUse, null, () => context.push('/legal/terms')),
        tile(AppIcons.bug, l.reportProblem, null, () => context.push('/support')),
        const Divider(),
        if (ref.watch(ledgerProvider).cloud != null)
          tile(AppIcons.trashSimple, l.deleteAccount, l.deleteAccountHint, () => deleteAccountFlow(context, ref), color: Tokens.danger)
        else
          tile(AppIcons.trashSimple, l.deleteAllData, l.deleteAllHint, () => _deleteAll(context, ref), color: Tokens.danger),
      ]),
    );
  }

  void _backup(BuildContext context, WidgetRef ref) {
    final ledger = ref.read(ledgerProvider).ledger!;
    final now = ref.read(clockProvider)();
    final day = now.toIso8601String().substring(0, 10);
    showShareTextSheet(
      context,
      ref,
      title: context.l10n.backup,
      filename: 'bizpilot-backup-$day.json',
      mimeType: 'application/json',
      content: jsonEncode(ledger.toJson()),
    );
  }

  Future<void> _restore(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final text = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.restore),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(l.restoreHint, style: Theme.of(c).textTheme.bodySmall),
          const SizedBox(height: Tokens.space3),
          TextField(controller: text, minLines: 4, maxLines: 8, decoration: const InputDecoration(hintText: '{ "schema": 1, … }')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.restore)),
        ],
      ),
    );
    final raw = text.text.trim();
    if (ok != true || !context.mounted) return;
    final Ledger restored;
    try {
      restored = Ledger.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (e) {
      ref.read(storageProvider).logError('restore: $e');
      showMessage(context, l.restoreInvalid, error: true);
      return;
    }
    ref.read(ledgerProvider.notifier).replace(restored);
    showSuccess(context, l.restoreDone);
  }

  Future<void> _export(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final kind = await showModalBottomSheet<ExportKind>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, Tokens.space2),
            child: Text(l.exportData, style: Theme.of(c).textTheme.titleLarge),
          ),
          for (final k in ExportKind.values)
            ListTile(
              leading: const Icon(AppIcons.fileText),
              title: Text(exportLabel(l, k)),
              trailing: const Icon(AppIcons.chevronRight),
              onTap: () => Navigator.pop(c, k),
            ),
        ]),
      ),
    );
    if (kind == null || !context.mounted) return;
    final now = ref.read(clockProvider)();
    final ledger = ref.read(ledgerProvider).ledger!;
    await showShareTextSheet(
      context,
      ref,
      title: exportLabel(l, kind),
      filename: exportFilename(kind, now),
      mimeType: 'text/csv',
      content: buildCsv(ledger, kind, l, now, range: rangeFor(ref.read(rangeProvider), now)),
      withBom: true, // so Excel reads Arabic correctly
    );
  }

  Future<void> _deleteAll(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final word = l.deleteWord;
    final input = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => AlertDialog(
          title: Text(l.deleteAllData),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(l.deleteAllHint),
            const SizedBox(height: Tokens.space3),
            TextField(controller: input, decoration: InputDecoration(labelText: l.typeToConfirm(word)), onChanged: (_) => set(() {})),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Tokens.danger),
              onPressed: input.text.trim().toUpperCase() == word.toUpperCase() ? () => Navigator.pop(c, true) : null,
              child: Text(l.deleteAllData),
            ),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    await ref.read(ledgerProvider.notifier).deleteAll();
    messenger.showSnackBar(SnackBar(content: Text(l.dataDeleted)));
  }
}
