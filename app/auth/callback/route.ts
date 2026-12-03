import { NextRequest, NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';

/** Google (and email-link) sign-in lands here with a ?code= or ?token_hash= to swap for a session. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const code = sp.get('code');
  const tokenHash = sp.get('token_hash');
  const type = sp.get('type') as EmailOtpType | null;
  const next = safeNext(sp.get('next'));
  const errDesc = sp.get('error_description') || sp.get('error');

  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
    const url = new URL('/login?error=signin', req.nextUrl.origin);
    const msg = /code verifier/i.test(error.message)
      ? 'Open this link in the same browser where you requested it, or request a new reset link.'
      : error.message;
    url.searchParams.set('message', msg);
    return NextResponse.redirect(url);
  }

  if (tokenHash && type) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
    const url = new URL('/login?error=signin', req.nextUrl.origin);
    url.searchParams.set('message', error.message);
    return NextResponse.redirect(url);
  }

  const url = new URL('/login?error=signin', req.nextUrl.origin);
  if (errDesc) url.searchParams.set('message', errDesc);
  return NextResponse.redirect(url);
}

/** Only allow redirects inside this site. */
function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}
