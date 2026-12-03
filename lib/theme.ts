export type Theme = 'light' | 'dark';

const KEY = 'contextos:theme';

export function getResolvedTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function initTheme(): Theme {
  const theme = getResolvedTheme();
  document.documentElement.setAttribute('data-theme', theme);
  return theme;
}

export function toggleThemeSmooth(
  e?: React.MouseEvent<HTMLButtonElement>,
  onChange?: (next: Theme) => void,
): Theme {
  const current = getResolvedTheme();
  const next: Theme = current === 'dark' ? 'light' : 'dark';

  const apply = () => {
    document.documentElement.setAttribute('data-theme', next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {}
    onChange?.(next);
  };

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduceMotion || !e) {
    apply();
    return next;
  }

  const rect = e.currentTarget.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  const transition = doc.startViewTransition(() => {
    apply();
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 420,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {});

  return next;
}
