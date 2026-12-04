import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../core/db/local_store.dart';
import '../core/i18n.dart';
import '../state/app_controller.dart';
import 'widgets.dart';

const _statusKey = {
  OutboxStatus.pending: 'PENDING', OutboxStatus.accepted: 'ACCEPTED', OutboxStatus.review: 'REQUIRES_REVIEW',
  OutboxStatus.duplicate: 'DUPLICATE', OutboxStatus.rejected: 'REJECTED',
};

class HistoryTab extends ConsumerStatefulWidget {
  const HistoryTab({super.key});
  @override
  ConsumerState<HistoryTab> createState() => _HistoryState();
}

class _HistoryState extends ConsumerState<HistoryTab> {
  Future<List<Map<String, dynamic>>>? _server;

  @override
  void initState() { super.initState(); _server = _fetch(); }
  Future<List<Map<String, dynamic>>> _fetch() => ref.read(appProvider.notifier).serverHistory();
  void _load() { final f = _fetch(); setState(() => _server = f); }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final skus = {for (final k in st.skus) k['id']: k};
    final local = st.outbox.where((e) => e.status != OutboxStatus.accepted && e.status != OutboxStatus.duplicate).toList();
    return RefreshIndicator(
      onRefresh: () async { await ref.read(appProvider.notifier).syncNow(); _load(); await _server; },
      child: ListView(padding: const EdgeInsets.all(12), children: [
        if (local.isNotEmpty) ...[
          Text(s.t('phoneRecords'), style: Theme.of(context).textTheme.titleSmall),
          for (final e in local) _localTile(context, s, e, skus),
          const Divider(height: 24),
        ],
        Text(s.t('serverRecords'), style: Theme.of(context).textTheme.titleSmall),
        FutureBuilder<List<Map<String, dynamic>>>(
          future: _server,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
            if (snap.hasError) return ListTile(leading: const Icon(Icons.cloud_off), title: Text(errText(snap.error!, s)), trailing: TextButton(onPressed: _load, child: Text(s.t('retry'))));
            final rows = snap.data!;
            if (rows.isEmpty) return Padding(padding: const EdgeInsets.all(24), child: Center(child: Text(s.t('noSku'))));
            return Column(children: [
              for (final r in rows)
                ListTile(
                  dense: true,
                  leading: Icon(r['type'] == 'OOS' ? Icons.remove_shopping_cart : (r['type'] == 'STOCK' ? Icons.inventory_2 : Icons.event_note)),
                  title: Text(r['skuCode'] != null ? '${r['skuCode']} · ${s.n(r, 'productName')}' : s.ev(r['type'])),
                  subtitle: Text([
                    dhm(r['eventAt']),
                    if (r['branchNameAr'] != null) s.n(r, 'branchName'),
                    if (r['quantity'] != null) '${s.t('quantity')}: ${r['quantity']} ${st.unitName(r['unitCode'], s)}',
                    if (r['reason'] != null) s.t('r.${r['reason']}'),
                    if (r['code'] != null) s.rc(r['code'], r['message']),
                  ].join(' · ')),
                  trailing: StatusChip('${r['status']}'),
                ),
            ]);
          },
        ),
      ]),
    );
  }

  Widget _localTile(BuildContext context, S s, OutboxItem e, Map skus) {
    final p = (jsonDecode(e.eventJson)['payload'] as Map?) ?? const {};
    final sku = skus[p['skuId']];
    return ListTile(
      dense: true,
      leading: Icon(e.status == OutboxStatus.pending ? Icons.schedule : Icons.info_outline),
      title: Text('${s.ev(e.type)}${sku != null ? ' · ${sku['skuCode']} ${s.n(sku)}' : ''}'),
      subtitle: Text([dhm(e.createdAt), if (p['quantity'] != null) '${p['quantity']} ${ref.read(appProvider).unitName(p['unitCode'], s)}', if (e.code != null) s.rc(e.code, e.message)].join(' · ')),
      trailing: StatusChip(_statusKey[e.status]!),
    );
  }
}
