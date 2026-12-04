import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../core/api/api_client.dart';
import '../core/i18n.dart';
import '../state/app_controller.dart';
import 'widgets.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginState();
}

class _LoginState extends ConsumerState<LoginScreen> {
  final _user = TextEditingController(), _pass = TextEditingController();
  bool _busy = false, _hide = true;
  String? _error, _deviceUid;

  Future<void> _login() async {
    final s = S.of(context);
    if (_user.text.trim().isEmpty || _pass.text.isEmpty) { setState(() => _error = s.t('required')); return; }
    setState(() { _busy = true; _error = null; _deviceUid = null; });
    try {
      await ref.read(appProvider.notifier).login(_user.text, _pass.text);
    } catch (e) {
      String? uid;
      if (e is ApiException && (e.code == 'DEVICE_PENDING_APPROVAL' || e.code == 'DEVICE_NOT_AUTHORIZED')) uid = await ref.read(servicesProvider).secure.deviceUid();
      if (mounted) setState(() { _error = errText(e, s); _deviceUid = uid; });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: TextButton(key: const Key('lang'), onPressed: () => ref.read(appProvider.notifier).setLang(st.lang == 'ar' ? 'en' : 'ar'), child: Text(s.t('language'))),
                ),
                Icon(Icons.storefront, size: 64, color: Theme.of(context).colorScheme.primary),
                const SizedBox(height: 8),
                Text(s.t('app'), textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 32),
                TextField(key: const Key('username'), controller: _user, textInputAction: TextInputAction.next, autocorrect: false, decoration: InputDecoration(labelText: s.t('username'), border: const OutlineInputBorder())),
                const SizedBox(height: 12),
                TextField(
                  key: const Key('password'), controller: _pass, obscureText: _hide, onSubmitted: (_) => _login(),
                  decoration: InputDecoration(labelText: s.t('password'), border: const OutlineInputBorder(),
                      suffixIcon: IconButton(icon: Icon(_hide ? Icons.visibility : Icons.visibility_off), onPressed: () => setState(() => _hide = !_hide))),
                ),
                if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, key: const Key('loginError'), style: TextStyle(color: Colors.red.shade700))),
                if (_deviceUid != null) Padding(padding: const EdgeInsets.only(top: 8), child: SelectableText('${s.t('deviceApproval')}\n$_deviceUid')),
                const SizedBox(height: 20),
                FilledButton(
                  key: const Key('loginBtn'), onPressed: _busy ? null : _login,
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                  child: _busy ? Row(mainAxisSize: MainAxisSize.min, children: [const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)), const SizedBox(width: 12), Text(s.t('gettingLocation'))]) : Text(s.t('login')),
                ),
                const SizedBox(height: 24),
                Text(s.t('privacyText'), textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Forced after login with a temporary password (and available from settings).
class ChangePasswordScreen extends ConsumerStatefulWidget {
  final bool forced;
  const ChangePasswordScreen({super.key, this.forced = false});
  @override
  ConsumerState<ChangePasswordScreen> createState() => _ChangePwState();
}

/// Mirrors the server policy so the user gets instant feedback; the server still enforces it.
bool strongPassword(String p, String? username) =>
    p.length >= 10 && RegExp(r'[A-Z]').hasMatch(p) && RegExp(r'[a-z]').hasMatch(p) && RegExp(r'\d').hasMatch(p) && RegExp(r'[^A-Za-z0-9]').hasMatch(p) &&
    (username == null || username.isEmpty || !p.toLowerCase().contains(username.toLowerCase()));

class _ChangePwState extends ConsumerState<ChangePasswordScreen> {
  final _cur = TextEditingController(), _new = TextEditingController(), _conf = TextEditingController();
  String? _error;

  Future<void> _save() async {
    final s = S.of(context);
    final uname = ref.read(appProvider).profile?['username'] as String?;
    if (!strongPassword(_new.text, uname)) return setState(() => _error = s.t('pwWeak'));
    if (_new.text != _conf.text) return setState(() => _error = s.t('pwMismatch'));
    setState(() => _error = null);
    final ok = await guard(context, () async { await ref.read(appProvider.notifier).changePassword(_cur.text, _new.text); return true; });
    if (ok == true && mounted && !widget.forced) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    InputDecoration d(String k) => InputDecoration(labelText: s.t(k), border: const OutlineInputBorder());
    return Scaffold(
      appBar: AppBar(title: Text(s.t('changePassword')), automaticallyImplyLeading: !widget.forced,
          actions: [if (widget.forced) IconButton(icon: const Icon(Icons.logout), tooltip: s.t('logout'), onPressed: () => ref.read(appProvider.notifier).logout())]),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        if (widget.forced) Padding(padding: const EdgeInsets.only(bottom: 16), child: Text(s.t('mustChange'), style: const TextStyle(fontWeight: FontWeight.w600))),
        TextField(key: const Key('curPw'), controller: _cur, obscureText: true, decoration: d('currentPassword')),
        const SizedBox(height: 12),
        TextField(key: const Key('newPw'), controller: _new, obscureText: true, decoration: d('newPassword')),
        const SizedBox(height: 12),
        TextField(key: const Key('confPw'), controller: _conf, obscureText: true, decoration: d('confirmPassword')),
        const SizedBox(height: 8),
        Text(s.t('pwRules'), style: Theme.of(context).textTheme.bodySmall),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(color: Colors.red.shade700))),
        const SizedBox(height: 16),
        FilledButton(key: const Key('savePw'), onPressed: _save, child: Text(s.t('save'))),
      ]),
    );
  }
}
