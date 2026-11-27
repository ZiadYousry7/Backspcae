import 'dart:convert';

import 'package:bizpilot/core/format.dart';
import 'package:bizpilot/data/demo_seed.dart';
import 'package:bizpilot/data/export.dart';
import 'package:bizpilot/data/ledger.dart';
import 'package:bizpilot/data/models.dart';
import 'package:bizpilot/data/reports.dart';
import 'package:bizpilot/l10n/app_localizations.dart';
import 'package:bizpilot/state/storage.dart';
import 'package:bizpilot_calc/bizpilot_calc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

Decimal n(String v) => Decimal.parse(v);

void main() {
  final now = DateTime(2026, 11, 20, 10);
  final en = lookupAppLocalizations(const Locale('en'));

  group('backup / restore', () {
    test('demo ledger survives a JSON round trip exactly', () {
      final a = buildDemoLedger(arabic: true, now: now);
      final json = jsonEncode(a.toJson());
      final b = Ledger.fromJson(jsonDecode(json) as Map<String, dynamic>);
      expect(jsonEncode(b.toJson()), json, reason: 'nothing lost or changed');
      for (final p in a.products.values) {
        expect(b.onHand(p.id), a.onHand(p.id), reason: 'stock is rebuilt from the movement ledger');
        expect(b.reconcileOnHand(p.id), b.onHand(p.id));
      }
      final r = rangeFor(RangePreset.thisMonth, now);
      final ka = computeKpis(a, r, now), kb = computeKpis(b, r, now);
      expect(kb.netSales, ka.netSales);
      expect(kb.cashBalance, ka.cashBalance);
      expect(kb.receivables, ka.receivables);
      expect(kb.operatingProfit, ka.operatingProfit);
    });

    test('a restored ledger keeps numbering without gaps or clashes', () {
      final a = buildDemoLedger(arabic: false, now: now);
      final b = Ledger.fromJson(jsonDecode(jsonEncode(a.toJson())) as Map<String, dynamic>);
      final p = b.products.values.firstWhere((p) => b.onHand(p.id) > Decimal.one);
      final inv = b.createDraftInvoice(date: now, lines: [InvoiceLine(productId: p.id, qty: Decimal.one, unitPrice: p.price)]);
      expect(a.invoices.containsKey(inv.id), isFalse, reason: 'new ids never reuse old ones');
      final numbers = a.invoices.values.map((i) => i.number).whereType<String>().toSet();
      expect(numbers.contains(b.confirmInvoice(inv.id).number), isFalse);
    });

    test('rejects text that is not a backup', () {
      expect(() => Ledger.fromJson({'hello': 1}), throwsA(anything));
      expect(() => Ledger.fromJson({'schema': 99}), throwsFormatException);
    });

    test('device storage saves and loads the ledger, settings and error log', () async {
      SharedPreferences.setMockInitialValues({});
      final s = await AppStorage.open();
      expect(s.available, isTrue);
      final a = buildDemoLedger(arabic: false, now: now);
      await s.saveLedger(a);
      await s.saveSettings({'lang': 'ar', 'easternDigits': true});
      s.logError('boom');
      expect(jsonEncode(s.loadLedger()!.toJson()), jsonEncode(a.toJson()));
      expect(s.loadSettings()!['lang'], 'ar');
      expect(s.errors().single, endsWith('boom'));
      await s.wipe();
      expect(s.loadLedger(), isNull);
      expect(s.errors(), isEmpty);
    });
  });

  group('edits, counts and team', () {
    late Ledger l;
    late Product milk;
    late Customer shop;
    final day = DateTime(2026, 6, 15);

    setUp(() {
      l = Ledger(Business(id: 'b', name: 'Test', type: BusinessType.distribution));
      l.addAccount('Cash', AccountKind.cash, opening: n('1000'), date: day);
      shop = l.addCustomer('Shop', termsDays: 14);
      milk = l.addProduct(name: 'Milk', sku: 'M1', category: 'Dairy', price: n('10'), cost: n('6'), openingQty: n('100'), date: day);
    });

    test('draft edits change lines, date and due date; confirmed invoices are locked', () {
      final inv = l.createDraftInvoice(date: day, lines: [InvoiceLine(productId: milk.id, qty: n('2'), unitPrice: n('10'))]);
      final back = DateTime(2026, 6, 10);
      l.updateDraft(inv.id, customerId: shop.id, date: back, lines: [InvoiceLine(productId: milk.id, qty: n('5'), unitPrice: n('10'))]);
      expect(inv.customerId, shop.id);
      expect(inv.dueDate, DateTime(2026, 6, 24));
      expect(l.onHand(milk.id), n('100'), reason: 'drafts never touch stock');
      l.confirmInvoice(inv.id);
      expect(inv.total, n('50'));
      expect(() => l.updateDraft(inv.id, date: day, lines: inv.lines), throwsA(isA<PostingException>()));
    });

    test('stock count posts only the differences, as reasoned adjustments', () {
      final eggs = l.addProduct(name: 'Eggs', sku: 'E1', category: 'Dairy', price: n('3'), cost: n('2'), openingQty: n('40'), date: day);
      final before = l.movements.length;
      final posted = l.postStockCount({milk.id: n('97'), eggs.id: n('40')}, reason: 'Stock count', date: day);
      expect(posted, 1);
      expect(l.movements.length, before + 1);
      expect(l.movements.last.reason, 'Stock count');
      expect(l.onHand(milk.id), n('97'));
      expect(l.reconcileOnHand(milk.id), n('97'));
      expect(() => l.postStockCount({milk.id: n('-1')}, reason: 'x'), throwsA(isA<PostingException>()));
    });

    test('customers and suppliers can be edited; invalid edits are refused', () {
      l.updateCustomer(shop.id, name: '  Shop Two ', phone: '0100', termsDays: 30);
      expect(shop.name, 'Shop Two');
      expect(shop.termsDays, 30);
      expect(() => l.updateCustomer(shop.id, name: ' ', phone: '', termsDays: 1), throwsA(isA<PostingException>()));
      final s = l.addSupplier('Dairy');
      l.updateSupplier(s.id, name: 'Dairy Co', phone: '', leadTimeDays: 5, termsDays: 45);
      expect(s.leadTimeDays, 5);
    });

    test('team invites: never a second owner; removable', () {
      final m = l.inviteMember(name: 'Sara', contact: 'sara@example.com', role: TeamRole.sales);
      expect(l.team.single.role, TeamRole.sales);
      expect(() => l.inviteMember(name: 'X', contact: 'x', role: TeamRole.owner), throwsA(isA<PostingException>()));
      l.removeMember(m.id);
      expect(l.team, isEmpty);
    });
  });

  group('CSV export', () {
    test('every export has a header and quotes cells that need it', () {
      final d = buildDemoLedger(arabic: false, now: now);
      for (final k in ExportKind.values) {
        final csv = buildCsv(d, k, en, now);
        final rows = csv.split('\r\n');
        expect(rows.length, greaterThan(1), reason: '${k.name} has data');
        expect(exportFilename(k, now), 'bizpilot-${k.name}-2026-11-20.csv');
      }
      final inv = buildCsv(d, ExportKind.invoices, en, now).split('\r\n');
      expect(inv.length - 1, d.invoices.values.where((i) => i.status != InvoiceStatus.draft).length);
      d.customers.values.first.name = 'Ali, "The" Shop';
      expect(buildCsv(d, ExportKind.customers, en, now), contains('"Ali, ""The"" Shop"'));
    });

    test('P&L export matches the dashboard numbers', () {
      final d = buildDemoLedger(arabic: false, now: now);
      final k = computeKpis(d, rangeFor(RangePreset.thisMonth, now), now);
      final csv = buildCsv(d, ExportKind.profitLoss, en, now);
      expect(csv, contains('${en.netSales},${roundHalfAway(k.netSales, 2).toStringAsFixed(2)}'));
      expect(csv, contains('${en.operatingProfit},${roundHalfAway(k.operatingProfit, 2).toStringAsFixed(2)}'));
    });
  });

  test('Arabic dates use the same digits as money', () async {
    await initializeDateFormatting();
    final western = Fmt(arabic: true, easternDigits: false, currency: 'EGP');
    final eastern = Fmt(arabic: true, easternDigits: true, currency: 'EGP');
    expect(western.date(now), contains('2026'));
    expect(western.money(n('1234.5')), contains('1,234.50'));
    expect(eastern.date(now), contains('٢٠٢٦'));
  });
}
