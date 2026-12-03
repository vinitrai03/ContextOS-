import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { handleMock } from '@/lib/server/mock';
import { handleReal } from '@/lib/server/real';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Ctx = { params: Promise<{ path: string[] }> };

/**
 * Every /api/... call lands here. Real backend (Supabase) once keys are in .env.local,
 * otherwise the mock backend so the screens keep working. Endpoint list: lib/server/real.ts.
 */
async function handle(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  try {
    return isSupabaseConfigured ? await handleReal(req, path) : await handleMock(req, path);
  } catch (e) {
    console.error('[api]', req.method, path.join('/'), e);
    return NextResponse.json({ error: (e as Error).message || 'Server error' }, { status: 500 });
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
