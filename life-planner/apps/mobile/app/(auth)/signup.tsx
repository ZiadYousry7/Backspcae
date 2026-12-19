import { useState } from 'react';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { passwordProblems } from '@/lib/auth';
import { Button, Card, Input, Screen, Segmented, T } from '@/components/ui';

export default function Signup() {
  const [f, setF] = useState({ name: '', email: '', pw: '', org: '', mode: 'create' as 'create' | 'join' });
  const [err, setErr] = useState(''); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  if (done) return <Screen title="Check your email"><T>We sent a confirmation link to {f.email}. Confirm it, then sign in.</T><Link href="/(auth)/login"><T bold>Back to sign in</T></Link></Screen>;
  return (
    <Screen title="Create account">
      <Card>
        <Input label="Full name" value={f.name} onChangeText={(name) => setF({ ...f, name })} autoComplete="name" />
        <Input label="Email" value={f.email} onChangeText={(email) => setF({ ...f, email })} autoCapitalize="none" keyboardType="email-address" />
        <Input label="Password" value={f.pw} onChangeText={(pw) => setF({ ...f, pw })} secureTextEntry textContentType="newPassword" />
        <Segmented value={f.mode} onChange={(mode) => setF({ ...f, mode })} options={[{ id: 'create', label: 'Create my organization' }, { id: 'join', label: 'I was invited' }]} />
        {f.mode === 'create' && <Input label="Organization name (optional)" value={f.org} onChangeText={(org) => setF({ ...f, org })} />}
        {err ? <T color="#E76F6F">{err}</T> : null}
        <Button label={busy ? 'Creating…' : 'Create account'} disabled={busy} onPress={async () => {
          const probs = passwordProblems(f.pw);
          if (!f.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return setErr('Enter your name and a valid email');
          if (probs.length) return setErr(`Password needs ${probs.join(', ')}`);
          setBusy(true); setErr('');
          const { error } = await supabase().auth.signUp({ email: f.email.trim(), password: f.pw,
            options: { data: { full_name: f.name.trim(), ...(f.mode === 'join' ? { skip_org: true } : f.org.trim() ? { org_name: f.org.trim() } : {}) } } });
          setBusy(false);
          if (error) setErr(error.message); else setDone(true);
        }} />
      </Card>
      <Link href="/(auth)/login"><T>Already have an account? Sign in</T></Link>
    </Screen>
  );
}
