import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:material_ui/material_ui.dart';

import '../core/theme.dart';

/// Motion + visual building blocks. Every looping animation respects the
/// system "reduce motion" setting (also used by tests to keep them stable).
bool reduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

extension EnterFx on Widget {
  /// Staggered entrance: fade + rise. [i] is the item's position.
  Widget enter(int i, {double dy = 0.06, int stepMs = 45, int maxSteps = 10}) =>
      animate(delay: Duration(milliseconds: stepMs * math.min(i, maxSteps)))
          .fadeIn(duration: Tokens.medium, curve: Curves.easeOutCubic)
          .slideY(begin: dy, end: 0, duration: Tokens.medium, curve: Curves.easeOutCubic);
}

/// Number that counts up to [value] (and animates between later values).
class CountUp extends StatelessWidget {
  const CountUp({super.key, required this.value, required this.format, this.style, this.duration = Tokens.slow});
  final double value;
  final String Function(double v) format;
  final TextStyle? style;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return Text(format(value), style: style);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value),
      duration: duration + const Duration(milliseconds: 250),
      curve: Curves.easeOutExpo,
      builder: (_, v, _) => Text(format(v), style: style, maxLines: 1),
    );
  }
}

/// Animated circular progress with a gradient sweep.
class RingProgress extends StatelessWidget {
  const RingProgress({
    super.key,
    required this.progress,
    this.size = 64,
    this.stroke = 7,
    this.track = const Color(0x33FFFFFF),
    this.gradient = const [Tokens.tealLight, Tokens.gold],
    this.child,
  });
  final double progress;
  final double size;
  final double stroke;
  final Color track;
  final List<Color> gradient;
  final Widget? child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: progress.clamp(0, 1).toDouble()),
    duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 1200),
    curve: Curves.easeOutCubic,
    builder: (_, p, _) => SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _RingPainter(p, stroke, track, gradient, Directionality.of(context) == TextDirection.rtl),
        child: Center(child: child),
      ),
    ),
  );
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.p, this.stroke, this.track, this.colors, this.rtl);
  final double p, stroke;
  final Color track;
  final List<Color> colors;
  final bool rtl;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final r = rect.deflate(stroke / 2);
    canvas.drawArc(
      r,
      0,
      math.pi * 2,
      false,
      Paint()
        ..color = track
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke,
    );
    if (p <= 0) return;
    final sweep = math.pi * 2 * p * (rtl ? -1 : 1);
    canvas.drawArc(
      r,
      -math.pi / 2,
      sweep,
      false,
      Paint()
        ..shader = SweepGradient(colors: colors, transform: const GradientRotation(-math.pi / 2)).createShader(rect)
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = stroke,
    );
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.p != p || o.rtl != rtl;
}

/// Gentle press-in scale + haptic, for anything tappable that isn't a button.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.onTap, this.scale = 0.97});
  final Widget child;
  final VoidCallback? onTap;
  final double scale;
  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;
  void _set(bool v) {
    if (widget.onTap != null && _down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTapDown: (_) => _set(true),
    onTapUp: (_) => _set(false),
    onTapCancel: () => _set(false),
    onTap: widget.onTap == null
        ? null
        : () {
            HapticFeedback.selectionClick();
            widget.onTap!();
          },
    child: AnimatedScale(
      scale: _down ? widget.scale : 1,
      duration: Tokens.fast,
      curve: Curves.easeOut,
      child: widget.child,
    ),
  );
}

/// Tinted rounded square holding a duotone icon.
class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, required this.color, this.size = 40, this.onDark = false});
  final IconData icon;
  final Color color;
  final double size;
  final bool onDark;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: color.withValues(alpha: onDark ? 0.22 : 0.12),
      borderRadius: BorderRadius.circular(size * 0.32),
    ),
    alignment: Alignment.center,
    child: Icon(icon, size: size * 0.52, color: onDark ? Colors.white : color),
  );
}

/// BizPilot mark: a navigation arrow on the flight-deck gradient.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 44, this.glow = false});
  final double size;
  final bool glow;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFF16C2B5), Color(0xFF1B4E8A), Color(0xFF0B1F3A)],
      ),
      borderRadius: BorderRadius.circular(size * 0.3),
      border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
      boxShadow: glow
          ? [BoxShadow(color: Tokens.teal.withValues(alpha: 0.45), blurRadius: size * 0.6, spreadRadius: 1)]
          : null,
    ),
    child: CustomPaint(painter: _ArrowPainter()),
  );
}

class _ArrowPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size s) {
    final w = s.width, h = s.height;
    final path = Path()
      ..moveTo(w * 0.72, h * 0.24)
      ..lineTo(w * 0.56, h * 0.76)
      ..lineTo(w * 0.47, h * 0.53)
      ..lineTo(w * 0.24, h * 0.44)
      ..close();
    canvas.drawPath(path, Paint()..color = Colors.white);
    canvas.drawCircle(Offset(w * 0.28, h * 0.74), w * 0.07, Paint()..color = Tokens.gold);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Slowly drifting glow orbs behind hero areas.
class AuroraBackground extends StatefulWidget {
  const AuroraBackground({super.key, required this.child, this.gradient = Tokens.heroGradient});
  final Widget child;
  final Gradient gradient;
  @override
  State<AuroraBackground> createState() => _AuroraBackgroundState();
}

class _AuroraBackgroundState extends State<AuroraBackground> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 14));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (reduceMotion(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(gradient: widget.gradient),
    child: AnimatedBuilder(
      animation: _c,
      builder: (_, child) => CustomPaint(painter: _OrbPainter(_c.value), child: child),
      child: widget.child,
    ),
  );
}

class _OrbPainter extends CustomPainter {
  _OrbPainter(this.t);
  final double t;

  @override
  void paint(Canvas canvas, Size s) {
    void orb(Color c, double cx, double cy, double r) {
      final center = Offset(s.width * cx, s.height * cy);
      canvas.drawCircle(
        center,
        r,
        Paint()
          ..shader = RadialGradient(colors: [c.withValues(alpha: 0.45), c.withValues(alpha: 0)])
              .createShader(Rect.fromCircle(center: center, radius: r)),
      );
    }

    final a = t * math.pi * 2;
    orb(Tokens.teal, 0.85 + 0.08 * math.sin(a), 0.15 + 0.06 * math.cos(a), s.shortestSide * 0.75);
    orb(Tokens.sky, 0.1 + 0.07 * math.cos(a * 0.8), 0.85 + 0.05 * math.sin(a), s.shortestSide * 0.6);
    orb(Tokens.gold, 0.55 + 0.1 * math.sin(a * 1.3), 0.55 + 0.08 * math.cos(a * 0.6), s.shortestSide * 0.28);
  }

  @override
  bool shouldRepaint(_OrbPainter o) => o.t != t;
}

/// Minimal animated sparkline with gradient fill.
class Sparkline extends StatelessWidget {
  const Sparkline({super.key, required this.values, this.color = Colors.white, this.height = 56, this.rtl = false});
  final List<double> values;
  final Color color;
  final double height;
  final bool rtl;

  @override
  Widget build(BuildContext context) {
    if (values.length < 2) return SizedBox(height: height);
    final n = values.length;
    final spots = [for (var i = 0; i < n; i++) FlSpot((rtl ? n - 1 - i : i).toDouble(), values[i])]
      ..sort((a, b) => a.x.compareTo(b.x));
    final maxY = values.reduce(math.max);
    return SizedBox(
      height: height,
      child: LineChart(
        LineChartData(
          minY: 0,
          maxY: maxY <= 0 ? 1 : maxY * 1.1,
          gridData: const FlGridData(show: false),
          borderData: FlBorderData(show: false),
          titlesData: const FlTitlesData(show: false),
          lineTouchData: const LineTouchData(enabled: false),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              preventCurveOverShooting: true,
              color: color,
              barWidth: 2.6,
              dotData: const FlDotData(show: false),
              belowBarData: BarAreaData(
                show: true,
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [color.withValues(alpha: 0.35), color.withValues(alpha: 0)],
                ),
              ),
            ),
          ],
        ),
        duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 600),
      ),
    );
  }
}

/// Floating glass navigation bar with an animated selection pill.
class GlassNavBar extends StatelessWidget {
  const GlassNavBar({super.key, required this.index, required this.items, required this.onSelect});
  final int index;
  final List<(IconData, IconData, String)> items; // icon, selected icon, label
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final bottom = MediaQuery.paddingOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(12, 0, 12, math.max(bottom, 10)),
      child: Container(
        height: 68,
        decoration: BoxDecoration(
          color: dark ? const Color(0xFF0E1828).withValues(alpha: 0.96) : Colors.white.withValues(alpha: 0.97),
          borderRadius: BorderRadius.circular(26),
          border: Border.all(color: cs.outlineVariant.withValues(alpha: 0.8)),
          boxShadow: [
            BoxShadow(
              color: (dark ? Colors.black : Tokens.navy).withValues(alpha: dark ? 0.5 : 0.12),
              blurRadius: 30,
              offset: const Offset(0, 12),
            ),
          ],
        ),
        child: LayoutBuilder(
          builder: (context, c) {
            final w = c.maxWidth / items.length;
            final rtl = Directionality.of(context) == TextDirection.rtl;
            final left = (rtl ? items.length - 1 - index : index) * w;
            return Stack(
              children: [
                AnimatedPositioned(
                  duration: Tokens.medium,
                  curve: Curves.easeOutBack,
                  left: left + 8,
                  top: 8,
                  width: w - 16,
                  height: 52,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: dark ? null : const LinearGradient(colors: [Color(0xFFE6F6F4), Color(0xFFE3ECFA)]),
                      color: dark ? const Color(0xFF1A2D4D) : null,
                      borderRadius: BorderRadius.circular(18),
                    ),
                  ),
                ),
                Row(
                  children: [
                    for (var i = 0; i < items.length; i++)
                      Expanded(
                        child: Semantics(
                          selected: i == index,
                          button: true,
                          label: items[i].$3,
                          child: InkResponse(
                            onTap: () {
                              HapticFeedback.selectionClick();
                              onSelect(i);
                            },
                            radius: 32,
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                AnimatedSwitcher(
                                  duration: Tokens.fast,
                                  transitionBuilder: (child, a) => ScaleTransition(scale: a, child: child),
                                  child: Icon(
                                    i == index ? items[i].$2 : items[i].$1,
                                    key: ValueKey(i == index),
                                    size: 24,
                                    color: i == index ? (dark ? Colors.white : Tokens.navy) : cs.onSurfaceVariant,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                AnimatedDefaultTextStyle(
                                  duration: Tokens.fast,
                                  style: TextStyle(
                                    fontFamily: Tokens.fontFamily,
                                    fontSize: 11,
                                    fontWeight: i == index ? FontWeight.w700 : FontWeight.w500,
                                    color: i == index ? (dark ? Colors.white : Tokens.navy) : cs.onSurfaceVariant,
                                  ),
                                  child: Text(items[i].$3, maxLines: 1, overflow: TextOverflow.fade, softWrap: false),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Card with the soft elevated look used for primary content blocks.
class SoftCard extends StatelessWidget {
  const SoftCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(Tokens.space4),
    this.onTap,
    this.gradient,
    this.color,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Gradient? gradient;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final radius = BorderRadius.circular(Tokens.radius);
    final inner = Padding(padding: padding, child: child);
    final box = DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: Tokens.softShadow(context)),
      child: Material(
        color: gradient == null ? (color ?? cs.surface) : Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: gradient == null ? BorderSide(color: cs.outlineVariant.withValues(alpha: 0.7)) : BorderSide.none,
        ),
        clipBehavior: Clip.antiAlias,
        child: gradient == null
            ? inner
            : Ink(
                decoration: BoxDecoration(gradient: gradient),
                child: inner,
              ),
      ),
    );
    return onTap == null ? box : Pressable(onTap: onTap, child: box);
  }
}
