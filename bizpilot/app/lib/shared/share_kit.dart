import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../core/theme.dart';
import '../state/storage.dart';
import 'widgets.dart';

/// Shares a text file (CSV, backup…) with two always-available paths:
/// the system share sheet (phones) and Copy (works everywhere, including
/// viewers that block downloads).
Future<void> showShareTextSheet(
  BuildContext context,
  WidgetRef ref, {
  required String title,
  required String filename,
  required String mimeType,
  required String content,
  bool withBom = false,
}) async {
  final l = context.l10n;
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (c) => Padding(
      padding: const EdgeInsets.fromLTRB(Tokens.space4, 0, Tokens.space4, Tokens.space5),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(title, style: Theme.of(c).textTheme.titleLarge),
        const SizedBox(height: 4),
        Text(filename, style: const TextStyle(color: Tokens.muted)),
        const SizedBox(height: Tokens.space3),
        Container(
          constraints: const BoxConstraints(maxHeight: 160),
          padding: const EdgeInsets.all(Tokens.space3),
          decoration: BoxDecoration(color: Tokens.surfaceHigh, borderRadius: BorderRadius.circular(Tokens.radiusSmall)),
          child: SingleChildScrollView(
            child: Text(
              content.length > 1500 ? '${content.substring(0, 1500)}…' : content,
              style: const TextStyle(fontFamily: 'monospace', fontSize: 11, color: Tokens.text),
            ),
          ),
        ),
        const SizedBox(height: Tokens.space4),
        Row(children: [
          Expanded(
            child: OutlinedButton.icon(
              icon: const Icon(AppIcons.copyText),
              label: Text(l.copyText),
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: content));
                if (c.mounted) {
                  Navigator.pop(c);
                  showMessage(context, l.copied);
                }
              },
            ),
          ),
          const SizedBox(width: Tokens.space3),
          Expanded(
            child: FilledButton.icon(
              icon: const Icon(AppIcons.shareFile),
              label: Text(l.shareFile),
              onPressed: () async {
                try {
                  final bytes = Uint8List.fromList([if (withBom) ...[0xEF, 0xBB, 0xBF], ...utf8.encode(content)]);
                  await SharePlus.instance.share(ShareParams(
                    files: [XFile.fromData(bytes, mimeType: mimeType, name: filename)],
                    fileNameOverrides: [filename],
                    subject: title,
                    sharePositionOrigin: shareOrigin(c),
                  ));
                  if (c.mounted) Navigator.pop(c);
                } catch (e) {
                  ref.read(storageProvider).logError('share $filename: $e');
                  if (c.mounted) showMessage(context, l.errGeneric, error: true);
                }
              },
            ),
          ),
        ]),
      ]),
    ),
  );
}

/// Anchor for the iPad share popover (required there; ignored on phones).
Rect? shareOrigin(BuildContext context) {
  final box = context.findRenderObject();
  return box is RenderBox && box.hasSize ? box.localToGlobal(Offset.zero) & box.size : null;
}

/// Picking today keeps the current time; a past day is stored at noon so a
/// time-zone shift never moves it to another day.
DateTime pickedDay(DateTime picked, DateTime now) =>
    DateUtils.isSameDay(picked, now) ? now : DateTime(picked.year, picked.month, picked.day, 12);

/// Date input that opens the platform date picker (past year → today).
class DateField extends StatelessWidget {
  const DateField({super.key, required this.value, required this.onChanged, required this.format});
  final DateTime value;
  final ValueChanged<DateTime> onChanged;
  final String Function(DateTime) format;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    return InkWell(
      borderRadius: BorderRadius.circular(Tokens.radiusSmall),
      onTap: () async {
        final picked = await showDatePicker(
          context: context,
          initialDate: value,
          firstDate: DateTime(now.year - 1, now.month, now.day),
          lastDate: now,
        );
        if (picked != null) onChanged(picked);
      },
      child: InputDecorator(
        decoration: InputDecoration(labelText: context.l10n.date, prefixIcon: const Icon(AppIcons.calendarDots)),
        child: Text(format(value), style: const TextStyle(fontWeight: FontWeight.w600)),
      ),
    );
  }
}
