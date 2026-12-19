import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MOOD_COLOR, MOOD_LABEL, MOODS, dayProgress, filterView, habitLogId, habitsForDay, moodLogId, topThree, today, upcomingDates, type Habit, type HabitLog, type Row, type Task } from '@lp/core';
import { useApp, useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useTheme } from '@/lib/theme';
import { TaskRow } from '@/components/task-row';
import { Card, Empty, Progress, Screen, SyncBadge, T } from '@/components/ui';

export default function Today() {
  const { user, store } = useApp(); const { profile } = useMe(); const c = useTheme(); const router = useRouter();
  const { create, update, remove } = useMutate();
  const tasks = useRows<Task>('tasks'); const habits = useRows<Habit>('habits'); const logs = useRows<HabitLog>('habit_logs');
  const moods = useRows<Row<'mood_logs'>>('mood_logs'); const dates = useRows<Row<'important_dates'>>('important_dates');
  const t = today();
  const mine = useMemo(() => (tasks ?? []).filter((x) => !x.parent_task_id && (x.workspace === 'personal' ? x.owner_id === user.id : x.assignee_id === user.id)), [tasks, user.id]);
  const p = dayProgress(mine, t); const top = topThree(mine, t); const myDay = filterView(mine, 'my_day', t, user.id).filter((x) => !top.includes(x)).slice(0, 8);
  const hs = habitsForDay((habits ?? []).filter((h) => !h.is_archived), logs ?? [], t);
  const mood = (moods ?? []).find((m) => m.id === moodLogId(user.id, t));
  const soon = upcomingDates(dates ?? [], t, 14).slice(0, 3);
  const open = (x: Task) => router.push({ pathname: '/task/[id]', params: { id: x.id } });
  const logHabit = async (h: Habit, value: number) => {
    const id = habitLogId(h.id, t); const cur = await store.get('habit_logs', id);
    if (cur && !cur.deleted_at) await update('habit_logs', id, { value }); else await create('habit_logs', { id, habit_id: h.id, log_date: t, value });
  };
  const setMood = async (m: (typeof MOODS)[number]) => {
    const id = moodLogId(user.id, t); const cur = await store.get('mood_logs', id);
    if (cur && !cur.deleted_at) { if (cur.mood === m) await remove('mood_logs', id); else await update('mood_logs', id, { mood: m }); } else await create('mood_logs', { id, log_date: t, mood: m });
  };
  const h = new Date().getHours();
  return (
    <Screen title={h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'} right={<SyncBadge />}>
      <Card>
        <T bold size={16}>{profile?.full_name?.split(' ')[0] ?? ''} · {new Date().toDateString()}</T>
        <Progress value={p.percent} /><T muted size={12}>{p.completed} of {p.total} done today · {p.remaining} remaining</T>
      </Card>
      <Card title="Top 3 priorities">{top.length ? top.map((x) => <TaskRow key={x.id} t={x} onPress={() => open(x)} />) : <Empty text="Star up to 3 tasks as today's priorities." />}</Card>
      <Card title="My Day">{myDay.length ? myDay.map((x) => <TaskRow key={x.id} t={x} onPress={() => open(x)} />) : <Empty text="Nothing else planned for today." />}</Card>
      <Card title="Habits">{hs.length ? hs.map(({ habit, value, done }) => (
        <Pressable key={habit.id} accessibilityRole="checkbox" accessibilityState={{ checked: done }} onPress={() => void logHabit(habit, habit.habit_type === 'boolean' ? (done ? 0 : 1) : value + 1)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: done ? c.green : c.border, backgroundColor: done ? c.green : 'transparent' }} />
          <T style={{ flex: 1 }}>{habit.name}</T>{habit.habit_type !== 'boolean' ? <T muted size={12}>{value}/{Number(habit.target_value)} {habit.unit ?? ''} (+1)</T> : null}
        </Pressable>)) : <Empty text="No habits scheduled today." />}</Card>
      <Card title="How are you today?"><View style={{ flexDirection: 'row', gap: 6 }}>{MOODS.map((m) =>
        <Pressable key={m} accessibilityRole="button" accessibilityLabel={MOOD_LABEL[m]} accessibilityState={{ selected: mood?.mood === m }} onPress={() => void setMood(m)}
          style={{ flex: 1, backgroundColor: MOOD_COLOR[m], borderRadius: 10, paddingVertical: 10, borderWidth: 2, borderColor: mood?.mood === m ? c.text : 'transparent', alignItems: 'center' }}>
          <T size={10} color="#1b1b1b">{MOOD_LABEL[m]}</T></Pressable>)}</View></Card>
      {soon.length ? <Card title="Coming up">{soon.map(({ item, daysUntil, turning }) => <T key={item.id}>{daysUntil === 0 ? 'Today' : `In ${daysUntil}d`} · {item.name}{turning ? ` (${turning})` : ''}</T>)}</Card> : null}
    </Screen>
  );
}
