import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@lp/core';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env';
import { secureStorage } from './secure-storage';

let client: SupabaseClient<Database> | null = null;
export function supabase() {
  if (!client) {
    client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
    // refresh tokens only while the app is in the foreground
    AppState.addEventListener('change', (s) => { if (s === 'active') client!.auth.startAutoRefresh(); else client!.auth.stopAutoRefresh(); });
  }
  return client;
}
