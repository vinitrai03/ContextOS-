'use client';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';

const ROLE_EXAMPLES = ['CSE third year', 'Faculty', 'Placement cell', 'Admin office'];

/** Resizes an uploaded image into a crisp 160x160 center-cropped JPEG data URL. */
function cropAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this image. Try a JPG, PNG, or WebP photo.'));
    };
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const size = 160;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable.'));
      const min = Math.min(img.width, img.height);
      const sx = (img.width - min) / 2;
      const sy = (img.height - min) / 2;
      ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.src = objectUrl;
  });
}

export default function SettingsPage() {
  const router = useRouter();
  const { data, setData, error: loadError } = useAsync(api.profile);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNote, setPhotoNote] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSaved, setPwSaved] = useState(false);
  const [globalOutBusy, setGlobalOutBusy] = useState(false);

  useEffect(() => {
    if (data) {
      setFullName(data.fullName);
      setRole(data.role);
      setAvatarUrl(data.avatarUrl ?? null);
    }
  }, [data]);

  const handlePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError('');
    setSaved(false);
    setPhotoNote('Uploading…');
    setPhotoBusy(true);
    try {
      const url = await cropAvatar(file);
      const effectiveName = (fullName || data?.fullName || '').trim() || data?.email?.split('@')[0] || 'User';
      const effectiveRole = role || data?.role || 'member';
      setAvatarUrl(url);
      const updated = await api.updateProfile({ fullName: effectiveName, role: effectiveRole, avatarUrl: url });
      setData(updated);
      setPhotoNote('Photo updated');
      window.dispatchEvent(new CustomEvent('contextos:profile-updated', { detail: updated }));
    } catch (err) {
      const msg = (err as Error).message || 'Could not upload photo.';
      setError(msg);
      setPhotoNote('');
      setAvatarUrl(data?.avatarUrl ?? null);
    } finally {
      setPhotoBusy(false);
      input.value = '';
    }
  };

  const removePhoto = async () => {
    setError('');
    setSaved(false);
    setPhotoNote('Removing…');
    setPhotoBusy(true);
    try {
      const effectiveName = (fullName || data?.fullName || '').trim() || data?.email?.split('@')[0] || 'User';
      const effectiveRole = role || data?.role || 'member';
      const updated = await api.updateProfile({ fullName: effectiveName, role: effectiveRole, avatarUrl: null });
      setAvatarUrl(null);
      setData(updated);
      setPhotoNote('Photo removed');
      window.dispatchEvent(new CustomEvent('contextos:profile-updated', { detail: updated }));
    } catch (err) {
      setError((err as Error).message);
      setPhotoNote('');
    } finally {
      setPhotoBusy(false);
    }
  };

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
      const updated = await api.updateProfile({ fullName, role, avatarUrl });
      setData(updated);
      setSaved(true);
      window.dispatchEvent(new CustomEvent('contextos:profile-updated', { detail: updated }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const needsCurrentPassword = data ? (data.hasPassword ?? data.provider !== 'google') : true;

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSaved(false);
    if (needsCurrentPassword && !currentPassword) {
      setPwError('Enter your current password first.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    if (needsCurrentPassword && currentPassword === newPassword) {
      setPwError('Choose a new password different from your current one.');
      return;
    }
    const supabase = supabaseBrowser();
    if (!supabase || !data?.email) {
      setPwError('Password updates work once Supabase is connected.');
      return;
    }

    setPwBusy(true);
    try {
      if (needsCurrentPassword) {
        const { error: verifyErr } = await supabase.auth.signInWithPassword({
          email: data.email,
          password: currentPassword,
        });
        if (verifyErr) {
          setPwError('Current password is incorrect.');
          return;
        }
      }

      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
      if (err) {
        setPwError(err.message);
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSaved(true);
      setData((d) => (d ? { ...d, hasPassword: true } : d));
    } finally {
      setPwBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    setGlobalOutBusy(true);
    try {
      await supabaseBrowser()?.auth.signOut({ scope: 'global' });
      router.replace('/login');
      router.refresh();
    } finally {
      setGlobalOutBusy(false);
    }
  };

  const initials = (() => {
    const parts = (fullName || data?.fullName || '').trim().split(/[\s._-]+/).filter(Boolean);
    if (!parts.length) return data?.initials || 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();

  return (
    <div className='page'>
      <div className='pf-hero'>
        <div>
          <div className='lb' style={{ marginBottom: 16 }}>Account</div>
          <h1>
            Your
            <br />
            <em>profile.</em>
          </h1>
          <p className='lede' style={{ marginBottom: 0 }}>
            Manage your photo, name, role, and account security. Your role helps the AI include you when someone invites a
            group like &ldquo;all CSE third year&rdquo;.
          </p>
        </div>

        <div className='pf-av-col'>
          <div className='pf-av-wrap'>
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName || 'Profile photo'} />
            ) : (
              <span className='pf-av-init'>{initials}</span>
            )}
            <div className='pf-av-ov'>
              <label className='pf-av-btn'>
                {photoBusy ? 'Saving…' : avatarUrl ? 'Change photo' : 'Upload photo'}
                <input type='file' accept='image/*' onChange={handlePhoto} disabled={photoBusy} style={{ display: 'none' }} />
              </label>
              {avatarUrl && (
                <button className='pf-av-btn ghost' type='button' onClick={removePhoto} disabled={photoBusy}>
                  Remove
                </button>
              )}
            </div>
          </div>
          {photoNote && <span className='tag ok'>{photoNote}</span>}
        </div>
      </div>

      {(loadError || error) && <p className='err' style={{ marginTop: 16 }}>{loadError || error}</p>}

      {data?.stats && (
        <div className='stats'>
          <div className='stat'>
            <b>{data.stats.meetingsHosted}</b>
            <span className='lb'>Meetings hosted</span>
          </div>
          <div className='stat'>
            <b>{data.stats.meetingsAttended}</b>
            <span className='lb'>Meetings attended</span>
          </div>
          <div className='stat'>
            <b>{data.stats.tasksDone}</b>
            <span className='lb'>Tasks completed ({data.stats.tasksOpen} open)</span>
          </div>
        </div>
      )}

      <div className='g2'>
        <form className='card' onSubmit={submit}>
          <h2>Details</h2>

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

          {saved && <p style={{ margin: '0 0 12px' }}><span className='tag ok'>Saved</span></p>}

          <button className='btn' type='submit' disabled={busy || !data}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>

        <div className='card'>
          <h2>Security &amp; account</h2>
          {data && (
            <div className='row' style={{ paddingTop: 0 }}>
              <div>
                {data.email}
                <small>Signed-in account</small>
              </div>
              <span className='tag ok'>
                {data.provider === 'google' ? 'Google' : 'Email'}
              </span>
            </div>
          )}

          <form onSubmit={changePassword} style={{ marginTop: 18 }}>
            <div className='lb' style={{ marginBottom: 10 }}>
              {needsCurrentPassword ? 'Change password' : 'Set a password'}
            </div>
            {needsCurrentPassword && (
              <>
                <label className='lb' htmlFor='pf-pw0'>Current password</label>
                <input
                  id='pf-pw0'
                  className='in'
                  type='password'
                  autoComplete='current-password'
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setPwSaved(false); }}
                  placeholder='Enter current password'
                  style={{ margin: '6px 0 14px' }}
                />
              </>
            )}
            <label className='lb' htmlFor='pf-pw1'>New password</label>
            <input
              id='pf-pw1'
              className='in'
              type='password'
              autoComplete='new-password'
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setPwSaved(false); }}
              placeholder='At least 6 characters'
              style={{ margin: '6px 0 14px' }}
            />
            <label className='lb' htmlFor='pf-pw2'>Confirm new password</label>
            <input
              id='pf-pw2'
              className='in'
              type='password'
              autoComplete='new-password'
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setPwSaved(false); }}
              placeholder='Type it again'
              style={{ margin: '6px 0 14px' }}
            />
            {pwError && <p className='err'>{pwError}</p>}
            {pwSaved && <p style={{ margin: '0 0 12px' }}><span className='tag ok'>Password updated</span></p>}
            <button className='btn o s' type='submit' disabled={pwBusy}>
              {pwBusy ? 'Updating…' : 'Update password'}
            </button>
          </form>

          <div style={{ marginTop: 26, paddingTop: 18, borderTop: '1px solid var(--line)' }}>
            <div className='lb' style={{ marginBottom: 8 }}>Sessions</div>
            <p style={{ margin: '0 0 12px', color: 'var(--mut)', fontSize: 14 }}>
              Sign out of ContextOS on every browser and phone you&apos;re currently logged into.
            </p>
            <button className='tg' type='button' onClick={signOutEverywhere} disabled={globalOutBusy}>
              {globalOutBusy ? 'Signing out…' : 'Sign out of all devices'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
