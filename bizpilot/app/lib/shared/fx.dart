import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:material_ui/material_ui.dart';

import '../core/theme.dart';

/// Motion + visual building blocks. Every looping or pointer-driven effect
/// respects the system "reduce motion" setting (tests rely on it too).
bool reduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

extension EnterFx on Widget {
  /// Staggered entrance: fade + rise. [i] is the item's position.
  Widget enter(int i, {double dy = 0.08, int stepMs = 50, int maxSteps = 10}) => animate(
        delay: Duration(milliseconds: stepMs * math.min(i, maxSteps)),
      )
          .fadeIn(duration: Tokens.medium, curve: Curves.easeOutCubic)
          .slideY(begin: dy, end: 0, duration: Tokens.medium, curve: Curves.easeOutCubic)
          .scaleXY(begin: 0.96, end: 1, duration: Tokens.medium, curve: Curves.easeOutCubic);
}

/// The midnight-blue canvas behind every screen, with slow drifting light.
class AppCanvas extends StatefulWidget {
  const AppCanvas({super.key, required this.child});
  final Widget child;
  @override
  State<AppCanvas> createState() => _AppCanvasState();
}

class _AppCanvasState extends State<AppCanvas> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 18));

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
        decoration: const BoxDecoration(gradient: Tokens.canvasGradient),
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, child) => CustomPaint(painter: _GlowPainter(_c.value, subtle: true), child: child),
          child: widget.child,
        ),
      );
}

/// Same drifting light, on a custom gradient (hero areas, onboarding).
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
          builder: (_, child) => CustomPaint(painter: _GlowPainter(_c.value), child: child),
          child: widget.child,
        ),
      );
}

class _GlowPainter extends CustomPainter {
  _GlowPainter(this.t, {this.subtle = false});
  final double t;
  final bool subtle;

  @override
  void paint(Canvas canvas, Size s) {
    final k = subtle ? 0.55 : 1.0;
    void orb(Color c, double cx, double cy, double r, double a) {
      final center = Offset(s.width * cx, s.height * cy);
      canvas.drawCircle(
        center,
        r,
        Paint()
          ..shader = RadialGradient(colors: [c.withValues(alpha: a * k), c.withValues(alpha: 0)])
              .createShader(Rect.fromCircle(center: center, radius: r)),
      );
    }

    final a = t * math.pi * 2;
    final m = math.max(s.width, 360.0);
    orb(Tokens.blue, 0.9 + 0.06 * math.sin(a), 0.08 + 0.04 * math.cos(a), m * 0.75, 0.45);
    orb(Tokens.cyan, 0.05 + 0.06 * math.cos(a * 0.8), subtle ? 0.45 : 0.9, m * 0.55, 0.28);
    orb(Tokens.indigo, 0.6 + 0.08 * math.sin(a * 1.3), subtle ? 0.85 : 0.5, m * 0.5, 0.3);
  }

  @override
  bool shouldRepaint(_GlowPainter o) => o.t != t;
}

/// Interactive 3D tilt: the card leans toward the finger / cursor and a soft
/// glare follows it; it springs back on release.
class TiltCard extends StatefulWidget {
  const TiltCard({super.key, required this.child, this.maxAngle = 0.16, this.radius = Tokens.radius, this.glare = true});
  final Widget child;
  final double maxAngle; // radians
  final double radius;
  final bool glare;
  @override
  State<TiltCard> createState() => _TiltCardState();
}

class _TiltCardState extends State<TiltCard> with SingleTickerProviderStateMixin {
  Offset _target = Offset.zero; // -1..1
  Offset _current = Offset.zero;
  Offset _from = Offset.zero;
  bool _active = false;
  late final AnimationController _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 650))
    ..addListener(() => setState(() => _current = Offset.lerp(_from, Offset.zero, Curves.elasticOut.transform(_back.value))!));

  void _update(Offset local, Size size) {
    if (reduceMotion(context)) return;
    _back.stop();
    final dx = (local.dx / size.width * 2 - 1).clamp(-1.0, 1.0);
    final dy = (local.dy / size.height * 2 - 1).clamp(-1.0, 1.0);
    setState(() {
      _active = true;
      _target = Offset(dx, dy);
      _current = _target;
    });
  }

  void _release() {
    if (!_active) return;
    _active = false;
    _from = _current;
    _back.forward(from: 0);
  }

  @override
  void dispose() {
    _back.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        final size = Size(c.maxWidth.isFinite ? c.maxWidth : 300, c.maxHeight.isFinite ? c.maxHeight : 200);
        final m = Matrix4.identity()
          ..setEntry(3, 2, 0.0011)
          ..rotateX(-_current.dy * widget.maxAngle)
          ..rotateY(_current.dx * widget.maxAngle);
        return MouseRegion(
          onHover: (e) => _update(e.localPosition, size),
          onExit: (_) => _release(),
          child: Listener(
            onPointerDown: (e) => _update(e.localPosition, size),
            onPointerMove: (e) => _update(e.localPosition, size),
            onPointerUp: (_) => _release(),
            onPointerCancel: (_) => _release(),
            child: Transform(
              alignment: Alignment.center,
              transform: m,
              child: Stack(children: [
                widget.child,
                if (widget.glare && _current != Offset.zero)
                  Positioned.fill(
                    child: IgnorePointer(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(widget.radius),
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: RadialGradient(
                              center: Alignment(_current.dx, _current.dy),
                              radius: 0.9,
                              colors: [Colors.white.withValues(alpha: 0.18), Colors.white.withValues(alpha: 0)],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ]),
            ),
          ),
        );
      });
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
    if (reduceMotion(context)) return Text(format(value), style: style, maxLines: 1);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value),
      duration: duration + const Duration(milliseconds: 300),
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
    this.gradient = const [Tokens.cyan, Colors.white],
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
        duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 1300),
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
    canvas.drawArc(r, 0, math.pi * 2, false, Paint()..color = track..style = PaintingStyle.stroke..strokeWidth = stroke);
    if (p <= 0) return;
    canvas.drawArc(
      r,
      -math.pi / 2,
      math.pi * 2 * p * (rtl ? -1 : 1),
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
  const Pressable({super.key, required this.child, this.onTap, this.onLongPress, this.scale = 0.96});
  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double scale;
  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;
  void _set(bool v) {
    if ((widget.onTap != null || widget.onLongPress != null) && _down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true),
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        onLongPress: widget.onLongPress == null
            ? null
            : () {
                HapticFeedback.mediumImpact();
                widget.onLongPress!();
              },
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

/// Glowing tinted tile holding an icon.
class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, required this.color, this.size = 42, this.onDark = true, this.solid = false});
  final IconData icon;
  final Color color;
  final double size;
  final bool onDark;
  final bool solid;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: solid
              ? LinearGradient(colors: [color, Color.lerp(color, Tokens.royal, 0.5)!], begin: Alignment.topLeft, end: Alignment.bottomRight)
              : LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [color.withValues(alpha: 0.28), color.withValues(alpha: 0.10)],
                ),
          borderRadius: BorderRadius.circular(size * 0.34),
          border: Border.all(color: color.withValues(alpha: solid ? 0 : 0.35)),
          boxShadow: solid ? Tokens.glow(color, strength: 0.45, blur: 18) : null,
        ),
        alignment: Alignment.center,
        child: Icon(icon, size: size * 0.5, color: solid ? Colors.white : color),
      );
}

/// BizPilot mark: a navigation arrow on an electric-blue tile.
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
            colors: [Color(0xFF22D3EE), Color(0xFF3B82F6), Color(0xFF2547F4)],
          ),
          borderRadius: BorderRadius.circular(size * 0.3),
          border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
          boxShadow: glow ? Tokens.glow(Tokens.blue, strength: 0.6, blur: size * 0.7) : null,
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
    canvas.drawCircle(Offset(w * 0.28, h * 0.74), w * 0.07, Paint()..color = const Color(0xFFBFF3FF));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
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
    final spots = [for (var i = 0; i < n; i++) FlSpot((rtl ? n - 1 - i : i).toDouble(), values[i])]..sort((a, b) => a.x.compareTo(b.x));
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
              barWidth: 2.4,
              dotData: const FlDotData(show: false),
              belowBarData: BarAreaData(
                show: true,
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [color.withValues(alpha: 0.32), color.withValues(alpha: 0)],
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

/// Segmented selector with a sliding glowing indicator.
class SlidingSegments extends StatelessWidget {
  const SlidingSegments({super.key, required this.labels, required this.index, required this.onChanged});
  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Container(
        height: 46,
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          color: const Color(0xFF0A1740),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Tokens.line),
        ),
        child: LayoutBuilder(builder: (context, c) {
          final w = c.maxWidth / labels.length;
          final rtl = Directionality.of(context) == TextDirection.rtl;
          return Stack(children: [
            AnimatedPositioned(
              duration: Tokens.medium,
              curve: Curves.easeOutBack,
              left: (rtl ? labels.length - 1 - index : index) * w,
              top: 0,
              bottom: 0,
              width: w,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: Tokens.heroGradient,
                  borderRadius: BorderRadius.circular(12),
                  boxShadow: Tokens.glow(Tokens.blue, strength: 0.5, blur: 14),
                ),
              ),
            ),
            Row(children: [
              for (var i = 0; i < labels.length; i++)
                Expanded(
                  child: Semantics(
                    button: true,
                    selected: i == index,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () {
                        HapticFeedback.selectionClick();
                        onChanged(i);
                      },
                      child: Center(
                        child: AnimatedDefaultTextStyle(
                          duration: Tokens.fast,
                          style: TextStyle(
                            fontFamily: Tokens.fontFamily,
                            fontSize: 13,
                            fontWeight: i == index ? FontWeight.w800 : FontWeight.w500,
                            color: i == index ? Colors.white : Tokens.muted,
                          ),
                          child: Text(labels[i], maxLines: 1, overflow: TextOverflow.ellipsis),
                        ),
                      ),
                    ),
                  ),
                ),
            ]),
          ]);
        }),
      );
}

/// Glass navigation bar with a raised "+" button in the middle (Easy Access).
class BlueNavBar extends StatelessWidget {
  const BlueNavBar({super.key, required this.index, required this.items, required this.onSelect, required this.onCenter, required this.centerLabel});
  final int index;
  final List<(IconData, IconData, String)> items; // 4 items: 2 + [center] + 2
  final ValueChanged<int> onSelect;
  final VoidCallback onCenter;
  final String centerLabel;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    Widget item(int i) {
      final on = i == index;
      return Expanded(
        child: Semantics(
          selected: on,
          button: true,
          label: items[i].$3,
          child: InkResponse(
            onTap: () {
              HapticFeedback.selectionClick();
              onSelect(i);
            },
            radius: 34,
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              AnimatedContainer(
                duration: Tokens.medium,
                curve: Curves.easeOutBack,
                padding: EdgeInsets.symmetric(horizontal: on ? 16 : 8, vertical: 5),
                decoration: BoxDecoration(
                  gradient: on ? Tokens.heroGradient : null,
                  borderRadius: BorderRadius.circular(14),
                  boxShadow: on ? Tokens.glow(Tokens.blue, strength: 0.55, blur: 16) : null,
                ),
                child: Icon(on ? items[i].$2 : items[i].$1, size: 22, color: on ? Colors.white : Tokens.muted),
              ),
              const SizedBox(height: 4),
              Text(items[i].$3,
                  maxLines: 1,
                  overflow: TextOverflow.fade,
                  softWrap: false,
                  style: TextStyle(
                    fontFamily: Tokens.fontFamily,
                    fontSize: 11,
                    fontWeight: on ? FontWeight.w800 : FontWeight.w500,
                    color: on ? Colors.white : Tokens.muted,
                  )),
            ]),
          ),
        ),
      );
    }

    return Padding(
      padding: EdgeInsets.fromLTRB(12, 0, 12, math.max(bottom, 10)),
      child: SizedBox(
        height: 84,
        child: Stack(clipBehavior: Clip.none, alignment: Alignment.bottomCenter, children: [
          Container(
            height: 70,
            decoration: BoxDecoration(
              color: const Color(0xF20A1640),
              borderRadius: BorderRadius.circular(26),
              border: Border.all(color: const Color(0x26FFFFFF)),
              boxShadow: const [BoxShadow(color: Color(0x99000615), blurRadius: 30, offset: Offset(0, 12))],
            ),
            child: Row(children: [item(0), item(1), const SizedBox(width: 76), item(2), item(3)]),
          ),
          Positioned(
            top: 0,
            child: Semantics(
              button: true,
              label: centerLabel,
              child: Tooltip(
                message: centerLabel,
                child: Pressable(
                  onTap: onCenter,
                  scale: 0.9,
                  child: Container(
                    width: 62,
                    height: 62,
                    decoration: BoxDecoration(
                      gradient: Tokens.aiGradient,
                      shape: BoxShape.circle,
                      border: Border.all(color: Tokens.bg1, width: 4),
                      boxShadow: Tokens.glow(Tokens.cyan, strength: 0.6, blur: 22),
                    ),
                    child: const Icon(Icons.add_rounded, color: Colors.white, size: 32),
                  ),
                ),
              ),
            ),
          ),
        ]),
      ),
    );
  }
}

/// Glass card used for primary content blocks.
class SoftCard extends StatelessWidget {
  const SoftCard({super.key, required this.child, this.padding = const EdgeInsets.all(Tokens.space4), this.onTap, this.gradient, this.color});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Gradient? gradient;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(Tokens.radius);
    final inner = Padding(padding: padding, child: child);
    final box = DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: Tokens.softShadow(context)),
      child: Material(
        color: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: radius, side: const BorderSide(color: Color(0x24FFFFFF))),
        clipBehavior: Clip.antiAlias,
        child: Ink(
          decoration: BoxDecoration(gradient: gradient ?? (color == null ? Tokens.glassGradient : null), color: color),
          child: inner,
        ),
      ),
    );
    return onTap == null ? box : Pressable(onTap: onTap, child: box);
  }
}
