import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

/// BizPilot design tokens.
///
/// Identity: "flight deck" — deep navy instrument panel, a teal flight-path
/// accent and a gold signal colour for highlights. Semantic colours are always
/// paired with an icon and a label (never colour alone).
class Tokens {
  const Tokens._();

  // Brand
  static const ink = Color(0xFF06111F);
  static const navy = Color(0xFF0B1F3A);
  static const navyLight = Color(0xFF133159);
  static const teal = Color(0xFF12A39B);
  static const tealLight = Color(0xFF5FE0D4);
  static const gold = Color(0xFFF4B740);
  static const sky = Color(0xFF5B8DEF);

  // Semantic
  static const positive = Color(0xFF16A36A);
  static const warning = Color(0xFFD98A0B);
  static const danger = Color(0xFFE0453A);
  static const info = Color(0xFF3B7BEA);

  // Spacing
  static const space1 = 4.0;
  static const space2 = 8.0;
  static const space3 = 12.0;
  static const space4 = 16.0;
  static const space5 = 24.0;
  static const space6 = 32.0;

  static const radius = 22.0;
  static const radiusSmall = 14.0;

  static const fontFamily = 'IBMPlexSansArabic';

  // Motion
  static const fast = Duration(milliseconds: 180);
  static const medium = Duration(milliseconds: 320);
  static const slow = Duration(milliseconds: 650);

  /// Navy → deep teal: hero headers, primary feature cards.
  static const heroGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF0B1F3A), Color(0xFF12365F), Color(0xFF0D5E66)],
    stops: [0, 0.55, 1],
  );

  /// Teal → sky: the AI / Commercial Partner signature.
  static const aiGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF12A39B), Color(0xFF3B7BEA)],
  );

  static const goldGradient = LinearGradient(colors: [Color(0xFFF4B740), Color(0xFFF08A4B)]);

  static List<BoxShadow> softShadow(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return [
      BoxShadow(
        color: dark ? Colors.black.withValues(alpha: 0.35) : const Color(0xFF0B1F3A).withValues(alpha: 0.07),
        blurRadius: 24,
        offset: const Offset(0, 10),
      ),
    ];
  }
}

enum Tone { positive, warning, danger, info, neutral, brand }

extension ToneColors on Tone {
  Color color(ColorScheme cs) => switch (this) {
        Tone.positive => Tokens.positive,
        Tone.warning => Tokens.warning,
        Tone.danger => Tokens.danger,
        Tone.info => Tokens.info,
        Tone.brand => Tokens.teal,
        Tone.neutral => cs.onSurfaceVariant,
      };
}

ThemeData buildTheme(Brightness brightness) {
  final light = brightness == Brightness.light;
  final cs = ColorScheme.fromSeed(
    seedColor: Tokens.teal,
    brightness: brightness,
    primary: light ? Tokens.navy : const Color(0xFF8DB6FF),
    onPrimary: light ? Colors.white : Tokens.ink,
    secondary: Tokens.teal,
    tertiary: Tokens.gold,
    surface: light ? Colors.white : const Color(0xFF0E1828),
    onSurface: light ? const Color(0xFF0E1B2E) : const Color(0xFFE8EEF7),
    onSurfaceVariant: light ? const Color(0xFF5B6B82) : const Color(0xFF9AABC4),
    outlineVariant: light ? const Color(0xFFE4E9F1) : const Color(0xFF1E2C43),
    surfaceContainerLowest: light ? Colors.white : const Color(0xFF0E1828),
    surfaceContainerLow: light ? const Color(0xFFF7F9FC) : const Color(0xFF121E31),
    surfaceContainer: light ? const Color(0xFFEFF3F8) : const Color(0xFF16233A),
    primaryContainer: light ? const Color(0xFFE3ECFA) : const Color(0xFF1A2D4D),
    onPrimaryContainer: light ? Tokens.navy : const Color(0xFFD6E4FF),
  );
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: cs,
    fontFamily: Tokens.fontFamily,
    scaffoldBackgroundColor: light ? const Color(0xFFF3F6FB) : const Color(0xFF060D18),
    // Sparkle ripple needs a shader asset; the web preview host can't serve it.
    splashFactory: kIsWeb ? InkRipple.splashFactory : InkSparkle.splashFactory,
  );
  final t = base.textTheme;
  return base.copyWith(
    textTheme: t.copyWith(
      headlineLarge: t.headlineLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5),
      headlineMedium: t.headlineMedium?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5),
      headlineSmall: t.headlineSmall?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3),
      titleLarge: t.titleLarge?.copyWith(fontWeight: FontWeight.w700),
      titleMedium: t.titleMedium?.copyWith(fontWeight: FontWeight.w700),
      labelLarge: t.labelLarge?.copyWith(fontWeight: FontWeight.w600),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: base.scaffoldBackgroundColor,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: t.titleLarge?.copyWith(fontWeight: FontWeight.w800, color: cs.onSurface, fontFamily: Tokens.fontFamily),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: cs.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Tokens.radius),
        side: BorderSide(color: cs.outlineVariant.withValues(alpha: light ? 0.9 : 0.7)),
      ),
    ),
    listTileTheme: ListTileThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      iconColor: cs.onSurfaceVariant,
    ),
    dividerTheme: DividerThemeData(color: cs.outlineVariant.withValues(alpha: 0.7), space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: light ? const Color(0xFFF7F9FC) : const Color(0xFF121E31),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: BorderSide(color: cs.outlineVariant)),
      focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: const BorderSide(color: Tokens.teal, width: 1.6)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(52, 52),
        textStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w700, fontSize: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(52, 52),
        textStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w700, fontSize: 15),
        side: BorderSide(color: cs.outlineVariant, width: 1.4),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: light ? Tokens.navy : const Color(0xFF8DB6FF),
      foregroundColor: light ? Colors.white : Tokens.ink,
      elevation: 6,
      extendedTextStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w700),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      side: BorderSide(color: cs.outlineVariant),
      labelStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w600),
    ),
    tabBarTheme: TabBarThemeData(
      labelStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w700),
      unselectedLabelStyle: const TextStyle(fontFamily: Tokens.fontFamily, fontWeight: FontWeight.w500),
      indicatorSize: TabBarIndicatorSize.label,
      indicator: UnderlineTabIndicator(
        borderSide: const BorderSide(color: Tokens.teal, width: 3),
        borderRadius: BorderRadius.circular(3),
      ),
      dividerColor: Colors.transparent,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: cs.surface,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: cs.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: light ? Tokens.navy : const Color(0xFF1A2D4D),
      contentTextStyle: const TextStyle(fontFamily: Tokens.fontFamily, color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    sliderTheme: base.sliderTheme.copyWith(activeTrackColor: Tokens.teal, thumbColor: Tokens.teal),
    checkboxTheme: CheckboxThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Tokens.teal : null),
    ),
  );
}
