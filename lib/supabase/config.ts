/** Supabase settings, read from .env.local. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** A real key is a JWT (eyJ...) or a new-style sb_publishable_/sb_secret_ key. Placeholders don't count. */
export const looksLikeKey = (k: string | undefined) => !!k && /^(eyJ|sb_(publishable|secret)_)/.test(k);

/**
 * True once real Supabase keys are in .env.local.
 * Until then the app keeps running on the mock backend so the screens still work.
 */
export const isSupabaseConfigured = /^https:\/\/.+/.test(SUPABASE_URL) && looksLikeKey(SUPABASE_ANON_KEY);
