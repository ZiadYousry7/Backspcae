import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../cloud/cloud.dart';
import '../../core/theme.dart';
import '../../data/demo_seed.dart';
import '../../data/ledger.dart';
import '../../data/models.dart';
import '../../shared/sync_badge.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../state/storage.dart';
import 'team_screen.dart' show roleLabel;

/// Cloud sync: sign in with an emailed code, open / create / upload a
/// business, see sync status, sign out, delete the account.
class AccountScreen extends ConsumerStatefulWidget {
  const AccountScreen({super.key});
  @override
  ConsumerState<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends ConsumerState<AccountScreen> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _codeSent = false;
  bool _busy = false;
  Future<List<CloudBusiness>>? _businesses;

  StreamSubscription<String>? _auth;

  CloudService? get _cloud => ref.read(cloudProvider);

  @override
  void initState() {
    super.initState();
    if (_cloud?.email != null && ref.read(ledgerProvider).cloud == null) _businesses = _cloud!.myBusinesses();
    // Signed in by tapping the email link (or by the code): show businesses.
    _auth = _cloud?.signedIn.listen(
      (_) {
        if (!mounted) return;
        setState(() {
          _codeSent = false;
          _businesses = _cloud!.myBusinesses();
        });
      },
      // An expired or already-used email link.
      onError: (Object e) {
        ref.read(storageProvider).logError('sign-in link: $e');
        if (mounted) showMessage(context, context.l10n.errBadCode, error: true);
      },
    );
  }

  @override
  void dispose() {
    _auth?.cancel();
    _email.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      ref.read(storageProvider).logError('account: $e');
      if (mounted) showMessage(context, errorText(context.l10n, e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final cloud = ref.watch(cloudProvider);
    final st = ref.watch(ledgerProvider);
    Widget body;
    if (cloud == null) {
      body = EmptyState(icon: AppIcons.cloudSlash, title: l.cloudNotConfigured);
    } else if (cloud.email == null) {
      body = _signIn(context, cloud);
    } else if (st.cloud != null) {
      body = _linked(context, cloud, st);
    } else {
      body = _choose(context, cloud, st);
    }
    return Scaffold(
      appBar: AppBar(title: Text(l.cloudSync)),
      body: Stack(children: [
        body,
        if (_busy) const Positioned(top: 0, left: 0, right: 0, child: LinearProgressIndicator(minHeight: 3)),
      ]),
    );
  }

  // ------------------------------------------------------------ sign in

  Widget _signIn(BuildContext context, CloudService cloud) {
    final l = context.l10n;
    return ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
      SoftCard(
        gradient: Tokens.navyGradient,
        child: Row(children: [
          const BrandMark(size: 44, glow: true),
          const SizedBox(width: Tokens.space3),
          Expanded(child: Text(l.cloudSyncHint, style: const TextStyle(color: Colors.white, height: 1.4))),
        ]),
      ).enter(0),
      const SizedBox(height: Tokens.space4),
      TextField(
        controller: _email,
        enabled: !_codeSent,
        keyboardType: TextInputType.emailAddress,
        autofillHints: const [AutofillHints.email],
        textDirection: TextDirection.ltr,
        decoration: InputDecoration(labelText: l.emailLabel, prefixIcon: const Icon(AppIcons.envelope)),
      ),
      if (_codeSent) ...[
        const SizedBox(height: Tokens.space2),
        Text(l.codeSent(_email.text.trim()), style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: Tokens.space3),
        TextField(
          controller: _code,
          keyboardType: TextInputType.number,
          autofillHints: const [AutofillHints.oneTimeCode],
        textDirection: TextDirection.ltr,
          maxLength: 8,
          decoration: InputDecoration(labelText: l.codeLabel, prefixIcon: const Icon(AppIcons.signIn)),
        ),
      ],
      const SizedBox(height: Tokens.space3),
      FilledButton(
        onPressed: _busy
            ? null
            : () => _run(() async {
                  final email = _email.text.trim();
                  if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) throw CloudException('bad_email');
                  if (!_codeSent) {
                    await cloud.sendCode(email);
                    setState(() => _codeSent = true);
                  } else {
                    await cloud.verifyCode(email, _code.text);
                    setState(() => _businesses = cloud.myBusinesses());
                  }
                }),
        child: Text(_codeSent ? l.verifyCode : l.sendCode),
      ),
      if (_codeSent)
        TextButton(
          onPressed: _busy ? null : () => setState(() => _codeSent = false),
          child: Text(l.changeEmail),
        ),
    ]);
  }

  // ------------------------------------------------- choose a business

  Widget _choose(BuildContext context, CloudService cloud, LedgerState st) {
    final l = context.l10n;
    final local = st.ledger;
    return RefreshIndicator(
      onRefresh: () async => setState(() => _businesses = cloud.myBusinesses()),
      child: ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
        Text(l.signedInAs(cloud.email!), style: const TextStyle(color: Tokens.muted)),
        SectionHeader(l.yourBusinesses),
        FutureBuilder<List<CloudBusiness>>(
          future: _businesses,
          builder: (context, snap) {
            if (snap.hasError) {
              return Card(
                child: ListTile(
                  leading: const Icon(AppIcons.cloudSlash, color: Tokens.warning),
                  title: Text(errorText(l, snap.error!)),
                  trailing: TextButton(onPressed: () => setState(() => _businesses = cloud.myBusinesses()), child: Text(l.syncNow)),
                ),
              );
            }
            if (!snap.hasData) {
              return const Card(child: Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())));
            }
            final list = snap.data!;
            if (list.isEmpty) {
              return Card(child: Padding(padding: const EdgeInsets.all(Tokens.space4), child: Text(l.noCloudBusinesses)));
            }
            return Card(
              child: Column(children: [
                for (final b in list)
                  ListTile(
                    leading: const IconBadge(AppIcons.buildings, color: Tokens.blue),
                    title: Text(b.name),
                    subtitle: Text(l.roleLabel(roleLabel(l, b.role))),
                    trailing: FilledButton.tonal(onPressed: _busy ? null : () => _open(context, cloud, b), child: Text(l.openBusiness)),
                  ),
              ]),
            );
          },
        ),
        const SizedBox(height: Tokens.space4),
        if (local != null) ...[
          FilledButton.icon(
            icon: const Icon(AppIcons.cloudArrowUp),
            label: Text(l.uploadThisBusiness),
            onPressed: _busy ? null : () => _upload(context, cloud),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 6, 4, Tokens.space3),
            child: Text(l.uploadHint, style: Theme.of(context).textTheme.bodySmall),
          ),
        ],
        OutlinedButton.icon(
          icon: const Icon(AppIcons.plusCircle),
          label: Text(l.createCloudBusiness),
          onPressed: _busy ? null : () => _create(context, cloud),
        ),
        const SizedBox(height: Tokens.space5),
        _accountActions(context, cloud),
      ]),
    );
  }

  Future<void> _open(BuildContext context, CloudService cloud, CloudBusiness b, {bool upload = false}) => _run(() async {
        final local = ref.read(ledgerProvider).ledger;
        final ok = await ref.read(ledgerProvider.notifier).attachCloud(cloud, b, upload: upload ? local : null);
        if (!ok) throw CloudException('network');
        if (context.mounted) {
          showSuccess(context, context.l10n.syncSynced);
          context.go('/home');
        }
      });

  Future<void> _upload(BuildContext context, CloudService cloud) async {
    final local = ref.read(ledgerProvider).ledger!;
    if (!await confirmDialog(context, title: context.l10n.uploadThisBusiness, message: context.l10n.uploadHint)) return;
    if (!context.mounted) return;
    await _run(() async {
      final b = local.business;
      final id = await cloud.createBusiness(b.name, type: b.type.name, currency: b.currency);
      if (!context.mounted) return;
      await _open(context, cloud, CloudBusiness(id: id, name: b.name, currency: b.currency, role: TeamRole.owner), upload: true);
    });
  }

  Future<void> _create(BuildContext context, CloudService cloud) async {
    final l = context.l10n;
    final name = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.createCloudBusiness),
        content: TextField(controller: name, autofocus: true, decoration: InputDecoration(labelText: l.businessName)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(l.createBusiness)),
        ],
      ),
    );
    final n = name.text.trim();
    if (ok != true || n.isEmpty || !context.mounted) return;
    final arabic = ref.read(settingsProvider).isArabic;
    final start = buildEmptyLedger(name: n, type: BusinessType.distribution, currency: 'EGP', arabic: arabic);
    await _run(() async {
      final id = await cloud.createBusiness(n, type: start.business.type.name, currency: start.business.currency);
      final b = CloudBusiness(id: id, name: n, currency: start.business.currency, role: TeamRole.owner);
      final done = await ref.read(ledgerProvider.notifier).attachCloud(cloud, b, upload: start);
      if (!done) throw CloudException('network');
      if (context.mounted) context.go('/home');
    });
  }

  // ------------------------------------------------------------ linked

  Widget _linked(BuildContext context, CloudService cloud, LedgerState st) {
    final l = context.l10n;
    final f = ref.watch(fmtProvider);
    final link = st.cloud!;
    final (icon, text, color) = syncView(l, link);
    return ListView(padding: const EdgeInsets.all(Tokens.space4), children: [
      SoftCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            IconBadge(icon, color: color),
            const SizedBox(width: Tokens.space3),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(st.ledger?.business.name ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
                if (link.lastSyncedAt != null)
                  Text(lastSyncedText(l, f, link.lastSyncedAt), style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
          ]),
          const SizedBox(height: Tokens.space3),
          Text('${l.signedInAs(cloud.email!)} · ${l.roleLabel(roleLabel(l, link.role))}', style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Tokens.space3),
          FilledButton.tonalIcon(
            icon: const Icon(AppIcons.arrowsClockwise),
            label: Text(l.syncNow),
            onPressed: _busy ? null : () => _run(() => ref.read(ledgerProvider.notifier).syncNow()),
          ),
        ]),
      ).enter(0),
      if (link.rejected.isNotEmpty) ...[
        const SizedBox(height: Tokens.space3),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(Tokens.space4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const Icon(AppIcons.warningAmberRounded, color: Tokens.warning),
                const SizedBox(width: 8),
                Expanded(child: Text(l.notAccepted(link.rejected.length), style: const TextStyle(fontWeight: FontWeight.w700))),
                TextButton(onPressed: () => ref.read(ledgerProvider.notifier).clearRejected(), child: Text(l.dismiss)),
              ]),
              Text(l.notAcceptedHint, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: Tokens.space2),
              for (final r in link.rejected.take(10))
                Text('• ${r.op.kind} · ${f.date(r.op.at)} · ${errorText(l, PostingException(r.reason))}',
                    style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
        ),
      ],
      const SizedBox(height: Tokens.space5),
      _accountActions(context, cloud),
    ]);
  }

  Widget _accountActions(BuildContext context, CloudService cloud) {
    final l = context.l10n;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      OutlinedButton.icon(
        icon: const Icon(AppIcons.logout),
        label: Text(l.signOutCloud),
        onPressed: _busy ? null : () => signOutFlow(context, ref),
      ),
      const SizedBox(height: Tokens.space2),
      TextButton.icon(
        icon: const Icon(AppIcons.trashSimple, color: Tokens.danger),
        label: Text(l.deleteAccount, style: const TextStyle(color: Tokens.danger)),
        onPressed: _busy ? null : () => deleteAccountFlow(context, ref),
      ),
    ]);
  }
}

/// Signs this phone out. Data stays in the cloud.
Future<void> signOutFlow(BuildContext context, WidgetRef ref) async {
  final l = context.l10n;
  if (!await confirmDialog(context, title: l.signOutCloud, message: l.signOutCloudHint, action: l.signOutCloud)) return;
  await ref.read(ledgerProvider.notifier).detachCloud();
  try {
    await ref.read(cloudProvider)?.signOut();
  } catch (e) {
    ref.read(storageProvider).logError('sign out: $e');
  }
  if (context.mounted) context.go('/welcome');
}

/// Deletes the cloud account (and owned businesses) after type-to-confirm.
Future<void> deleteAccountFlow(BuildContext context, WidgetRef ref) async {
  final l = context.l10n;
  final word = l.deleteWord;
  final input = TextEditingController();
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => StatefulBuilder(
      builder: (c, set) => AlertDialog(
        title: Text(l.deleteAccount),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(l.deleteAccountHint),
          const SizedBox(height: Tokens.space3),
          TextField(controller: input, decoration: InputDecoration(labelText: l.typeToConfirm(word)), onChanged: (_) => set(() {})),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(l.cancel)),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Tokens.danger),
            onPressed: input.text.trim().toUpperCase() == word.toUpperCase() ? () => Navigator.pop(c, true) : null,
            child: Text(l.deleteAccount),
          ),
        ],
      ),
    ),
  );
  if (ok != true || !context.mounted) return;
  try {
    await ref.read(cloudProvider)!.deleteAccount();
  } catch (e) {
    ref.read(storageProvider).logError('delete account: $e');
    if (context.mounted) showMessage(context, errorText(l, e), error: true);
    return;
  }
  await ref.read(ledgerProvider.notifier).deleteAll();
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.accountDeleted)));
    context.go('/welcome');
  }
}
