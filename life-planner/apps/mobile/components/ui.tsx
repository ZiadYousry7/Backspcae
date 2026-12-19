import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/lib/app-context';
import { useTheme } from '@/lib/theme';

export function Screen({ title, right, children, scroll = true }: { title?: string; right?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const c = useTheme();
  const body = <View style={{ padding: 16, gap: 12 }}>{title ? <View style={s.row}><Text style={[s.h1, { color: c.text, flex: 1 }]} accessibilityRole="header">{title}</Text>{right}</View> : null}{children}</View>;
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>{scroll ? <ScrollView keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}</SafeAreaView>;
}
export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: ViewStyle }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 8 }, style]}>
    {title ? <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{title}</Text> : null}{children}</View>;
}
export function T({ children, muted, bold, size = 14, color, style, lines }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number; color?: string; style?: object; lines?: number }) {
  const c = useTheme();
  return <Text numberOfLines={lines} style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, fontWeight: bold ? '700' : '400' }, style]}>{children}</Text>;
}
export function Button({ label, onPress, kind = 'primary', disabled, small }: { label: string; onPress: () => void; kind?: 'primary' | 'outline' | 'danger' | 'ghost'; disabled?: boolean; small?: boolean }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.primary : kind === 'danger' ? c.coral : 'transparent';
  const fg = kind === 'primary' ? c.onPrimary : kind === 'danger' ? '#fff' : c.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ backgroundColor: bg, borderColor: c.border, borderWidth: kind === 'outline' ? 1 : 0, borderRadius: 12, paddingVertical: small ? 6 : 11, paddingHorizontal: small ? 10 : 16, opacity: disabled ? 0.4 : pressed ? 0.7 : 1, alignItems: 'center' })}>
    <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 13 : 15 }}>{label}</Text></Pressable>;
}
export function Input(props: TextInputProps & { label?: string }) {
  const c = useTheme();
  return <View style={{ gap: 4 }}>{props.label ? <Text style={{ color: c.muted, fontSize: 12 }}>{props.label}</Text> : null}
    <TextInput placeholderTextColor={c.muted} accessibilityLabel={props.label ?? props.placeholder} {...props}
      style={[{ backgroundColor: c.surface, color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }, props.style]} /></View>;
}
export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { id: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: 12, padding: 3 }}>{options.map((o) =>
    <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: value === o.id }} onPress={() => onChange(o.id)} style={{ flex: 1, paddingVertical: 7, borderRadius: 9, backgroundColor: value === o.id ? c.surface : 'transparent', alignItems: 'center' }}>
      <Text style={{ color: value === o.id ? c.text : c.muted, fontWeight: '600', fontSize: 13 }}>{o.label}</Text></Pressable>)}</View>;
}
export function Chip({ label, color }: { label: string; color?: string }) {
  const c = useTheme();
  return <View style={{ backgroundColor: color ? `${color}33` : c.surface2, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: c.text, fontSize: 11 }}>{label}</Text></View>;
}
export function Progress({ value, color }: { value: number; color?: string }) {
  const c = useTheme();
  return <View style={{ height: 8, backgroundColor: c.surface2, borderRadius: 4, overflow: 'hidden' }}><View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: 8, backgroundColor: color ?? c.green }} /></View>;
}
export function Empty({ text }: { text: string }) { return <T muted style={{ textAlign: 'center', paddingVertical: 16 }}>{text}</T>; }
export const Loading = () => <ActivityIndicator style={{ marginTop: 40 }} />;

/** Online / Offline / Syncing / Sync failed / Pending / Conflict — always visible in headers. */
export function SyncBadge() {
  const { status, syncNow } = useApp(); const c = useTheme();
  const st = !status.online ? ['Offline', c.muted] : status.state === 'syncing' ? ['Syncing…', c.blue] : status.conflicts ? [`${status.conflicts} conflict`, c.coral]
    : status.state === 'error' ? ['Sync failed', c.coral] : status.pending ? [`${status.pending} pending`, c.amber] : status.state === 'synced' ? ['Synced', c.green] : ['Online', c.green];
  return <Pressable accessibilityRole="button" accessibilityLabel={`Sync status: ${st[0]}. Tap to sync now`} onPress={() => void syncNow()}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 4 }}>
    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st[1] }} /><Text style={{ color: c.text, fontSize: 12 }}>{st[0]}</Text></Pressable>;
}
export const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, h1: { fontSize: 26, fontWeight: '800' } });
