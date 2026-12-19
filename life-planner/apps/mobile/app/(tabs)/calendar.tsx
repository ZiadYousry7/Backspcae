import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, format } from 'date-fns';
import { calendarItems, parseDateKey, toDateKey, today, type Row, type Task } from '@lp/core';
import { useRows } from '@/lib/app-context';
import { Card, Empty, Screen, Segmented, SyncBadge, T } from '@/components/ui';

export default function Calendar() {
  const router = useRouter();
  const [days, setDays] = useState<'7' | '14' | '30'>('14');
  const events = useRows<Row<'events'>>('events'); const tasks = useRows<Task>('tasks'); const meetings = useRows<Row<'meetings'>>('meetings');
  const dates = useRows<Row<'important_dates'>>('important_dates'); const trips = useRows<Row<'trips'>>('trips');
  const from = today(); const to = toDateKey(addDays(new Date(), Number(days)));
  const items = useMemo(() => (events && tasks && meetings && dates && trips ? calendarItems({ events, tasks, meetings, dates, trips }, from, to) : []), [events, tasks, meetings, dates, trips, from, to]);
  const byDay = items.reduce<Record<string, typeof items>>((a, i) => ({ ...a, [i.date]: [...(a[i.date] ?? []), i] }), {});
  return (
    <Screen title="Calendar" right={<SyncBadge />}>
      <Segmented value={days} onChange={setDays} options={[{ id: '7', label: '7 days' }, { id: '14', label: '14 days' }, { id: '30', label: '30 days' }]} />
      {!items.length ? <Empty text="Nothing scheduled." /> : Object.entries(byDay).map(([d, list]) => (
        <Card key={d} title={`${format(parseDateKey(d), 'EEEE d MMM')}${d === from ? ' · Today' : ''}`}>
          {list.map((i) => <Pressable key={i.key} disabled={i.kind !== 'task'} onPress={() => router.push({ pathname: '/task/[id]', params: { id: i.id } })} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 3 }}>
            <T muted size={12} style={{ width: 52 }}>{i.time ?? 'All day'}</T><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i.color }} />
            <T style={[{ flex: 1 }, i.done ? { textDecorationLine: 'line-through' } : {}]} lines={1}>{i.title}</T></Pressable>)}
        </Card>))}
    </Screen>
  );
}
