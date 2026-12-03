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
        <Link
          href='/settings'
          aria-label='Profile'
          title={profile?.fullName || 'Profile'}
          style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            border: '1px solid var(--line)',
            background: profile?.avatarUrl ? 'transparent' : 'var(--fg)',
            color: 'var(--bg)',
            display: 'inline-grid',
            placeItems: 'center',
            overflow: 'hidden',
            textDecoration: 'none',
            fontSize: 12,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName || 'Profile'}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            profile?.initials || 'U'
          )}
        </Link>
      </header>
      <main>{children}</main>
    </div>
  );
}
