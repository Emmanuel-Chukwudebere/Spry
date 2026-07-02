import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const run = url && anon ? describe : describe.skip

run('RLS isolation', () => {
  it('a user cannot read another user\'s transactions', async () => {
    const a = createClient(url!, anon!)
    const b = createClient(url!, anon!)
    // NOTE: replace with two pre-created confirmed test users' credentials
    await a.auth.signInWithPassword({ email: process.env.TEST_USER_A!, password: process.env.TEST_PW_A! })
    await b.auth.signInWithPassword({ email: process.env.TEST_USER_B!, password: process.env.TEST_PW_B! })
    const { data: { user: ua } } = await a.auth.getUser()
    await a.from('transactions').insert({
      user_id: ua!.id, amount_cents: 500, type: 'expense', occurred_on: '2026-07-01', source: 'manual',
    })
    const { data: seenByB } = await b.from('transactions').select('*')
    expect((seenByB ?? []).some(t => t.user_id === ua!.id)).toBe(false)
  })
})
