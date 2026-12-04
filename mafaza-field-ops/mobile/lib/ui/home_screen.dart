import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../core/i18n.dart';
import '../state/app_controller.dart';
import 'history_screen.dart';
import 'settings_screen.dart';
import 'visit_screen.dart';
import 'widgets.dart';

class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({super.key});
  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  int _tab = 0;
  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    return Scaffold(
      body: Column(children: [
        const SyncBar(),
        Expanded(child: IndexedStack(index: _tab, children: const [TodayTab(), HistoryTab(), SettingsTab()])),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.today), label: s.t('today')),
          NavigationDestination(icon: const Icon(Icons.receipt_long), label: s.t('history')),
          NavigationDestination(icon: const Icon(Icons.settings), label: s.t('settings')),
        ],
      ),
    );
  }
}

class TodayTab extends ConsumerWidget {
  const TodayTab({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final ctl = ref.read(appProvider.notifier);
    final visits = st.todayVisits;
    final sum = st.summary;
    return RefreshIndicator(
      onRefresh: ctl.refresh,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        Text('${s.n(st.profile, 'fullName')} · ${st.boot?['localDate'] ?? ''}', style: Theme.of(context).textTheme.titleMedium),
        if (!st.online && st.cachedAt != null) Text(s.t('cached', {'t': dhm(st.cachedAt)}), style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 8),
        const SessionCard(),
        if (sum != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [
                _Kpi(s.t('planned'), sum['plannedVisits']),
                _Kpi(s.t('completed'), sum['completedVisits']),
                _Kpi(s.t('stock'), sum['stockRecords']),
                _Kpi(s.t('oos'), sum['oosRecords']),
                if ((sum['underReview'] ?? 0) > 0) _Kpi(s.t('review'), sum['underReview']),
              ]),
            ),
          ),
        Padding(padding: const EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text(s.t('todayVisits'), style: Theme.of(context).textTheme.titleSmall)),
        if (visits.isEmpty) Padding(padding: const EdgeInsets.all(24), child: Text(s.t('noVisits'), textAlign: TextAlign.center)),
        for (final v in visits)
          Card(
            child: ListTile(
              key: Key('visit-${v['id']}'),
              leading: CircleAvatar(child: Text('${v['visitOrder'] ?? ''}')),
              title: Text(s.n(st.branch(v['branchId']))),
              subtitle: Text('${st.branch(v['branchId'])?['code'] ?? ''} · ${_t(v['startTime'])}–${_t(v['endTime'])}${v['local'] == true ? ' · ${s.t('localOnly')}' : ''}'),
              trailing: StatusChip('${v['status']}'),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => VisitScreen(scheduledVisitId: v['id']))),
            ),
          ),
      ]),
    );
  }
}

String _t(Object? hhmmss) => hhmmss == null ? '' : '$hhmmss'.substring(0, '$hhmmss'.length >= 5 ? 5 : '$hhmmss'.length);

class _Kpi extends StatelessWidget {
  final String label;
  final Object? value;
  const _Kpi(this.label, this.value);
  @override
  Widget build(BuildContext context) => Column(children: [
        Text('${value ?? 0}', style: Theme.of(context).textTheme.titleLarge),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ]);
}

class SessionCard extends ConsumerWidget {
  const SessionCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final ctl = ref.read(appProvider.notifier);
    final tracking = ref.read(servicesProvider).tracking;
    final sess = st.session;
    final auth = st.offlineAuth;
    return Card(
      color: sess == null ? Colors.amber.shade50 : Colors.green.shade50,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Icon(sess == null ? Icons.pause_circle : Icons.play_circle, color: sess == null ? Colors.amber.shade800 : Colors.green.shade700),
            const SizedBox(width: 8),
            Expanded(child: Text(s.t('session'), style: Theme.of(context).textTheme.titleSmall)),
          ]),
          const SizedBox(height: 6),
          if (sess == null) Text(s.t('noSession')),
          if (sess != null) ...[
            Text(s.t('sessionExpires', {'t': hm(sess['expiresAt'])})),
            if (auth != null) Text(auth.valid ? s.t('offlineUntil', {'t': hm(auth.expiresAt)}) : s.t('offlineExpired'), style: TextStyle(color: auth.valid ? null : Colors.red.shade700)),
            Text('${s.t('tracking')}: ${tracking.running ? s.t('trackingOn', {'s': tracking.intervalSeconds}) : s.t('trackingOff')}'),
            Text(s.t('trackingNote', {'s': tracking.intervalSeconds}), style: Theme.of(context).textTheme.bodySmall),
          ],
          const SizedBox(height: 8),
          if (sess == null)
            FilledButton.icon(key: const Key('startSession'), icon: const Icon(Icons.play_arrow), label: Text(s.t('startSession')), onPressed: () => guard(context, ctl.startSession))
          else
            OutlinedButton.icon(
              key: const Key('endSession'), icon: const Icon(Icons.stop), label: Text(s.t('endSession')),
              onPressed: () async { if (await confirm(context, s.t('confirmEnd')) && context.mounted) await guard(context, ctl.endSession); },
            ),
        ]),
      ),
    );
  }
}
