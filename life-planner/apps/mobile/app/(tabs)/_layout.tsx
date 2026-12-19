import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/lib/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const tab = (title: string, icon: Icon) => ({ title, tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={icon} color={color as string} size={size} /> });

export default function TabsLayout() {
  const c = useTheme();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.muted, tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border } }}>
      <Tabs.Screen name="index" options={tab('Today', 'home-outline')} />
      <Tabs.Screen name="tasks" options={tab('Tasks', 'checkbox-outline')} />
      <Tabs.Screen name="calendar" options={tab('Calendar', 'calendar-outline')} />
      <Tabs.Screen name="npd" options={tab('NPD', 'flask-outline')} />
      <Tabs.Screen name="more" options={tab('More', 'grid-outline')} />
    </Tabs>
  );
}
