# ContextOS: complete frontend (login + app)

Everything in one project: your login page plus eight app screens, in the black-and-white style, with a
**mock backend** so it all works before your real backend exists.

Checked: it type-checks and builds on Next 15 (all 10 routes), and the API routes answer correctly.
Not checked: the Excel (.xlsx) upload (CSV was tested), the font loading (needs internet at build time),
and how it looks in your browser.

## 1. Install into your project

1. Copy these into your project root, keeping the paths:
   `lib/`, `components/`, `app/login/`, `app/(app)/`, `app/api/`
2. Replace your `app/layout.tsx` with the one in this zip, or copy its font lines into yours
   (the `Inter_Tight` font and the `--font-inter-tight` variable on `<html>`).
3. **Delete your old `app/page.tsx`.** Home is now `app/(app)/page.tsx`.
4. Install: `npm install lucide-react read-excel-file@5`
5. Add this to your `next.config.mjs` (see `next.config.example.mjs`):
   `serverExternalPackages: ['read-excel-file', 'unzipper']`
   (On Next 14 use `experimental: { serverComponentsExternalPackages: [...] }`.)
6. `npm run dev`, then open `/login`.

## 2. How it flows

`/login` -> sign in (any valid email + 6+ character password in the mock) -> `/` Home.
"Sign out" in the top bar returns to `/login`. The redirect is in `app/login/page.tsx`.

| URL | Screen |
|---|---|
| `/login` | Login |
| `/` | Home |
| `/meetings` | Meetings list + join with code |
| `/meetings/new` | Create meeting (AI sends invitations) |
| `/meetings/[id]/live` | Live room: video grid, AI transcript, key points, action items, chat |
| `/meetings/[id]/recap` | Conclusion, key points, tasks, follow-up email |
| `/tasks` | Tasks and commitments |
| `/broadcast` | Excel list, AI-written emails, send |
| `/knowledge` | Ask why: decision, reasoning, history |

## 3. Connecting your backend

The screens only call `lib/api.ts`, which talks to `/api/...`, answered by `app/api/[...path]/route.ts`
(mock data). Do ONE of these:

- replace the mock branches in that route with real logic, or
- change `BASE` in `lib/api.ts` to your server URL.

Request and response shapes are in `lib/types.ts`. Keep them and the screens keep working.

| Endpoint | What the real version must do |
|---|---|
| `GET /api/dashboard` | Counts, upcoming meetings, recent broadcasts |
| `GET /api/meetings`, `POST /api/meetings` | POST: create the meeting and a secure link, **work out who "all CSE third year" means, write and send the invitations, schedule reminders**. Return `steps` listing what was done |
| `POST /api/meetings/join` | `{code}` returns `{id}` |
| `GET /api/meetings/:id` | Meeting + participants (check the user is allowed in) |
| `GET /api/meetings/:id/live` | **Server-Sent Events**. Send `LiveEvent` JSON: `transcript`, `keypoint`, `action`, `chat`, `end` |
| `POST /api/meetings/:id/chat` | Broadcast the message to the room (and echo it over SSE) |
| `POST /api/meetings/:id/end` | Stop recording, write the recap, email attendees and absentees |
| `GET /api/meetings/:id/recap` | Conclusion, key points, tasks, follow-up email |
| `GET /api/tasks`, `PATCH /api/tasks/:id` | List tasks, tick them off (`{done}`) |
| `POST /api/broadcast/parse` | multipart `file` (xlsx or csv) returns `Recipient[]` |
| `POST /api/broadcast/draft` | `{instruction, recipients}` returns `{subject, body}`. The body keeps `{{name}}` |
| `POST /api/broadcast/send` | Send one email per recipient (Gmail API or SMTP), replacing `{{name}}` |
| `POST /api/knowledge/ask` | `{question}` returns decision, why, alternatives, history (or `null`) |

## 4. What each real piece needs

- **Login and users:** NextAuth, Supabase or Firebase. Put your sign-in call in `app/login/page.tsx`
  (throw an Error to show a message under the password field). Then protect `/` and the other app pages with
  `middleware.ts`, and check the user at the top of every API handler. Right now anyone can open the app URLs.
- **Database:** meetings, participants, transcripts, tasks, decisions, emails. For "why was this decided",
  link every decision to the meeting, email and task it came from.
- **Email:** Gmail API (Google Workspace) or your college SMTP. Send in batches and keep a delivery log.
- **Live notes:** capture meeting audio, run speech-to-text, then an AI model that returns key points, tasks
  and a conclusion. Push the results to the room over the SSE stream.
- **Video:** the live page has a marked spot for a real video component (LiveKit, Daily, Jitsi or WebRTC).
- **Knowledge:** store text chunks with embeddings (pgvector or similar) and answer with sources.
- **Secrets:** API keys go in `.env.local` on the server only, never in the frontend.
