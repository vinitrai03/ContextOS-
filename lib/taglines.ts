export interface Tagline {
  primary: string;
  accent: string;
}

export const TAGLINES: Tagline[] = [
  { primary: 'Meetings, mails.', accent: 'Handled.' },
  { primary: 'Every promise.', accent: 'Remembered.' },
  { primary: 'Less busywork.', accent: 'More context.' },
  { primary: 'Notes, follow-ups.', accent: 'Sorted.' },
  { primary: 'Decisions made.', accent: 'Never lost.' },
  { primary: 'Inbox to action.', accent: 'Automated.' },
  { primary: 'Zero dropped balls.', accent: 'Ever.' },
  { primary: 'Your team memory.', accent: 'Always on.' },
];

const STORAGE_KEY = 'contextos:taglineIndex';
const DECK_KEY = 'contextos:taglineDeck';

function parseStoredIndex(raw: string | null): number | null {
  if (raw === null) return null;
  const idx = Number.parseInt(raw, 10);
  if (Number.isNaN(idx) || idx < 0 || idx >= TAGLINES.length) return null;
  return idx;
}

function buildShuffledDeck(excludeIndex: number | null): number[] {
  const indices = TAGLINES.map((_, i) => i).filter((i) => i !== excludeIndex);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

function readDeck(): number[] {
  try {
    const raw = window.localStorage.getItem(DECK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => typeof n === 'number' && n >= 0 && n < TAGLINES.length);
  } catch {
    return [];
  }
}

/** Returns the tagline locked for the current login session, initializing one if absent. */
export function getSessionTagline(): Tagline {
  if (typeof window === 'undefined') return TAGLINES[0];
  try {
    const existing = parseStoredIndex(window.localStorage.getItem(STORAGE_KEY));
    if (existing !== null) return TAGLINES[existing];
    return refreshSessionTagline();
  } catch {
    return TAGLINES[0];
  }
}

/** Picks the next unseen tagline from a shuffled deck and locks it for the new login session. */
export function refreshSessionTagline(): Tagline {
  if (typeof window === 'undefined') return TAGLINES[0];
  try {
    const current = parseStoredIndex(window.localStorage.getItem(STORAGE_KEY));
    let deck = readDeck().filter((i) => i !== current);
    if (deck.length === 0) {
      deck = buildShuffledDeck(current);
    }
    const [next, ...rest] = deck;
    window.localStorage.setItem(STORAGE_KEY, String(next));
    window.localStorage.setItem(DECK_KEY, JSON.stringify(rest));
    return TAGLINES[next];
  } catch {
    return TAGLINES[0];
  }
}
