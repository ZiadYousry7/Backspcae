import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import '../core/api/api_client.dart';
import '../core/i18n.dart';
import '../core/location/location_service.dart';
import '../core/sync/field_repository.dart';
import '../state/app_controller.dart';
import '../core/cairo_time.dart';

String errText(Object e, S s) => switch (e) {
      ApiException x => x.messageAr == null && s.has(x.code) ? s.t(x.code) : x.localized(s.isAr),
      NetworkException _ => s.t('netError'),
      LocationUnavailable x => s.t('loc.${x.reason}'),
      OfflineNotAllowed x => s.t(x.code),
      _ => '${s.t('error')}: $e',
    };

String hm(Object? iso) {
  final d = iso is DateTime ? iso : DateTime.tryParse('$iso');
  return d == null ? '—' : DateFormat('HH:mm').format(cairo(d));
}

String dhm(Object? iso) {
  final d = iso is DateTime ? iso : DateTime.tryParse('$iso');
  return d == null ? '—' : DateFormat('dd/MM HH:mm').format(cairo(d));
}

void toast(BuildContext context, String msg, {Color? color}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg), backgroundColor: color, behavior: SnackBarBehavior.floating));
}

/// Runs an action behind a blocking progress indicator; errors are shown, never swallowed.
Future<T?> guard<T>(BuildContext context, Future<T> Function() fn) async {
  final s = S.of(context);
  showDialog(context: context, barrierDismissible: false, builder: (_) => const PopScope(canPop: false, child: Center(child: CircularProgressIndicator())));
  try {
    final r = await fn();
    if (context.mounted) Navigator.of(context, rootNavigator: true).pop();
    return r;
  } catch (e) {
    if (context.mounted) {
      Navigator.of(context, rootNavigator: true).pop();
      toast(context, errText(e, s), color: Colors.red.shade700);
    }
    return null;
  }
}

void showResult(BuildContext context, SubmitResult r) {
  final s = S.of(context);
  final (msg, color) = switch (r.state) {
    SubmitState.accepted => (s.t('accepted'), Colors.green.shade700),
    SubmitState.review => (s.t('review'), Colors.orange.shade800),
    SubmitState.duplicate => (s.t('duplicate'), Colors.blueGrey),
    SubmitState.queued => (s.t('queued'), Colors.indigo),
    SubmitState.rejected => ('${s.t('rejected')}: ${(s.isAr ? r.messageAr : null) ?? r.message ?? r.code}', Colors.red.shade700),
  };
  toast(context, msg, color: color);
}

class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip(this.status, {super.key});
  @override
  Widget build(BuildContext context) {
    final c = switch (status) {
      'COMPLETED' || 'ACCEPTED' => Colors.green,
      'IN_PROGRESS' => Colors.blue,
      'REQUIRES_REVIEW' || 'PENDING' => Colors.orange,
      'REJECTED' || 'MISSED' => Colors.red,
      _ => Colors.blueGrey,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: c.withValues(alpha: .12), borderRadius: BorderRadius.circular(12)),
      child: Text(S.of(context).t('st.$status'), style: TextStyle(color: c.shade800, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

/// Connection + outbox status, always visible: the coordinator must know what is not yet on the server.
class SyncBar extends ConsumerWidget {
  const SyncBar({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final st = ref.watch(appProvider);
    final s = S.of(context);
    final color = !st.online ? Colors.grey.shade700 : (st.pending > 0 ? Colors.orange.shade800 : Colors.green.shade700);
    final text = [
      st.online ? s.t('online') : s.t('offline'),
      st.pending > 0 ? s.t('pending', {'n': st.pending}) : s.t('synced'),
      if (st.points > 0) s.t('points', {'n': st.points}),
    ].join(' · ');
    return Material(
      color: color,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Row(children: [
            Icon(st.online ? Icons.cloud_done : Icons.cloud_off, color: Colors.white, size: 18),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 13))),
            if (st.syncing)
              const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
            else
              TextButton(
                key: const Key('syncNow'),
                onPressed: () => ref.read(appProvider.notifier).refresh(),
                style: TextButton.styleFrom(foregroundColor: Colors.white, visualDensity: VisualDensity.compact),
                child: Text(s.t('syncNow')),
              ),
          ]),
        ),
      ),
    );
  }
}

Future<String?> askText(BuildContext context, String title, {int minLength = 0, String? label}) async {
  final s = S.of(context);
  final c = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, set) => AlertDialog(
        title: Text(title),
        content: TextField(key: const Key('askText'), controller: c, autofocus: true, maxLines: 3, maxLength: 500, decoration: InputDecoration(labelText: label), onChanged: (_) => set(() {})),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.t('cancel'))),
          FilledButton(key: const Key('askOk'), onPressed: c.text.trim().length < minLength ? null : () => Navigator.pop(ctx, c.text), child: Text(s.t('submit'))),
        ],
      ),
    ),
  );
}

Future<bool> confirm(BuildContext context, String text) async {
  final s = S.of(context);
  return await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(content: Text(text), actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(s.t('no'))),
          FilledButton(key: const Key('confirmYes'), onPressed: () => Navigator.pop(ctx, true), child: Text(s.t('yes'))),
        ]),
      ) ??
      false;
}
