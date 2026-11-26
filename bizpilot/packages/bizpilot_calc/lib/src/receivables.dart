import 'package:decimal/decimal.dart';

import 'money.dart';

enum AgingBucket { current, d1to30, d31to60, d61to90, over90 }

/// Bucket by days past due date (as of [asOf], date-only comparison).
AgingBucket agingBucket(DateTime dueDate, DateTime asOf) {
  final due = DateTime(dueDate.year, dueDate.month, dueDate.day);
  final now = DateTime(asOf.year, asOf.month, asOf.day);
  final overdue = now.difference(due).inDays;
  if (overdue <= 0) return AgingBucket.current;
  if (overdue <= 30) return AgingBucket.d1to30;
  if (overdue <= 60) return AgingBucket.d31to60;
  if (overdue <= 90) return AgingBucket.d61to90;
  return AgingBucket.over90;
}

/// Payment status of a document from its total and allocated payments.
enum PaymentStatus { unpaid, partiallyPaid, paid }

PaymentStatus paymentStatus(Decimal total, Decimal allocated) {
  if (allocated <= Decimal.zero) return PaymentStatus.unpaid;
  if (allocated < total) return PaymentStatus.partiallyPaid;
  return PaymentStatus.paid;
}

/// Allocates a payment to open invoices oldest-first (FIFO).
/// Returns the amount applied to each balance and any unallocated credit.
({List<Decimal> applied, Decimal credit}) allocatePaymentFifo(
  Decimal amount,
  List<Decimal> openBalancesOldestFirst,
) {
  var remaining = amount;
  final applied = <Decimal>[];
  for (final balance in openBalancesOldestFirst) {
    final take = remaining <= Decimal.zero
        ? Decimal.zero
        : (remaining < balance ? remaining : balance);
    applied.add(take);
    remaining -= take;
  }
  return (applied: applied, credit: remaining < Decimal.zero ? Decimal.zero : remaining);
}

/// Days-based working-capital metrics. Null when the denominator is zero.
Decimal? daysOutstanding(Decimal averageBalance, Decimal flow, int periodDays) {
  final ratio = safeDiv(averageBalance, flow);
  return ratio == null ? null : roundHalfAway(ratio * Decimal.fromInt(periodDays), 1);
}
