import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { PRIORITIES, PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, canManageTask, taskSchema, type Task } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useTaskActions } from '@/components/task-row';
import { Button, Card, Chip, Empty, Input, Screen, T } from '@/components/ui';

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const tasks = useRows<Task>('tasks'); const { update, remove } = useMutate(); const { setStatus } = useTaskActions(); const { user, role, personName } = useMe();
  const t = tasks?.find((x) => x.id === id);
  const [draft, setDraft] = useState<{ title: string; due_date: string; notes: string } | null>(null);
  if (!tasks) return null;
  if (!t) return <Screen title="Task"><Empty text="Task not found — it may have been deleted or not synced yet." /></Screen>;
  const perm = canManageTask({ userId: user.id, role, task: t });
  const d = draft ?? { title: t.title, due_date: t.due_date ?? '', notes: t.notes ?? '' };
  const save = async () => {
    const patch = perm.manage ? { title: d.title.trim(), due_date: d.due_date || null, notes: d.notes || null } : { notes: d.notes || null };
    const check = taskSchema.partial().safeParse(patch);
    if (!check.success) return Alert.alert('Check the fields', check.error.issues.map((i) => i.message).join('\n'));
    if (perm.manage && d.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(d.due_date)) return Alert.alert('Due date', 'Use the format YYYY-MM-DD');
    await update('tasks', t.id, patch); setDraft(null);
  };
  return (
    <Screen title="Task">
      <Stack.Screen options={{ headerShown: false }} />
      <Card>
        <Input label="Title" value={d.title} editable={perm.manage} onChangeText={(title) => setDraft({ ...d, title })} />
        <Input label="Due date (YYYY-MM-DD)" value={d.due_date} editable={perm.manage} onChangeText={(due_date) => setDraft({ ...d, due_date })} autoCapitalize="none" />
        <Input label="Notes" value={d.notes} multiline onChangeText={(notes) => setDraft({ ...d, notes })} style={{ minHeight: 80 }} editable={perm.progress} />
        {draft ? <Button label="Save" onPress={() => void save()} /> : null}
      </Card>
      <Card title="Status"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{TASK_STATUSES.filter((s) => perm.manage || s !== 'cancelled').map((s) =>
        <Button key={s} small kind={t.status === s ? 'primary' : 'outline'} label={TASK_STATUS_LABEL[s]} disabled={!perm.progress} onPress={() => void setStatus(t, s)} />)}</View></Card>
      <Card title="Priority"><View style={{ flexDirection: 'row', gap: 6 }}>{PRIORITIES.map((p) =>
        <Button key={p} small kind={t.priority === p ? 'primary' : 'outline'} label={PRIORITY_LABEL[p]} disabled={!perm.manage} onPress={() => void update('tasks', t.id, { priority: p })} />)}</View></Card>
      <Card><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Chip label={t.workspace === 'work' ? 'Work' : 'Personal'} />{t.workspace === 'work' ? <Chip label={`Assignee: ${personName(t.assignee_id)}`} /> : null}
        {t.version === 0 ? <Chip label="Pending sync" /> : null}</View>
        {!perm.manage ? <T muted size={12}>You can update progress and notes. Deadlines and assignment are changed only by the task owner or a manager.</T> : null}</Card>
      {perm.manage ? <Button kind="danger" label="Delete task" onPress={() => Alert.alert('Delete task?', t.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await remove('tasks', t.id); router.back(); } }])} /> : null}
      <Button kind="ghost" label="Back" onPress={() => router.back()} />
    </Screen>
  );
}
