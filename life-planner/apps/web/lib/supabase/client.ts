'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@lp/core';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../env';

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/** Browser client. Session is kept in cookies (not localStorage), per security requirements. */
export function supabase() {
  if (!client) client = createBrowserClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
