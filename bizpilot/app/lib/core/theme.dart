import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

/// BizPilot design tokens — "Midnight Blue".
///
/// One deliberate visual world: a deep midnight-blue canvas, glass cards and
/// electric-blue / cyan light. Semantic colours always come with an icon and a
/// label (never colour alone).
class Tokens {
  const Tokens._();

  // Canvas
  static const bg0 = Color(0xFF030918);
  static const bg1 = Color(0xFF071230);
  static const bg2 = Color(0xFF0B1C4D);
  static const surface = Color(0xFF0F2152);
  static const surfaceHigh = Color(0xFF15296A);
  static const line = Color(0x1FFFFFFF);

  // Blues
  static const blue = Color(0xFF3B82F6);
  static const blueBright = Color(0xFF60A5FA);
  static const royal = Color(0xFF2547F4);
  static const indigo = Color(0xFF6366F1);
  static const cyan = Color(0xFF22D3EE);
  static const ice = Color(0xFFBFDBFE);

  // Text
  static const text = Color(0xFFF1F5FF);
  static const muted = Color(0xFF9BAAD0);
  static const faint = Color(0xFF6B7BA6);

  // Semantic (tuned for dark backgrounds)
  static const positive = Color(0xFF34D399);
  static const warning = Color(0xFFFBBF24);
  static const danger = Color(0xFFF87171);
  static const info = Color(0xFF60A5FA);

  // Legacy names still used by some screens.
  static const navy = Color(0xFF0B1C4D);
  static const ink = bg0;
  static const navyLight = surfaceHigh;
  static const teal = cyan;
  static const tealLight = Color(0xFF7DE8F7);
  static const gold = warning;
  static const sky = blueBright;

  // Spacing
  static const space1 = 4.0;
  static const space2 = 8.0;
  static const space3 = 12.0;
  static const space4 = 16.0;
  static const space5 = 24.0;
  static const space6 = 32.0;

  static const radius = 24.0;
  static const radiusSmall = 16.0;

  static const fontFamily = 'IBMPlexSansArabic';

  // Motion
  static const fast = Duration(milliseconds: 180);
  static const medium = Duration(milliseconds: 340);
  static const slow = Duration(milliseconds: 700);

  /// App canvas behind every screen.
  static const canvasGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFF0A1A4A), Color(0xFF061232), Color(0xFF030918)],
    stops: [0, 0.45, 1],
  );

  /// Primary hero: royal → electric blue → cyan.
  static const heroGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF1E3FD8), Color(0xFF2F6BF0), Color(0xFF1AB3E6)],
    stops: [0, 0.55, 1],
  );

  static const aiGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF22D3EE), Color(0xFF3B82F6), Color(0xFF6366F1)],
  );

  /// Card faces for the swipeable hero deck.
  static const deck = [
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF2547F4), Color(0xFF1B2FA8), Color(0xFF14207A)]),
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0EA5E9), Color(0xFF2563EB), Color(0xFF1E3A8A)]),
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF6366F1), Color(0xFF3B5BDB), Color(0xFF1E2A78)]),
  ];

  static const glassGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF14296A), Color(0xFF0D1C4A)],
  );

  static List<BoxShadow> softShadow(BuildContext context) => const [
        BoxShadow(color: Color(0x66000615), blurRadius: 28, offset: Offset(0, 14)),
      ];

  static List<BoxShadow> glow(Color c, {double strength = 0.55, double blur = 26}) => [
        BoxShadow(color: c.withValues(alpha: strength), blurRadius: blur, offset: const Offset(0, 8)),
      ];
}

enum Tone { positive, warning, danger, info, neutral, brand }

extension ToneColors on Tone {
  Color color(ColorScheme cs) => switch (this) {
        Tone.positive => Tokens.positive,
        Tone.warning => Tokens.warning,
        Tone.danger => Tokens.danger,
        Tone.info => Tokens.blueBright,
        Tone.brand => Tokens.cyan,
        Tone.neutral => Tokens.muted,
      };
}

/// Single, deliberate dark-blue theme (the [brightness] argument is kept for
/// API compatibility; both slots return the same look).
ThemeData buildTheme([Brightness brightness = Brightness.dark]) {
  const cs = ColorScheme(
    brightness: Brightness.dark,
    primary: Tokens.blueBright,
    onPrimary: Tokens.bg0,
    primaryContainer: Color(0xFF1C3A8F),
    onPrimaryContainer: Color(0xFFDCE8FF),
    secondary: Tokens.cyan,
    onSecondary: Tokens.bg0,
    tertiary: Tokens.indigo,
    onTertiary: Colors.white,
    error: Tokens.danger,
    onError: Tokens.bg0,
    surface: Tokens.surface,
    onSurface: Tokens.text,
    onSurfaceVariant: Tokens.muted,
    outline: Color(0x40FFFFFF),
    outlineVariant: Tokens.line,
    surfaceContainerLowest: Tokens.bg1,
    surfaceContainerLow: Color(0xFF0C1A45),
    surfaceContainer: Tokens.surface,
    surfaceContainerHigh: Tokens.surfaceHigh,
    surfaceContainerHighest: Color(0xFF1B3279),
    inverseSurface: Color(0xFFE6EEFF),
    onInverseSurface: Tokens.bg1,
    shadow: Colors.black,
  );
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: cs,
    brightness: Brightness.dark,
    fontFamily: Tokens.fontFamily,
    scaffoldBackgroundColor: Colors.transparent,
    canvasColor: Tokens.bg1,
    // Sparkle ripple needs a shader asset; the web preview host can't serve it.
    splashFactory: kIsWeb ? InkRipple.splashFactory : InkSparkle.splashFactory,
  );
  final t = base.textTheme.apply(bodyColor: Tokens.text, displayColor: Tokens.text);
  const ff = Tokens.fontFamily;
  return base.copyWith(
    textTheme: t.copyWith(
      headlineLarge: t.headlineLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.6),
      headlineMedium: t.headlineMedium?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5),
      headlineSmall: t.headlineSmall?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.3),
      titleLarge: t.titleLarge?.copyWith(fontWeight: FontWeight.w800),
      titleMedium: t.titleMedium?.copyWith(fontWeight: FontWeight.w700),
      bodySmall: t.bodySmall?.copyWith(color: Tokens.muted),
      labelLarge: t.labelLarge?.copyWith(fontWeight: FontWeight.w700),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      surfaceTintColor: Colors.transparent,
      foregroundColor: Tokens.text,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: t.titleLarge?.copyWith(fontWeight: FontWeight.w800, color: Tokens.text, fontFamily: ff),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: Tokens.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Tokens.radius),
        side: const BorderSide(color: Tokens.line),
      ),
    ),
    listTileTheme: ListTileThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      iconColor: Tokens.muted,
      textColor: Tokens.text,
      subtitleTextStyle: const TextStyle(fontFamily: ff, color: Tokens.muted, fontSize: 13),
      minVerticalPadding: 12,
    ),
    dividerTheme: const DividerThemeData(color: Tokens.line, space: 1),
    iconTheme: const IconThemeData(color: Tokens.text),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFF0C1A45),
      labelStyle: const TextStyle(color: Tokens.muted),
      hintStyle: const TextStyle(color: Tokens.faint),
      prefixIconColor: Tokens.muted,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: const BorderSide(color: Tokens.line)),
      focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Tokens.radiusSmall), borderSide: const BorderSide(color: Tokens.blueBright, width: 1.6)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Tokens.blue,
        foregroundColor: Colors.white,
        minimumSize: const Size(56, 56),
        textStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w700, fontSize: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Tokens.text,
        minimumSize: const Size(56, 56),
        textStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w700, fontSize: 15),
        side: const BorderSide(color: Color(0x33FFFFFF), width: 1.4),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: Tokens.blueBright,
        textStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w700),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: Tokens.blue,
      foregroundColor: Colors.white,
      elevation: 10,
      extendedTextStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w700),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: const Color(0xFF0C1A45),
      selectedColor: Tokens.blue,
      checkmarkColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      side: const BorderSide(color: Tokens.line),
      labelStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w600, color: Tokens.text),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: Colors.white,
      unselectedLabelColor: Tokens.muted,
      labelStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w800),
      unselectedLabelStyle: const TextStyle(fontFamily: ff, fontWeight: FontWeight.w500),
      indicatorSize: TabBarIndicatorSize.tab,
      indicator: BoxDecoration(gradient: Tokens.heroGradient, borderRadius: BorderRadius.circular(14)),
      dividerColor: Colors.transparent,
      splashBorderRadius: BorderRadius.circular(14),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Color(0xFF0D1C4A),
      showDragHandle: true,
      dragHandleColor: Color(0x55FFFFFF),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(30))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: const Color(0xFF0D1C4A),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26), side: const BorderSide(color: Tokens.line)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: const Color(0xFF1C3A8F),
      contentTextStyle: const TextStyle(fontFamily: ff, color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: SegmentedButton.styleFrom(
        backgroundColor: const Color(0xFF0C1A45),
        foregroundColor: Tokens.muted,
        selectedBackgroundColor: Tokens.blue,
        selectedForegroundColor: Colors.white,
        side: const BorderSide(color: Tokens.line),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : Tokens.muted),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Tokens.blue : const Color(0xFF0C1A45)),
    ),
    sliderTheme: base.sliderTheme.copyWith(
      activeTrackColor: Tokens.blueBright,
      inactiveTrackColor: const Color(0x33FFFFFF),
      thumbColor: Colors.white,
      overlayColor: Tokens.blue.withValues(alpha: 0.2),
    ),
    checkboxTheme: CheckboxThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
      side: const BorderSide(color: Tokens.muted, width: 1.6),
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Tokens.blue : null),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Tokens.blueBright),
    tooltipTheme: TooltipThemeData(
      decoration: BoxDecoration(color: const Color(0xFF1C3A8F), borderRadius: BorderRadius.circular(10)),
      textStyle: const TextStyle(fontFamily: ff, color: Colors.white),
    ),
  );
}
