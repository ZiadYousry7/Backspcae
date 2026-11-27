import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../data/models.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';

String roleLabel(AppLocalizations l, TeamRole r) => switch (r) {
      TeamRole.owner => l.roleOwner,
      TeamRole.admin => l.roleAdmin,
      TeamRole.manager => l.roleManager,
      TeamRole.sales => l.roleSales,
      TeamRole.inventory => l.roleInventory,
      TeamRole.finance => l.roleFinance,
      TeamRole.merchandiser => l.roleMerchandiser,
    };

String roleDesc(AppLocalizations l, TeamRole r) => switch (r) {
      TeamRole.owner => l.roleOwnerDesc,
      TeamRole.admin => l.roleAdminDesc,
      TeamRole.manager => l.roleManagerDesc,
      TeamRole.sales => l.roleSalesDesc,
      TeamRole.inventory => l.roleInventoryDesc,
      TeamRole.finance => l.roleFinanceDesc,
      TeamRole.merchandiser => l.roleMerchandiserDesc,
    };

/// Team & roles. Invites are kept as pending until cloud sync exists (the
/// permission model matches the database roles).
class TeamScreen extends ConsumerWidget {
  const TeamScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.team)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _invite(context, ref),
        icon: const Icon(AppIcons.userCirclePlus),
        label: Text(l.inviteMember),
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, 96), children: [
        Card(
          child: Column(children: [
            ListTile(
              leading: const CircleAvatar(backgroundColor: Tokens.brandNavy, child: Icon(AppIcons.userGear, color: Colors.white)),
              title: Text(l.you, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text(roleDesc(l, TeamRole.owner)),
              trailing: StatusChip(label: l.roleOwner, tone: Tone.info),
            ),
            for (final m in ledger.team) ...[
              const Divider(height: 1),
              ListTile(
                leading: CircleAvatar(child: Text(m.name.characters.first.toUpperCase())),
                title: Text(m.name),
                subtitle: Text('${roleLabel(l, m.role)} · ${m.contact}\n${l.pendingInvite} · ${f.date(m.invitedAt)}'),
                isThreeLine: true,
                trailing: IconButton(
                  tooltip: l.remove,
                  icon: const Icon(AppIcons.trashSimple, color: Tokens.danger),
                  onPressed: () => runPosting(context, ref, (lg) => lg.removeMember(m.id), success: l.msgSaved),
                ),
              ),
            ],
          ]),
        ),
        SectionHeader(l.role),
        Card(
          child: Column(children: [
            for (final r in TeamRole.values)
              ListTile(dense: true, title: Text(roleLabel(l, r), style: const TextStyle(fontWeight: FontWeight.w600)), subtitle: Text(roleDesc(l, r))),
          ]),
        ),
      ]),
    );
  }

  Future<void> _invite(BuildContext context, WidgetRef ref) async {
    final l = context.l10n;
    final name = TextEditingController();
    final contact = TextEditingController();
    var role = TeamRole.sales;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => AlertDialog(
          title: Text(l.inviteMember),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextField(controller: name, decoration: InputDecoration(labelText: l.memberName)),
              const SizedBox(height: Tokens.space2),
              TextField(controller: contact, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: l.memberContact)),
              const SizedBox(height: Tokens.space2),
              DropdownButtonFormField<TeamRole>(
                initialValue: role,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.role),
                items: [
                  for (final r in TeamRole.values.where((r) => r != TeamRole.owner))
                    DropdownMenuItem(value: r, child: Text(roleLabel(l, r), overflow: TextOverflow.ellipsis)),
                ],
                onChanged: (v) => set(() => role = v ?? role),
              ),
              const SizedBox(height: Tokens.space2),
              Text(roleDesc(l, role), style: Theme.of(c).textTheme.bodySmall),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.inviteMember)),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    runPosting(
      context,
      ref,
      (lg) => lg.inviteMember(name: name.text, contact: contact.text, role: role, now: ref.read(clockProvider)()),
      success: l.msgSaved,
    );
  }
}
