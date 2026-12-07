/**
 * The AI. Every function here returns null when the AI isn't set up or a call fails,
 * so callers can fall back to the plain behaviour and the app never breaks because of the AI.
 *
 * Setup (.env.local), first one found wins:
 *   GEMINI_API_KEY=...        free key from aistudio.google.com (Google Gemini)
 *   ANTHROPIC_API_KEY=sk-ant-...  paid key from console.anthropic.com (Claude)
 * Optional: GEMINI_MODEL to pick a different Gemini model (default: gemini-flash-latest).
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { ApiError, GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const placeholder = (v: string) => !v || /^(your-|paste|sk-ant-your)/i.test(v);

const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
// Tried in order: if one is busy (Google's free tier gets "high demand" errors), the next is used.
const GEMINI_MODELS = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite,gemini-3.8-flash,gemini-3.5-flash')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
const CLAUDE_KEY = process.env.ANTHROPIC_API_KEY || process.env.AI_API_KEY || '';
const CLAUDE_MODEL = 'claude-opus-5-5';

const provider: 'gemini' | 'claude' | null = !placeholder(GEMINI_KEY)
  ? 'gemini'
  : CLAUDE_KEY.startsWith('sk-ant-') && !placeholder(CLAUDE_KEY)
    ? 'claude'
    : null;
export const isAIConfigured = provider !== null;
export const aiProvider = provider;

let claude: Anthropic | null = null;
let gemini: GoogleGenAI | null = null;

/** One structured call: the AI must answer with JSON matching `schema`. */
async function structured<S extends z.ZodType>(
  schema: S,
  system: string,
  user: string,
  effort: 'low' | 'medium' | 'high' = 'low',
): Promise<z.infer<S> | null> {
  if (provider === 'gemini') return viaGemini(schema, system, user);
  if (provider === 'claude') return viaClaude(schema, system, user, effort);
  return null;
}

/** JSON Schema for Gemini, without the "$schema" header it doesn't need. */
function jsonSchemaFor(schema: z.ZodType) {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, { target: 'draft-7' }) as Record<string, unknown>;
  void _drop;
  return rest;
}

/**
 * Google Gemini (free tier). Asks for JSON in the given shape, then checks it with zod.
 * Busy (503) or rate-limited (429) models are retried once, then the next model is tried.
 */
async function viaGemini<S extends z.ZodType>(schema: S, system: string, user: string): Promise<z.infer<S> | null> {
  gemini ??= new GoogleGenAI({ apiKey: GEMINI_KEY });
  const deadline = Date.now() + 60_000; // never keep the person waiting more than a minute
  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const left = deadline - Date.now();
      if (left < 3_000) {
        console.error('[ai] Gemini took too long; using the plain version for this request');
        return null;
      }
      try {
        const res = await gemini.models.generateContent({
          model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            responseJsonSchema: jsonSchemaFor(schema),
            temperature: 0.3,
            abortSignal: AbortSignal.timeout(Math.min(30_000, left)),
          },
        });
        const text = res.text;
        if (!text) {
          console.warn(`[ai] ${model} returned no text`, res.promptFeedback?.blockReason ?? res.candidates?.[0]?.finishReason ?? '');
          return null;
        }
        const parsed = schema.safeParse(JSON.parse(text));
        if (!parsed.success) {
          console.warn(`[ai] ${model} answer did not match the expected shape`);
          return null;
        }
        return parsed.data;
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        const timedOut = (e as Error)?.name === 'AbortError' || (e as Error)?.name === 'TimeoutError';
        if (timedOut) {
          console.warn(`[ai] ${model} did not answer in time; trying the next model`);
          break; // a hanging model usually stays slow: move on instead of waiting again
        }
        const busy = status === 503 || status === 429 || status === 500;
        if (busy) {
          console.warn(`[ai] ${model} busy (${status || 'timeout'}), attempt ${attempt}`);
          if (attempt === 1) await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        if (status === 404) {
          console.warn(`[ai] ${model} is not available to this key; trying the next model`);
          break;
        }
        if (status === 400 || status === 401 || status === 403) {
          console.error(`[ai] Gemini rejected the request (${status}): check GEMINI_API_KEY.`, (e as Error).message);
          return null;
        }
        console.error('[ai] Gemini', e);
        return null;
      }
    }
  }
  console.error('[ai] every Gemini model was busy or unavailable; using the plain version');
  return null;
}

/** Claude (paid). Uses server-side fallbacks so a rare safety decline is retried on another model. */
async function viaClaude<S extends z.ZodType>(
  schema: S,
  system: string,
  user: string,
  effort: 'low' | 'medium' | 'high',
): Promise<z.infer<S> | null> {
  claude ??= new Anthropic({ apiKey: CLAUDE_KEY, timeout: 120_000, maxRetries: 2 });
  try {
    const res = await claude.beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    });
    if (res.stop_reason === 'refusal') {
      console.warn('[ai] declined:', res.stop_details?.category ?? 'unknown');
      return null;
    }
    if (res.stop_reason === 'max_tokens') {
      console.warn('[ai] answer was cut off (max_tokens)');
      return null;
    }
    return (res.parsed_output as z.infer<S> | null) ?? null;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error('[ai] the API key is not valid');
    else if (e instanceof Anthropic.RateLimitError) console.error('[ai] rate limited, try again shortly');
    else if (e instanceof Anthropic.APIError) console.error(`[ai] API error ${e.status}:`, e.message);
    else console.error('[ai]', e);
    return null;
  }
}

/** Untrusted text (transcripts, chat, uploaded sheets) goes inside tags so it reads as data. */
const block = (tag: string, text: string) => `<${tag}>\n${text}\n</${tag}>`;

// ---------- 1. Broadcast email drafts ----------
const Draft = z.object({ subject: z.string(), body: z.string() });

export async function aiDraftEmail(instruction: string, columns: string[], senderName: string) {
  const fields = ['name', ...columns.filter((c) => c && c !== 'name' && c !== 'email')];
  return structured(
    Draft,
    'You write short, clear emails for a college or organisation. Plain text only, no markdown. ' +
      'Every email is sent separately to each person, so write to one reader. ' +
      'Lay the body out with line breaks: the greeting on its own line, a blank line, short paragraphs separated by ' +
      'blank lines, a blank line, then the sign-off on its own lines. ' +
      `Start the body with "Hi {{name}},". You may also use these placeholders, exactly as written, where they help: ${fields
        .map((f) => `{{${f}}}`)
        .join(', ')}. Never invent facts, dates or links that are not in the instruction. ` +
      `Sign off with the sender's name: ${senderName}. Subject: under 70 characters.`,
    block('instruction', instruction),
  );
}

// ---------- 2. Who does "all CSE third year" mean? ----------
const Picked = z.object({ emails: z.array(z.string()) });

export type DirectoryPerson = { email: string; name: string; role: string };

/** Picks people from the directory only; anything Claude returns that isn't in it is dropped. */
export async function aiResolveInvitees(request: string, directory: DirectoryPerson[]) {
  if (!directory.length) return [];
  const known = new Map(directory.map((p) => [p.email.toLowerCase(), p]));
  const list = directory.map((p) => `${p.email} | ${p.name} | ${p.role}`).join('\n');
  const res = await structured(
    Picked,
    'You choose who to invite to a meeting from a directory of people. Return only email addresses that ' +
      'appear in the directory. If the request does not clearly match anyone, return an empty list.',
    `${block('request', request)}\n\n${block('directory', `email | name | role\n${list}`)}`,
  );
  if (!res) return null;
  return [...new Set(res.emails.map((e) => e.toLowerCase()))].filter((e) => known.has(e));
}

// ---------- 3. After the meeting: conclusion, tasks, decisions, follow-up email ----------
const Summary = z.object({
  conclusion: z.string().describe('2-4 sentences: what was agreed. Empty if nothing was discussed.'),
  keyPoints: z.array(z.string()),
  tasks: z.array(
    z.object({
      title: z.string(),
      ownerEmail: z.string().nullable().describe('Email of a listed participant, or null if unclear'),
      due: z.string().nullable().describe('YYYY-MM-DD if a date or weekday was said, else null'),
    }),
  ),
  decisions: z.array(
    z.object({
      question: z.string().describe('The "why" question this decision answers, e.g. "Why is the drive on 12 November?"'),
      decision: z.string(),
      why: z.string().describe('The reason given in the meeting. Empty if no reason was given.'),
      alternatives: z.string().describe('Options that were rejected and why. Empty if none.'),
    }),
  ),
  followUp: z.object({ subject: z.string(), body: z.string() }),
});
export type MeetingSummary = z.infer<typeof Summary>;

export async function aiSummarizeMeeting(input: {
  title: string;
  date: string; // YYYY-MM-DD the meeting happened
  host: string;
  participants: { name: string; email: string }[];
  transcript: string[]; // "Speaker: text"
  chat: string[];
  notes: string[]; // key points / action items picked out live
}) {
  const people = input.participants.map((p) => `${p.name} <${p.email}>`).join('\n');
  return structured(
    Summary,
    'You write the notes for a meeting from its transcript and chat. Use only what was actually said; ' +
      'never invent tasks, owners, dates or reasons. Task owners must be one of the listed participants ' +
      `(by email) or null. Resolve weekdays like "Friday" relative to the meeting date ${input.date}. ` +
      'The follow-up email is plain text with line breaks between greeting, paragraphs, lists and sign-off, ' +
      'starts with "Hi {{name}},", summarises what was agreed and lists ' +
      `what each person needs to do, and is signed by ${input.host}. Keep everything short and concrete.`,
    [
      `Meeting: ${input.title} (${input.date})`,
      block('participants', people || '(none)'),
      block('transcript', input.transcript.join('\n') || '(no transcript)'),
      block('chat', input.chat.join('\n') || '(no chat)'),
      block('notes_taken_live', input.notes.join('\n') || '(none)'),
    ].join('\n\n'),
    'medium',
  );
}

// ---------- 4. Knowledge: which saved decision answers this question? ----------
const Match = z.object({ id: z.string().nullable() });

export async function aiPickDecision(question: string, decisions: { id: string; text: string }[]) {
  if (!decisions.length) return null;
  const res = await structured(
    Match,
    'You match a question to the saved decision that answers it. People word questions differently from how ' +
      'decisions were written: they use synonyms and informal words (for example "coding competition" for ' +
      '"hackathon", "big hall" for "main auditorium", "how come" for "why"). Match on meaning and topic, not on ' +
      'exact words. Return the id of the decision that answers the question, or null only if none of them is ' +
      'about what was asked.',
    `${block('question', question)}\n\n${block('decisions', decisions.map((d) => `[${d.id}] ${d.text}`).join('\n'))}`,
  );
  if (!res) return undefined; // AI unavailable: caller falls back to keyword search
  return decisions.some((d) => d.id === res.id) ? res.id : null;
}

// ---------- 5. Live meeting: extract key point or action item from a spoken line ----------
const LiveNote = z.object({
  highlight: z.boolean().describe('True if this sentence contains an important decision, deadline, key point, or action item.'),
  keypoint: z.string().nullable().describe('Short 1-sentence key point if stated, else null'),
  action: z.string().nullable().describe('Short action item with owner if someone committed to a task, else null'),
});

export async function aiExtractLiveNote(speaker: string, text: string) {
  if (!isAIConfigured || text.trim().length < 25) return null;
  return structured(
    LiveNote,
    'You listen to one spoken sentence from a live meeting. Return highlight=true only when it states a concrete ' +
      'decision, deadline, key takeaway, or action item. Otherwise return highlight=false, keypoint=null, action=null. ' +
      'Never invent details not spoken.',
    `${speaker}: ${text}`,
  );
}
