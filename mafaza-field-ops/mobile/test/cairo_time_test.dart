import 'package:flutter_test/flutter_test.dart';
import 'package:mafaza_field/core/cairo_time.dart';

String f(DateTime d) => '${d.month}/${d.day} ${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

void main() {
  test('winter: UTC+2, whatever the phone time zone', () {
    expect(f(cairo(DateTime.utc(2026, 12, 4, 18, 0))), '12/4 20:00');
    expect(f(cairo(DateTime.utc(2026, 12, 4, 23, 30))), '12/5 01:30'); // crosses midnight in Cairo
  });
  test('summer: UTC+3', () => expect(f(cairo(DateTime.utc(2026, 7, 1, 12, 0))), '7/1 15:00'));
  test('summer time starts at 00:00 on the last Friday of April (2026-04-24)', () {
    expect(f(cairo(DateTime.utc(2026, 4, 23, 21, 59))), '4/23 23:59');
    expect(f(cairo(DateTime.utc(2026, 4, 23, 22, 0))), '4/24 01:00');
  });
  test('summer time ends at 24:00 on the last Thursday of October (2026-10-29)', () {
    expect(f(cairo(DateTime.utc(2026, 10, 29, 20, 59))), '10/29 23:59');
    expect(f(cairo(DateTime.utc(2026, 10, 29, 21, 0))), '10/29 23:00');
  });
}
