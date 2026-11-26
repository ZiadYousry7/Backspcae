import 'package:material_ui/material_ui.dart';

/// Design tokens. Semantic colours are always paired with an icon and a
/// label in the UI (never colour alone).
class Tokens {
  const Tokens._();

  static const navy = Color(0xFF0B1F3A);
  static const navyLight = Color(0xFF1E3A66);
  static const positive = Color(0xFF1B8A5A);
  static const warning = Color(0xFFB7791F);
  static const danger = Color(0xFFC53030);
  static const info = Color(0xFF2B6CB0);

  static const space1 = 4.0;
  static const space2 = 8.0;
  static const space3 = 12.0;
  static const space4 = 16.0;
  static const space5 = 24.0;
  static const space6 = 32.0;

  static const radius = 16.0;
  static const radiusSmall = 10.0;

  static const fontFamily = 'IBMPlexSansArabic';
}

enum Tone { positive, warning, danger, info, neutral }

extension ToneColors on Tone {
  Color color(ColorScheme cs) => switch (this) {
        Tone.positive => Tokens.positive,
        Tone.warning => Tokens.warning,
        Tone.danger => Tokens.danger,
        Tone.info => Tokens.info,
        Tone.neutral => cs.onSurfaceVariant,
      };
}

ThemeData buildTheme(Brightness brightness) {
  final cs = ColorScheme.fromSeed(
    seedColor: Tokens.navy,
    brightness: brightness,
    primary: brightness == Brightness.light ? Tokens.navy : const Color(0xFF9DB8E8),
  );
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: cs,
    fontFamily: Tokens.fontFamily,
    scaffoldBackgroundColor: brightness == Brightness.light ? const Color(0xFFF5F7FA) : const Color(0xFF0E1420),
  );
  return base.copyWith(
    appBarTheme: AppBarTheme(
      backgroundColor: base.scaffoldBackgroundColor,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700, color: cs.onSurface),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: cs.surfaceContainerLowest,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Tokens.radius),
        side: BorderSide(color: cs.outlineVariant.withValues(alpha: 0.6)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: cs.surfaceContainerLowest,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: cs.surfaceContainerLowest,
      indicatorColor: cs.primaryContainer,
      labelTextStyle: WidgetStatePropertyAll(base.textTheme.labelSmall?.copyWith(fontWeight: FontWeight.w600)),
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
  );
}
