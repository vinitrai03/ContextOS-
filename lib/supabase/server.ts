import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, looksLikeKey } from './config';

/** Supabase client acting as the signed-in user (row level security applies). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // called from a context that can't set cookies; middleware refreshes the session instead
        }
      },
    },
  });
}

/**
 * Admin client (bypasses row level security). Server only, never sent to the browser.
 * Use it only after checking the user is allowed to do the action.
 */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!looksLikeKey(key)) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing from .env.local');
  return createClient(SUPABASE_URL, key!, { auth: { persistSession: false, autoRefreshToken: false } });
}
