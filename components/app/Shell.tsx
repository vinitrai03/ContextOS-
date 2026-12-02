'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/meetings', label: 'Meetings' },
  { href: '/tasks', label: 'Tasks' },
  { href: '/broadcast', label: 'Broadcast' },
  { href: '/knowledge', label: 'Knowledge' },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const [aiNotesActive, setAiNotesActive] = useState(true);
  const path = usePathname();
  const router = useRouter();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  const toggleTheme = () => {
    const root = document.documentElement;
    const current =
      root.getAttribute('data-theme') ??
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    root.setAttribute('data-theme', current === 'dark' ? 'light' : 'dark');
  };

  return (
    <div className='ax'>
      <aside className='ai-banner' aria-label='AI Notes Status'>
        <div className='ai-banner-content'>
          <span className='ai-banner-badge'>
            <span className={`ai-banner-dot ${aiNotesActive ? '' : 'off'}`} />
            {aiNotesActive ? 'AI Notes: ON' : 'AI Notes: PAUSED'}
          </span>
          <span className='ai-banner-text'>
            <ShieldCheck size={14} aria-hidden='true' />
            {aiNotesActive
              ? 'End-to-End Encrypted • Private Processing & Zero Data Retention Active'
              : 'Real-time meeting notes & automatic transcription paused'}
          </span>
          <button
            type='button'
            className='ai-banner-toggle'
            onClick={() => setAiNotesActive((prev) => !prev)}
          >
            {aiNotesActive ? 'Turn off' : 'Turn on'}
          </button>
        </div>
      </aside>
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
        <Link className='tg' href='/settings'>
          Profile
        </Link>
        <button className='tg' type='button' onClick={toggleTheme}>
          Theme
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
