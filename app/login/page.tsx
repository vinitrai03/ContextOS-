'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SignInPage, { type SignInData } from '@/components/ui/modern-animated-sign-in';
import { refreshSessionTagline } from '@/lib/taglines';
import { supabaseBrowser } from '@/lib/supabase/client';

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const signup = params.get('mode') === 'signup';
  const next = safeNext(params.get('next'));
  const [notice, setNotice] = useState<{ text: string; type: 'info' | 'error' } | undefined>(
    params.get('error') === 'signin'
      ? { text: params.get('message') || 'Sign-in failed. Please try again.', type: 'error' }
      : undefined,
  );
  const supabase = supabaseBrowser();

  const done = () => {
    refreshSessionTagline();
    router.replace(next);
    router.refresh();
  };

  const submit = async ({ email, password }: SignInData) => {
    setNotice(undefined);
    if (!supabase) return done(); // mock mode: no real accounts yet

    if (signup) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) throw new Error(error.message);
      if (data.user && data.user.identities?.length === 0) {
        setNotice({
          text: 'An account with this email already exists. Sign in below, or click "Forgot password?" to set a password.',
          type: 'error',
        });
        return;
      }
      if (!data.session) {
        setNotice({ text: 'Check your email and click the link to confirm your account.', type: 'info' });
        return;
      }
      return done();
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message === 'Invalid login credentials') {
        throw new Error('Wrong email or password. (If you used Google before, click Continue with Google or Forgot password?.)');
      }
      if (/not confirmed/i.test(error.message)) {
        throw new Error('Please confirm your email first (check your inbox or spam folder).');
      }
      throw new Error(error.message);
    }
    done();
  };

  const google = async () => {
    if (!supabase) return done();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setNotice({ text: error.message, type: 'error' });
  };

  const forgot = async (email: string) => {
    if (!supabase) {
      setNotice({ text: 'Password reset works once Supabase is connected.', type: 'error' });
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setNotice({ text: 'Type your email above, then click "Forgot password?" again.', type: 'error' });
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
    });
    if (error) {
      console.error('[resetPasswordForEmail]', error.message);
      setNotice({
        text: /rate|seconds|limit/i.test(error.message)
          ? 'Too many reset requests. Please wait a minute (or check Supabase email rate limits) and try again.'
          : `Could not send reset email: ${error.message}`,
        type: 'error',
      });
      return;
    }
    setNotice({
      text: `If ${email} has an account, a reset link is on its way. Check your inbox (and spam folder).`,
      type: 'info',
    });
  };

  return (
    <SignInPage
      mode={signup ? 'signup' : 'signin'}
      notice={notice?.text}
      noticeType={notice?.type}
      requestAccessHref='/login?mode=signup'
      onSubmit={submit}
      onGoogle={google}
      onForgotPassword={forgot}
    />
  );
}

function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}
