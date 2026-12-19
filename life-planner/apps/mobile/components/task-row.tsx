import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PRIORITY_LABEL, canManageTask, isOverdue, nextOccurrence, priorityColor, today, type Task } from '@lp/core';
import { useMutate } from '@/lib/app-context';
import { useMe } from '@/lib/me';
import { useTheme } from '@/lib/theme';
import { Chip, T } from './ui';

export function useTaskActions() {
  const m = useMutate(); const { user, role } = useMe();
  return {
    ...m,
    setStatus: async (t: Task, status: string) => {
      const perm = canManageTask({ userId: user.id, role, task: t });
      if (!perm.progress) return Alert.alert('View only', 'You can only view this task.');
      const s = status === 'completed' && !perm.manage ? 'under_review' : status;
      if (s !== status) Alert.alert('Sent for review', 'The task owner confirms completion.');
      await m.update('tasks', t.id, { status: s });
      if (s === 'completed') { const n = nextOccurrence(t); if (n) await m.create('tasks', n.values); }
    },
    toggleTop: (t: Task) => m.update('tasks', t.id, { top_priority_on: t.top_priority_on === today() ? null : today() }),
  };
}

export function TaskRow({ t, onPress }: { t: Task; onPress?: () => void }) {
  const c = useTheme(); const { setStatus, toggleTop } = useTaskActions(); const { personName } = useMe();
  const done = t.status === 'completed'; const overdue = isOverdue(t, today());
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Task ${t.title}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 8, opacity: done ? 0.55 : 1 }}>
      <Pressable hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={done ? 'Mark as to do' : 'Mark as completed'} onPress={() => void setStatus(t, done ? 'todo' : 'completed')}
        style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: done ? c.green : c.border, backgroundColor: done ? c.green : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {done ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}</Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <T style={done ? { textDecorationLine: 'line-through' } : undefined}>{t.title}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={PRIORITY_LABEL[t.priority as keyof typeof PRIORITY_LABEL] ?? t.priority} color={priorityColor[t.priority as keyof typeof priorityColor]} />
          {t.due_date ? <Chip label={`${overdue ? 'Overdue · ' : ''}${t.due_date}`} color={overdue ? c.coral : undefined} /> : null}
          {t.workspace === 'work' ? <Chip label={`Work · ${personName(t.assignee_id)}`} color={c.lavender} /> : null}
          {t.status !== 'todo' && t.status !== 'completed' ? <Chip label={t.status.replace('_', ' ')} /> : null}
          {t.version === 0 ? <Chip label="Pending sync" color={c.amber} /> : null}
        </View>
      </View>
      <Pressable hitSlop={10} accessibilityLabel="Top priority today" onPress={() => void toggleTop(t)}><Ionicons name={t.top_priority_on === today() ? 'star' : 'star-outline'} size={18} color={t.top_priority_on === today() ? c.amber : c.muted} /></Pressable>
    </Pressable>
  );
}
