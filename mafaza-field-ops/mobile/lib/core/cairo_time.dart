/// Africa/Cairo wall-clock time, independent of the phone's own time-zone setting.
///
/// Egypt is UTC+2, with summer time (UTC+3) from the start of the last Friday of April to the end of the last
/// Thursday of October (the rule in force since 2023). If Egypt changes the rule, update [isCairoSummerTime].
library;

/// Converts any instant to Cairo wall-clock fields (the returned DateTime is for display only).
DateTime cairo(DateTime t) {
  final u = t.toUtc();
  final c = u.add(Duration(hours: isCairoSummerTime(u) ? 3 : 2));
  return DateTime(c.year, c.month, c.day, c.hour, c.minute, c.second);
}

bool isCairoSummerTime(DateTime instant) {
  final u = instant.toUtc();
  final y = u.year;
  if (y < 2023) return false;
  DateTime last(int month, int weekday) {
    var d = DateTime.utc(y, month + 1, 0);
    while (d.weekday != weekday) {
      d = d.subtract(const Duration(days: 1));
    }
    return d;
  }
  final start = last(4, DateTime.friday).subtract(const Duration(hours: 2)); // 00:00 Cairo (UTC+2)
  final end = last(10, DateTime.thursday).add(const Duration(hours: 21)); // 24:00 Cairo (UTC+3)
  return !u.isBefore(start) && u.isBefore(end);
}
