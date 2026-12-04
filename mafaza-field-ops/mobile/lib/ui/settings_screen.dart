import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../core/config.dart';
import '../core/i18n.dart';
import '../state/app_controller.dart';
import 'login_screen.dart';
import 'widgets.dart';

class SettingsTab extends ConsumerWidget {
  const SettingsTab({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final ctl = ref.read(appProvider.notifier);
    final svc = ref.read(servicesProvider);
    return ListView(children: [
      ListTile(leading: const Icon(Icons.person), title: Text(s.n(st.profile, 'fullName')), subtitle: Text('${st.profile?['username'] ?? ''} · ${st.profile?['employeeId'] ?? ''}')),
      ListTile(key: const Key('langTile'), leading: const Icon(Icons.language), title: Text(s.t('language')), onTap: () => ctl.setLang(st.lang == 'ar' ? 'en' : 'ar')),
      ListTile(
        leading: const Icon(Icons.sync), title: Text(s.t('syncNow')),
        subtitle: Text([s.t('pending', {'n': st.pending}), if (st.lastSync != null) s.t('lastSync', {'t': hm(st.lastSync)})].join(' · ')),
        onTap: () => guard(context, ctl.refresh),
      ),
      ListTile(leading: const Icon(Icons.lock), title: Text(s.t('changePassword')), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ChangePasswordScreen()))),
      FutureBuilder<String>(future: svc.secure.deviceUid(), builder: (_, snap) => ListTile(leading: const Icon(Icons.phone_android), title: Text(s.t('deviceId')), subtitle: SelectableText(snap.data ?? '…'))),
      ListTile(leading: const Icon(Icons.info_outline), title: Text(s.t('version')), subtitle: Text('${svc.appVersion} · ${s.t('server')}: ${Uri.parse(AppConfig.apiUrl).host}')),
      ListTile(leading: const Icon(Icons.privacy_tip_outlined), title: Text(s.t('privacy')), subtitle: Text(s.t('privacyText'))),
      const Divider(),
      ListTile(
        key: const Key('logout'),
        leading: Icon(Icons.logout, color: Colors.red.shade700), title: Text(s.t('logout'), style: TextStyle(color: Colors.red.shade700)),
        onTap: () async {
          final msg = st.pending > 0 ? s.t('confirmLogoutPending', {'n': st.pending}) : s.t('confirmLogout');
          if (await confirm(context, msg) && context.mounted) await guard(context, ctl.logout);
        },
      ),
    ]);
  }
}
