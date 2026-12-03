import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseAdmin } from '@/lib/supabase/server';
import { isAIConfigured, aiProvider } from '@/lib/server/ai';
import { isEmailConfigured } from '@/lib/server/email';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Uptime & dependency health check for monitoring. */
export async function GET() {
  let database: 'ok' | 'mock' | 'error' = isSupabaseConfigured ? 'ok' : 'mock';
  let dbError: string | undefined;

  if (isSupabaseConfigured) {
    try {
      const { error } = await supabaseAdmin().from('profiles').select('id', { count: 'exact', head: true });
      if (error) {
        database = 'error';
        dbError = error.message;
      }
    } catch (e) {
      database = 'error';
      dbError = (e as Error).message;
    }
  }

  const livekit =
    !!process.env.LIVEKIT_API_KEY &&
    !!process.env.LIVEKIT_API_SECRET &&
    !!(process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_URL);

  const healthy = database !== 'error';
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database,
        ai: isAIConfigured ? aiProvider : 'unconfigured',
        email: isEmailConfigured ? 'configured' : 'unconfigured',
        video: livekit ? 'livekit' : 'unconfigured',
      },
      ...(dbError ? { error: dbError } : {}),
    },
    { status: healthy ? 200 : 503 },
  );
}
