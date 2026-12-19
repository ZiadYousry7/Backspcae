import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '@/lib/app-context';
import { AuthProvider, useSession } from '@/lib/auth';
import { envReady } from '@/lib/env';
import { useTheme } from '@/lib/theme';
import { Loading } from '@/components/ui';

function Gate() {
  const { session, refresh } = useSession();
  const segments = useSegments();
  const router = useRouter();
  const c = useTheme();
  const inAuth = segments[0] === '(auth)';
  useEffect(() => {
    if (session === undefined) return;
    if (!session && !inAuth) router.replace('/(auth)/login');
    if (session && inAuth) router.replace('/(tabs)');
  }, [session, inAuth, router]);
  if (!envReady) return <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><Text style={{ color: c.text }}>Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see apps/mobile/.env.example).</Text></View>;
  if (session === undefined) return <Loading />;
  const stack = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
  return session ? <AppProvider key={session.user.id} user={session.user} onSignedOut={refresh}>{stack}</AppProvider> : stack;
}

export default function RootLayout() {
  return <SafeAreaProvider><AuthProvider><StatusBar style="auto" /><Gate /></AuthProvider></SafeAreaProvider>;
}
