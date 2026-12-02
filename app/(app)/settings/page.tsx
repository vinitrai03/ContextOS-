'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';

const ROLE_EXAMPLES = ['CSE third year', 'Faculty', 'Placement cell', 'Admin office'];

export default function SettingsPage() {
  const { data, setData, error: loadError } = useAsync(api.profile);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data) {
      setFullName(data.fullName);
      setRole(data.role);
    }
  }, [data]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    if (!fullName.trim()) {
      setError('Name cannot be empty.');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateProfile({ fullName, role });
      setData(updated);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='page'>
      <div className='lb' style={{ marginBottom: 16 }}>Account</div>
      <h1>
        Your
        <br />
        <em>profile.</em>
      </h1>
      <p className='lede'>
        Your name and group let the AI address you properly in notes and include you when someone invites a group like
        &ldquo;all CSE third year&rdquo;.
      </p>

      {loadError && <p className='err'>{loadError}</p>}

      <form className='card' onSubmit={submit} style={{ maxWidth: 520 }}>
        <h2>Details</h2>
        {data && (
          <p className='lb' style={{ marginBottom: 18 }}>
            Signed in as <b style={{ color: 'var(--fg)' }}>{data.email}</b>
          </p>
        )}
        <label className='lb' htmlFor='pf-name'>Full name</label>
        <input
          id='pf-name'
          className='in'
          value={fullName}
          onChange={(e) => { setFullName(e.target.value); setSaved(false); }}
          placeholder='Your name'
          style={{ margin: '6px 0 18px' }}
        />

        <label className='lb' htmlFor='pf-role'>Role or group</label>
        <input
          id='pf-role'
          className='in'
          value={role}
          onChange={(e) => { setRole(e.target.value); setSaved(false); }}
          placeholder='e.g. CSE third year, Faculty, Placement cell'
          style={{ margin: '6px 0 10px' }}
        />
        <div className='chips' style={{ marginBottom: 18 }}>
          {ROLE_EXAMPLES.map((r) => (
            <button key={r} type='button' onClick={() => { setRole(r); setSaved(false); }}>
              {r}
            </button>
          ))}
        </div>

        {error && <p className='err'>{error}</p>}
        {saved && <p style={{ margin: '0 0 12px' }}><span className='tag ok'>Saved</span></p>}

        <button className='btn' type='submit' disabled={busy || !data}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </div>
  );
}
