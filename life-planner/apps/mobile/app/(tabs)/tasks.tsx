import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { filterView, sortTasks, today, type Task, type TaskView } from '@lp/core';
import { useMutate, useRows } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { TaskRow } from '@/components/task-row';
import { Button, Card, Empty, Input, Screen, Segmented, SyncBadge } from '@/components/ui';

export default function Tasks() {
  const { user, org } = useMe(); const { create } = useMutate(); const router = useRouter();
  const all = useRows<Task>('tasks');
  const [ws, setWs] = useState<'personal' | 'work' | 'combined'>('personal');
  const [view, setView] = useState<TaskView>('my_day');
  const [title, setTitle] = useState('');
  const list = useMemo(() => sortTasks(filterView((all ?? []).filter((t) => !t.parent_task_id && (ws === 'combined' || t.workspace === ws)), view, today(), user.id), 'priority'), [all, ws, view, user.id]);
  const add = async () => {
    if (!title.trim()) return;
    const w = ws === 'work' ? 'work' : 'personal';
    await create('tasks', { title: title.trim().slice(0, 300), workspace: w, org_id: w === 'work' ? org?.id ?? null : null, priority: 'medium', status: 'todo',
      due_date: view === 'my_day' ? today() : null, assignee_id: w === 'work' ? user.id : null });
    setTitle('');
  };
  return (
    <Screen title="My Tasks" right={<SyncBadge />}>
      <Segmented value={ws} onChange={setWs} options={[{ id: 'personal', label: 'Personal' }, { id: 'work', label: 'Work' }, { id: 'combined', label: 'All' }]} />
      <Segmented value={view} onChange={setView} options={[{ id: 'my_day', label: 'My Day' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'overdue', label: 'Overdue' }, { id: 'all', label: 'All' }, { id: 'completed', label: 'Done' }]} />
      {!(ws === 'work' && !org) ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Input placeholder={`Add a ${ws === 'work' ? 'work' : 'personal'} task`} value={title} onChangeText={setTitle} onSubmitEditing={() => void add()} returnKeyType="done" /></View>
        <Button label="Add" onPress={() => void add()} disabled={!title.trim()} /></View> : null}
      <Card>{list.length ? list.map((t) => <TaskRow key={t.id} t={t} onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })} />) : <Empty text="No tasks here." />}</Card>
    </Screen>
  );
}
