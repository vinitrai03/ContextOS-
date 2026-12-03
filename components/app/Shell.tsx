'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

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
