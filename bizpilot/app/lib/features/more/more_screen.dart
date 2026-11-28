import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_info.dart';
import '../../core/theme.dart';
import '../../shared/widgets.dart';
import '../../state/providers.dart';
import '../../cloud/cloud.dart';
import '../../shared/sync_badge.dart';
import 'account_screen.dart';

class MoreScreen extends ConsumerWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = context.l10n;
    final st = ref.watch(ledgerProvider);
    final ledger = st.ledger!;
    Widget tile(IconData i, String t, VoidCallback onTap, {String? sub}) => ListTile(
          leading: IconBadge(i, color: Tokens.teal),
          title: Text(t),
          subtitle: sub == null ? null : Text(sub),
          trailing: const Icon(AppIcons.chevronRight),
          onTap: onTap,
        );
    return Scaffold(
      appBar: AppBar(title: Text(l.navMore)),
      body: ListView(padding: const EdgeInsets.symmetric(vertical: Tokens.space2), children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Tokens.space4, Tokens.space2, Tokens.space4, Tokens.space3),
          child: SoftCard(
            gradient: Tokens.navyGradient,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const BrandMark(size: 48, glow: true),
                const SizedBox(width: Tokens.space3),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(ledger.business.name,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                    Text(ledger.business.currency, style: const TextStyle(color: Color(0xB3FFFFFF))),
                  ]),
                ),
              ]),
              const SizedBox(height: Tokens.space3),
              Row(children: [
                const Icon(AppIcons.scienceOutlined, size: 15, color: Tokens.gold),
                const SizedBox(width: 6),
                Expanded(
                  child: st.cloud != null
                      ? const Align(alignment: AlignmentDirectional.centerStart, child: SyncBadge(onDark: true))
                      : Text(ledger.business.isDemo ? l.demoBanner : l.localModeNote,
                          style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 12)),
                ),
              ]),
            ]),
          ).enter(0),
        ),
        tile(AppIcons.cloud, l.cloudSync, () => context.push('/account'),
            sub: ref.watch(cloudProvider)?.email ?? (ref.watch(cloudProvider) == null ? null : l.signIn)),
        tile(AppIcons.autoAwesome, l.aiPartner, () => context.push('/advisor')),
        tile(AppIcons.localShippingOutlined, l.suppliers, () => context.push('/suppliers')),
        tile(AppIcons.clipboardCheck, l.stockCount, () => context.push('/stock-count')),
        tile(AppIcons.userGear, l.team, () => context.push('/team'), sub: '${l.roleOwner} · ${ledger.team.length + 1}'),
        tile(AppIcons.shieldCheckered, l.dataPrivacy, () => context.push('/data'), sub: '${l.backup} · ${l.exportData}'),
        tile(AppIcons.bug, l.reportProblem, () => context.push('/support')),
        tile(AppIcons.settingsOutlined, l.settings, () => context.push('/settings'), sub: '${l.language} · ${l.businessProfile}'),
        const Divider(),
        Padding(
          padding: const EdgeInsets.all(Tokens.space4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.about, style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: Tokens.space2),
            for (final d in [l.disclaimerManagement, l.disclaimerTax, l.disclaimerAi])
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Icon(AppIcons.infoOutline, size: 16),
                  const SizedBox(width: 6),
                  Expanded(child: Text(d, style: Theme.of(context).textTheme.bodySmall)),
                ]),
              ),
          ]),
        ),
        ListTile(
          leading: const IconBadge(AppIcons.logout, color: Tokens.danger),
          title: Text(l.signOut, style: const TextStyle(color: Tokens.danger)),
          onTap: () async {
            if (st.cloud != null) return signOutFlow(context, ref);
            if (!await confirmDialog(context, title: l.signOut, message: l.deleteAllHint, action: l.signOut)) return;
            await ref.read(ledgerProvider.notifier).deleteAll();
          },
        ),
        Center(
          child: Wrap(spacing: Tokens.space2, crossAxisAlignment: WrapCrossAlignment.center, children: [
            Text('${l.appName} $appVersion', style: Theme.of(context).textTheme.bodySmall),
            TextButton(onPressed: () => context.push('/legal/privacy'), child: Text(l.privacyPolicy)),
            TextButton(onPressed: () => context.push('/legal/terms'), child: Text(l.termsOfUse)),
          ]),
        ),
        const SizedBox(height: Tokens.space4),
      ]),
    );
  }
}
