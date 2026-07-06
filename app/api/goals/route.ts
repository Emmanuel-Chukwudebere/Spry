/**
 * app/api/goals/route.ts — R10 GET/POST/PATCH /api/goals
 *   GET   → goals progress (savedCents/targetCents, projected date when known)
 *   POST  → create a goal { name, targetCents, savedCents?, targetDate? } → 201 { goal }
 *   PATCH → update a goal { id, name?, targetCents?, savedCents?, targetDate? } → 200 { goal } | 404
 * Node runtime: reads/writes through the RLS-scoped Supabase client.
 */
export const runtime = 'nodejs'

import {
  handleGoalsGet,
  handleGoalsPost,
  handleGoalsPatch,
} from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleGoalsGet(request)
}

export async function POST(request: Request): Promise<Response> {
  return handleGoalsPost(request)
}

export async function PATCH(request: Request): Promise<Response> {
  return handleGoalsPatch(request)
}
