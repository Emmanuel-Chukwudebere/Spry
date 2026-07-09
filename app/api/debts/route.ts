/**
 * app/api/debts/route.ts — R15 GET/POST/PATCH /api/debts
 *   GET   → list the caller's debts (+ computed outstanding)
 *   POST  → create a debt { direction, counterparty, principalCents, paidCents?, currency?, dueDate?, note? } → 201 { debt }
 *   PATCH → update / record a payment { id, addPaymentCents?, principalCents?, status?, ... } → 200 { debt } | 404
 * Node runtime: reads/writes through the RLS-scoped Supabase client.
 */
export const runtime = 'nodejs'

import { handleDebtsGet, handleDebtsPost, handleDebtsPatch } from '@/lib/debts/http'

export async function GET(request: Request): Promise<Response> {
  return handleDebtsGet(request)
}

export async function POST(request: Request): Promise<Response> {
  return handleDebtsPost(request)
}

export async function PATCH(request: Request): Promise<Response> {
  return handleDebtsPatch(request)
}
