import { useState } from 'react';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Button, Card, Input, Screen, T } from '@/components/ui';

export default function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <Screen title="Life Planner">
      <T muted>Sign in to your planner. Your data stays available offline on this device.</T>
      <Card>
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Input label="Password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="password" textContentType="password" />
        {err ? <T color="#E76F6F">{err}</T> : null}
        <Button label={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !email || !pw} onPress={async () => {
          setBusy(true); setErr('');
          const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: pw });
          setBusy(false);
          if (error) setErr(/confirm/i.test(error.message) ? 'Please confirm your email first (check your inbox).' : error.message);
        }} />
      </Card>
      <Link href="/(auth)/signup"><T>New here? Create an account</T></Link>
    </Screen>
  );
}
