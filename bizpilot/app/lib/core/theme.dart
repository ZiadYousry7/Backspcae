import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

/// BizPilot design tokens — "Clear Blue".
///
/// Light, calm and readable: cool blue-white canvas, white cards and one
/// strong royal-blue for primary actions and hero areas. Semantic colours
/// always come with an icon and a label (never colour alone).
class Tokens {
  const Tokens._();

  // Canvas (light, cool blue-white)
  static const bg0 = Color(0xFFE6EDFB);
  static const bg1 = Color(0xFFF4F7FD);
  static const bg2 = Color(0xFFEAF0FC);
  static const surface = Color(0xFFFFFFFF);
  static const surfaceHigh = Color(0xFFEEF3FD);
  static const line = Color(0xFFE2E8F4);

  // Brand (sampled from the BizPilot logo)
  static const mint = Color(0xFF00ECBB);
  static const blue = Color(0xFF015AFF);
  static const blueBright = Color(0xFF00A5FF);
  static const royal = Color(0xFF0040D8);
  static const brandNavy = Color(0xFF000026);
  static const indigo = Color(0xFF2A3FD6);
  static const cyan = Color(0xFF00A5FF);
  static const ice = Color(0xFFDCEAFF);
  static const mintDeep = Color(0xFF00A389);

  // Text
  static const text = Color(0xFF0B1B3F);
  static const muted = Color(0xFF5B6B8C);
  static const faint = Color(0xFF8A97B3);

  // Semantic
  static const positive = Color(0xFF059669);
  static const warning = Color(0xFFD97706);
  static const danger = Color(0xFFDC2626);
  static const info = Color(0xFF015AFF);

  // Legacy names still used by some screens.
  static const navy = text;
  static const ink = brandNavy;
  static const navyLight = Color(0xFF1E3A8A);
  static const teal = cyan;
  static const tealLight = Color(0xFF9FF7E2);
  static const gold = Color(0xFFFBBF24);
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

  /// App canvas behind every screen (static: no per-frame repaint).
  static const canvasGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFFE9F0FF), Color(0xFFF4F7FD), Color(0xFFF7F9FE)],
    stops: [0, 0.35, 1],
  );

  /// Primary hero: the logo's blue family.
  static const heroGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF0040D8), Color(0xFF015AFF), Color(0xFF00A5FF)],
    stops: [0, 0.55, 1],
  );

  /// The logo itself: mint → sky → blue. Signature for brand moments
  /// (centre button, AI, success, charts).
  static const brandGradient = LinearGradient(
    begin: AlignmentDirectional.topEnd,
    end: AlignmentDirectional.bottomStart,
    colors: [Color(0xFF00ECBB), Color(0xFF00A5FF), Color(0xFF015AFF)],
  );
  static const aiGradient = brandGradient;

  /// Logo background: deep navy.
  static const navyGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFF020A4A), Color(0xFF000026), Color(0xFF00001A)],
  );

  static const deck = [
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0040D8), Color(0xFF015AFF), Color(0xFF00A5FF)]),
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF006A63), Color(0xFF00A389), Color(0xFF00C9A3)]),
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF000026), Color(0xFF0A1F7A), Color(0xFF015AFF)]),
  ];

  static const glassGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFFFFFFFF), Color(0xFFFBFCFF)],
  );

  static List<BoxShadow> softShadow(BuildContext context) => const [
        BoxShadow(color: Color(0x141D4ED8), blurRadius: 24, offset: Offset(0, 10)),
        BoxShadow(color: Color(0x0A0B1B3F), blurRadius: 4, offset: Offset(0, 1)),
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

/// Single, deliberate light-blue theme (the [brightness] argument is kept for
/// API compatibility; both slots return the same look).
ThemeData buildTheme([Brightness brightness = Brightness.dark]) {
  const cs = ColorScheme(
    brightness: Brightness.light,
    primary: Tokens.blue,
    onPrimary: Colors.white,
    primaryContainer: Tokens.ice,
    onPrimaryContainer: Color(0xFF002A8F),
    secondary: Tokens.mintDeep,
    onSecondary: Colors.white,
    tertiary: Tokens.indigo,
    onTertiary: Colors.white,
    error: Tokens.danger,
    onError: Colors.white,
    surface: Tokens.surface,
    onSurface: Tokens.text,
    onSurfaceVariant: Tokens.muted,
    outline: Color(0xFFCBD5E6),
    outlineVariant: Tokens.line,
    surfaceContainerLowest: Colors.white,
    surfaceContainerLow: Color(0xFFF8FAFF),
    surfaceContainer: Tokens.surfaceHigh,
    surfaceContainerHigh: Color(0xFFE6EDFB),
    surfaceContainerHighest: Color(0xFFDDE6F8),
    inverseSurface: Tokens.ink,
    onInverseSurface: Colors.white,
    shadow: Color(0xFF0B1B3F),
  );
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: cs,
    brightness: Brightness.light,
    fontFamily: Tokens.fontFamily,
    scaffoldBackgroundColor: Colors.transparent,
    canvasColor: Colors.white,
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
      fillColor: const Color(0xFFF7F9FE),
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
        side: const BorderSide(color: Color(0xFFCBD5E6), width: 1.4),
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
      backgroundColor: Colors.white,
      selectedColor: Tokens.ice,
      checkmarkColor: Tokens.blue,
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
      backgroundColor: Colors.white,
      showDragHandle: true,
      dragHandleColor: Color(0xFFCBD5E6),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(30))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Tokens.ink,
      contentTextStyle: const TextStyle(fontFamily: ff, color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: SegmentedButton.styleFrom(
        backgroundColor: Colors.white,
        foregroundColor: Tokens.muted,
        selectedBackgroundColor: Tokens.blue,
        selectedForegroundColor: Colors.white,
        side: const BorderSide(color: Tokens.line),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : Tokens.muted),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Tokens.blue : const Color(0xFFE2E8F4)),
    ),
    sliderTheme: base.sliderTheme.copyWith(
      activeTrackColor: Tokens.blueBright,
      inactiveTrackColor: Tokens.ice,
      thumbColor: Tokens.blue,
      overlayColor: Tokens.blue.withValues(alpha: 0.2),
    ),
    checkboxTheme: CheckboxThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
      side: const BorderSide(color: Tokens.muted, width: 1.6),
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Tokens.blue : null),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Tokens.blueBright),
    tooltipTheme: TooltipThemeData(
      decoration: BoxDecoration(color: Tokens.ink, borderRadius: BorderRadius.circular(10)),
      textStyle: const TextStyle(fontFamily: ff, color: Colors.white),
    ),
  );
}
