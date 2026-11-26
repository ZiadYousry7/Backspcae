/// BizPilot deterministic calculation library.
///
/// Every number shown to a user or handed to the AI layer is produced here
/// (or by the equivalent SQL), never by an LLM. See docs/03-CALCULATIONS.md.
library;

export 'package:decimal/decimal.dart' show Decimal;

export 'src/money.dart';
export 'src/pricing.dart';
export 'src/invoice.dart';
export 'src/inventory.dart';
export 'src/reorder.dart';
export 'src/receivables.dart';
