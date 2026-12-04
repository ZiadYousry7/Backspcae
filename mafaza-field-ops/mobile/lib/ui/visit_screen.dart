import 'dart:typed_data';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../core/i18n.dart';
import '../core/location/location_service.dart';
import '../state/app_controller.dart';
import 'widgets.dart';

class VisitScreen extends ConsumerStatefulWidget {
  final String scheduledVisitId;
  const VisitScreen({super.key, required this.scheduledVisitId});
  @override
  ConsumerState<VisitScreen> createState() => _VisitState();
}

class _VisitState extends ConsumerState<VisitScreen> {
  String _q = '';
  Fix? _fix;

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final ctl = ref.read(appProvider.notifier);
    final v = st.todayVisits.where((x) => x['id'] == widget.scheduledVisitId).firstOrNull;
    if (v == null) return Scaffold(appBar: AppBar(), body: Center(child: Text(s.t('noVisits'))));
    final b = st.branch(v['branchId']) ?? const {};
    final status = '${v['status']}';
    final assortment = ((b['assortmentSkuIds'] as List?) ?? const []).toSet();
    final q = _q.trim().toLowerCase();
    final skus = st.skus
        .where((k) => assortment.isEmpty || assortment.contains(k['id']))
        .where((k) => q.isEmpty || '${k['skuCode']} ${k['barcode'] ?? ''} ${k['nameAr']} ${k['nameEn']}'.toLowerCase().contains(q))
        .toList();

    return Scaffold(
      appBar: AppBar(title: Text(s.n(b))),
      body: Column(children: [
        const SyncBar(),
        Card(
          margin: const EdgeInsets.all(12),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Text('${b['code'] ?? ''} · ${b['address'] ?? ''}')), StatusChip(status)]),
              if (v['local'] == true) Text(s.t('recordedLocally'), style: TextStyle(color: Colors.indigo.shade700, fontSize: 12)),
              const SizedBox(height: 6),
              if (_fix != null && b['lat'] != null) _distance(s, b),
              Wrap(spacing: 8, runSpacing: 4, children: [
                OutlinedButton.icon(
                  key: const Key('checkLocation'), icon: const Icon(Icons.my_location), label: Text(s.t('checkLocation')),
                  onPressed: () async { final f = await guard(context, ref.read(servicesProvider).location.current); if (f != null) setState(() => _fix = f); },
                ),
                if (status == 'PLANNED') ...[
                  FilledButton.icon(
                    key: const Key('startVisit'), icon: const Icon(Icons.login), label: Text(s.t('startVisit')),
                    onPressed: () async { final r = await guard(context, () => ctl.startVisit(v)); if (r != null && context.mounted) showResult(context, r); },
                  ),
                  TextButton.icon(
                    key: const Key('branchClosed'), icon: const Icon(Icons.store_mall_directory_outlined), label: Text(s.t('branchClosed')),
                    onPressed: () async {
                      final reason = await askText(context, s.t('closedReason'), minLength: 3, label: s.t('reason'));
                      if (reason == null || !context.mounted) return;
                      final r = await guard(context, () => ctl.branchClosed(v, reason));
                      if (r != null && context.mounted) showResult(context, r);
                    },
                  ),
                ],
                if (status == 'IN_PROGRESS')
                  FilledButton.tonalIcon(
                    key: const Key('completeVisit'), icon: const Icon(Icons.logout), label: Text(s.t('completeVisit')),
                    onPressed: () async {
                      final notes = await askText(context, s.t('completeVisit'), label: s.t('notesOptional'));
                      if (notes == null || !context.mounted) return;
                      final r = await guard(context, () => ctl.completeVisit(v, notes));
                      if (r != null && context.mounted) { showResult(context, r); if (r.ok) Navigator.pop(context); }
                    },
                  ),
              ]),
            ]),
          ),
        ),
        if (status == 'PLANNED') Padding(padding: const EdgeInsets.all(16), child: Text(s.t('startHint'), textAlign: TextAlign.center)),
        if (status != 'PLANNED' && status != 'IN_PROGRESS') Padding(padding: const EdgeInsets.all(16), child: Text(s.t('visitDone'), textAlign: TextAlign.center)),
        if (status == 'IN_PROGRESS') ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: TextField(key: const Key('skuSearch'), decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: s.t('search'), border: const OutlineInputBorder(), isDense: true),
                onChanged: (x) => setState(() => _q = x)),
          ),
          Expanded(
            child: skus.isEmpty
                ? Center(child: Text(s.t('noSku')))
                : ListView.separated(
                    itemCount: skus.length,
                    separatorBuilder: (_, _) => const Divider(height: 1),
                    itemBuilder: (_, i) {
                      final k = skus[i];
                      return ListTile(
                        key: Key('sku-${k['skuCode']}'),
                        title: Text(s.n(k)),
                        subtitle: Text('${k['skuCode']} · ${s.n(k, 'categoryName')} · ${st.unitName(k['unitCode'], s)}'),
                        trailing: const Icon(Icons.edit_note),
                        onTap: () => showModalBottomSheet(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => RecordSheet(visit: v, sku: k)),
                      );
                    },
                  ),
          ),
        ],
      ]),
    );
  }

  Widget _distance(S s, Map b) {
    final d = _fix!.distanceTo((b['lat'] as num).toDouble(), (b['lng'] as num).toDouble());
    final g = (b['geofenceRadiusM'] as num?) ?? 0;
    final inside = d <= g + _fix!.accuracyM;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('${inside ? s.t('inside') : s.t('outside')} — ${s.t('distance', {'m': d.round(), 'g': g})}', style: TextStyle(color: inside ? Colors.green.shade800 : Colors.red.shade700, fontWeight: FontWeight.w600)),
        Text(s.t('accuracy', {'m': _fix!.accuracyM.round()}), style: const TextStyle(fontSize: 12)),
        if (_fix!.isMocked) Text(s.t('mock'), style: TextStyle(color: Colors.red.shade700, fontSize: 12)),
      ]),
    );
  }
}

/// Stock count or out-of-stock record for one SKU. Client checks are for fast feedback only;
/// the server re-validates everything (visit, assortment, unit, quantity, photo, location).
class RecordSheet extends ConsumerStatefulWidget {
  final Map<String, dynamic> visit, sku;
  const RecordSheet({super.key, required this.visit, required this.sku});
  @override
  ConsumerState<RecordSheet> createState() => _RecordSheetState();
}

class _RecordSheetState extends ConsumerState<RecordSheet> {
  bool _oos = false;
  final _qty = TextEditingController(), _notes = TextEditingController();
  late String _unit = widget.sku['unitCode'];
  String? _reason, _type, _qtyError;
  Uint8List? _photo;

  String? _validateQty(S s) {
    final t = _qty.text.trim().replaceAll(',', '.');
    final n = num.tryParse(t);
    if (t.isEmpty || n == null || !n.isFinite) return s.t('required');
    if (n < 0) return s.t('negative');
    final unit = ref.read(appProvider).units.where((u) => u['code'] == _unit).firstOrNull;
    if (unit != null && unit['allowsDecimal'] != true && n != n.truncate()) return s.t('decimal');
    return null;
  }

  Future<void> _submit() async {
    final s = S.of(context);
    final ctl = ref.read(appProvider.notifier);
    if (!_oos) {
      final err = _validateQty(s);
      setState(() => _qtyError = err);
      if (err != null) return;
      final qty = num.parse(_qty.text.trim().replaceAll(',', '.'));
      final r = await guard(context, () => ctl.recordStock(widget.visit, widget.sku, qty, _unit));
      if (r != null && mounted) { showResult(context, r); if (r.ok) Navigator.pop(context); }
    } else {
      if (_photo == null) return toast(context, s.t('photoRequired'), color: Colors.red.shade700);
      final r = await guard(context, () => ctl.recordOos(widget.visit, widget.sku, _reason!, _type!, _photo!, _notes.text));
      if (r != null && mounted) { showResult(context, r); if (r.ok) Navigator.pop(context); }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final st = ref.watch(appProvider);
    final reasons = ((st.boot?['oosReasons'] as List?) ?? const []).cast<String>();
    final types = ((st.boot?['oosTypes'] as List?) ?? const []).cast<String>();
    final canSubmit = !_oos || (_photo != null && _reason != null && _type != null);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text(s.n(widget.sku), style: Theme.of(context).textTheme.titleMedium),
          Text('${widget.sku['skuCode']}${widget.sku['barcode'] != null ? ' · ${widget.sku['barcode']}' : ''}', style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 12),
          SegmentedButton<bool>(
            segments: [
              ButtonSegment(value: false, label: Text(s.t('stock'), key: const Key('tabStock')), icon: const Icon(Icons.inventory_2)),
              ButtonSegment(value: true, label: Text(s.t('oos'), key: const Key('tabOos')), icon: const Icon(Icons.remove_shopping_cart)),
            ],
            selected: {_oos},
            onSelectionChanged: (x) => setState(() => _oos = x.first),
          ),
          const SizedBox(height: 12),
          if (!_oos) ...[
            TextField(
              key: const Key('qty'), controller: _qty, autofocus: true,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(labelText: s.t('quantity'), errorText: _qtyError, border: const OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _unit,
              decoration: InputDecoration(labelText: s.t('unit'), border: const OutlineInputBorder()),
              items: [for (final u in st.units) DropdownMenuItem(value: u['code'] as String, child: Text(s.n(u)))],
              onChanged: (x) => setState(() => _unit = x ?? _unit),
            ),
          ] else ...[
            DropdownButtonFormField<String>(
              key: const Key('reason'), initialValue: _reason,
              decoration: InputDecoration(labelText: s.t('reason'), border: const OutlineInputBorder()),
              items: [for (final r in reasons) DropdownMenuItem(value: r, child: Text(s.t('r.$r')))],
              onChanged: (x) => setState(() => _reason = x),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              key: const Key('oosType'), initialValue: _type,
              decoration: InputDecoration(labelText: s.t('oosType'), border: const OutlineInputBorder()),
              items: [for (final r in types) DropdownMenuItem(value: r, child: Text(s.t('o.$r')))],
              onChanged: (x) => setState(() => _type = x),
            ),
            const SizedBox(height: 12),
            if (_photo != null) ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.memory(_photo!, height: 180, fit: BoxFit.cover)),
            OutlinedButton.icon(
              key: const Key('takePhoto'), icon: const Icon(Icons.photo_camera), label: Text(_photo == null ? s.t('takePhoto') : s.t('retake')),
              onPressed: () async { final p = await ref.read(servicesProvider).takePhoto(); if (p != null) setState(() => _photo = p); },
            ),
            if (_photo == null) Text(s.t('photoRequired'), style: TextStyle(color: Colors.red.shade700, fontSize: 12)),
            const SizedBox(height: 12),
            TextField(controller: _notes, maxLength: 1000, maxLines: 2, decoration: InputDecoration(labelText: s.t('notesOptional'), border: const OutlineInputBorder())),
          ],
          const SizedBox(height: 12),
          FilledButton(key: const Key('submitRecord'), onPressed: canSubmit ? _submit : null, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), child: Text(s.t('submit'))),
        ]),
      ),
    );
  }
}
