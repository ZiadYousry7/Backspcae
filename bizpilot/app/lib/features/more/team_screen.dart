import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../cloud/cloud.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/ops.dart';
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

/// Team & roles. Cloud mode: real members and email invitations (the person
/// joins when they sign in with that email). Local mode: a planning list.
class TeamScreen extends ConsumerStatefulWidget {
  const TeamScreen({super.key});
  @override
  ConsumerState<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends ConsumerState<TeamScreen> {
  Future<List<CloudMember>>? _members;

  void _reload() {
    final link = ref.read(ledgerProvider).cloud;
    final cloud = ref.read(cloudProvider);
    _members = link == null || cloud == null ? null : cloud.team(link.businessId);
  }

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final st = ref.watch(ledgerProvider);
    final canManage = st.can('team.manage');
    return Scaffold(
      appBar: AppBar(title: Text(l.team)),
      floatingActionButton: canManage
          ? FloatingActionButton.extended(
              onPressed: () => _invite(context),
              icon: const Icon(AppIcons.userCirclePlus),
              label: Text(l.inviteMember),
            )
          : null,
      body: ListView(padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, 96), children: [
        if (st.cloud == null) _localMembers(context) else _cloudMembers(context, canManage),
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

  Widget _localMembers(BuildContext context) {
    final l = context.l10n;
    final ledger = ref.watch(ledgerProvider).ledger!;
    final f = ref.watch(fmtProvider);
    return Card(
      child: Column(children: [
        _me(l, TeamRole.owner),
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
              onPressed: () => submitOp(context, ref, Op.teamRemove(m.id), success: l.msgSaved),
            ),
          ),
        ],
      ]),
    );
  }

  Widget _me(AppLocalizations l, TeamRole role, [String? email]) => ListTile(
        leading: const CircleAvatar(backgroundColor: Tokens.brandNavy, child: Icon(AppIcons.userGear, color: Colors.white)),
        title: Text(l.you, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(email ?? roleDesc(l, role)),
        trailing: StatusChip(label: roleLabel(l, role), tone: Tone.info),
      );

  Widget _cloudMembers(BuildContext context, bool canManage) {
    final l = context.l10n;
    return FutureBuilder<List<CloudMember>>(
      future: _members,
      builder: (context, snap) {
        if (snap.hasError) {
          return Card(
            child: ListTile(
              leading: const Icon(AppIcons.warningAmberRounded, color: Tokens.warning),
              title: Text(errorText(l, snap.error!)),
              trailing: TextButton(onPressed: () => setState(_reload), child: Text(l.syncNow)),
            ),
          );
        }
        if (!snap.hasData) return const Card(child: Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())));
        final members = snap.data!;
        return Card(
          child: Column(children: [
            for (final (i, m) in members.indexed) ...[
              if (i > 0) const Divider(height: 1),
              if (m.isMe)
                _me(l, m.role, m.email)
              else
                ListTile(
                  leading: CircleAvatar(child: Text(m.email.isEmpty ? '?' : m.email.characters.first.toUpperCase())),
                  title: Text(m.email),
                  subtitle: Text('${roleLabel(l, m.role)} · ${m.invited ? l.invitedCloud : l.memberActive}'),
                  trailing: canManage && m.role != TeamRole.owner
                      ? IconButton(
                          tooltip: l.remove,
                          icon: const Icon(AppIcons.trashSimple, color: Tokens.danger),
                          onPressed: () => _remove(context, m.email),
                        )
                      : null,
                ),
            ],
          ]),
        );
      },
    );
  }

  Future<void> _remove(BuildContext context, String email) async {
    final l = context.l10n;
    final link = ref.read(ledgerProvider).cloud!;
    try {
      await ref.read(cloudProvider)!.removeMember(link.businessId, email);
      if (context.mounted) showSuccess(context, l.msgSaved);
    } catch (e) {
      if (context.mounted) showMessage(context, errorText(l, e), error: true);
    }
    setState(_reload);
  }

  Future<void> _invite(BuildContext context) async {
    final l = context.l10n;
    final cloudMode = ref.read(ledgerProvider).cloud != null;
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
              if (!cloudMode) ...[
                TextField(controller: name, decoration: InputDecoration(labelText: l.memberName)),
                const SizedBox(height: Tokens.space2),
              ],
              TextField(
                controller: contact,
                keyboardType: TextInputType.emailAddress,
                decoration: InputDecoration(labelText: cloudMode ? l.emailLabel : l.memberContact),
              ),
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
    if (!cloudMode) {
      submitOp(
        context,
        ref,
        Op.teamInvite(name: name.text, contact: contact.text, role: role, now: ref.read(clockProvider)()),
        success: l.msgSaved,
      );
      return;
    }
    final email = contact.text.trim().toLowerCase();
    if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      showMessage(context, l.errBadEmail, error: true);
      return;
    }
    try {
      await ref.read(cloudProvider)!.invite(ref.read(ledgerProvider).cloud!.businessId, email, role);
      if (context.mounted) showSuccess(context, l.msgSaved);
    } catch (e) {
      if (context.mounted) showMessage(context, errorText(l, e), error: true);
    }
    setState(_reload);
  }
}
