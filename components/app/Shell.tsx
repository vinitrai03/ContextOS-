'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Moon, Sun } from 'lucide-react';
import { api } from '@/lib/api';
import type { Profile } from '@/lib/types';
import { supabaseBrowser } from '@/lib/supabase/client';
import { initTheme, toggleThemeSmooth, type Theme } from '@/lib/theme';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/meetings', label: 'Meetings' },
  { href: '/tasks', label: 'Tasks' },
  { href: '/broadcast', label: 'Broadcast' },
  { href: '/knowledge', label: 'Knowledge' },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>('light');
  const [profile, setProfile] = useState<Profile | null>(null);
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  useEffect(() => {
    setTheme(initTheme());
    api.profile().then(setProfile).catch(() => {});
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<Profile>).detail;
      if (detail) setProfile(detail);
    };
    window.addEventListener('contextos:profile-updated', onUpdate);
    return () => window.removeEventListener('contextos:profile-updated', onUpdate);
  }, []);

  return (
    <div className='ax'>
      <header>
        <Link className='logo' href='/'>
          ContextOS.
        </Link>
        <nav aria-label='Main'>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <Link className='btn s' href='/meetings/new' style={{ fontSize: 12 }}>
          + New meeting
        </Link>
        <Link className='tg' href='/settings' style={{ display: 'inline-flex', alignItems: 'center', gap: 7, textDecoration: 'none' }}>
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt=''
              style={{ width: 18, height: 18, borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : profile?.initials ? (
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: '50%',
                background: 'var(--fg)',
                color: 'var(--bg)',
                display: 'inline-grid',
                placeItems: 'center',
                fontSize: 9,
                fontWeight: 700,
              }}
            >
              {profile.initials}
            </span>
          ) : null}
          Profile
        </Link>
        <button
          className='tg icon'
          type='button'
          onClick={(e) => toggleThemeSmooth(e, setTheme)}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? <Sun size={15} aria-hidden='true' /> : <Moon size={15} aria-hidden='true' />}
        </button>
        <button
          className='tg'
          type='button'
          onClick={async () => {
            await supabaseBrowser()?.auth.signOut();
            router.replace('/login');
            router.refresh();
          }}
        >
          Sign out
        </button>
      </header>
      <main>{children}</main>
    </div>
  );
}
