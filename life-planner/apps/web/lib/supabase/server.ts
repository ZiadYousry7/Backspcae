import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@lp/core';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../env';

export async function serverSupabase() {
  const store = await cookies();
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { for (const { name, value, options } of list) store.set(name, value, options); },
    },
  });
}
