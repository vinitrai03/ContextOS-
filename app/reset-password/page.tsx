'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

/** Opened from the reset email (the link signs you in first), so only a new password is needed. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) return setError('Use at least 6 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    const supabase = supabaseBrowser();
    if (!supabase) return setError('Supabase is not connected.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setDone(true);
    setTimeout(() => router.replace('/'), 1500);
  };

  return (
    <main style={styles.page}>
      <form onSubmit={submit} style={styles.card}>
        <div style={styles.brand}>ContextOS.</div>
        <h1 style={styles.h1}>Choose a new password</h1>
        {done ? (
          <p role='status'>Password changed. Taking you to the app…</p>
        ) : (
          <>
            <label style={styles.label}>
              New password
              <input type='password' autoComplete='new-password' value={password} onChange={(e) => setPassword(e.target.value)} style={styles.input} />
            </label>
            <label style={styles.label}>
              Type it again
              <input type='password' autoComplete='new-password' value={confirm} onChange={(e) => setConfirm(e.target.value)} style={styles.input} />
            </label>
            {error && <p role='alert' style={styles.err}>{error}</p>}
            <button type='submit' disabled={busy} style={styles.btn}>{busy ? 'Saving…' : 'Save new password'}</button>
          </>
        )}
      </form>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16, background: 'Canvas', color: 'CanvasText', fontFamily: 'var(--font-inter-tight), system-ui, sans-serif' },
  card: { width: '100%', maxWidth: 380, display: 'grid', gap: 14 },
  brand: { fontWeight: 800, letterSpacing: '-.03em' },
  h1: { margin: '8px 0 6px', fontSize: 30, letterSpacing: '-.04em', lineHeight: 1.05 },
  label: { display: 'grid', gap: 6, fontSize: 12, textTransform: 'uppercase', letterSpacing: '.12em', opacity: 0.85 },
  input: { font: 'inherit', fontSize: 16, textTransform: 'none', letterSpacing: 0, padding: '10px 12px', borderRadius: 10, border: '1px solid #8886', background: 'transparent', color: 'inherit' },
  err: { margin: 0, color: '#e5484d', fontSize: 14 },
  btn: { marginTop: 6, height: 48, borderRadius: 99, border: 0, background: 'CanvasText', color: 'Canvas', fontWeight: 600, cursor: 'pointer', font: 'inherit' },
};
