import { describe, it, expect } from 'vitest'
import {
  buildExtractionSystemPrompt,
  EXTRACTION_PROMPT_VERSION,
} from '@/lib/ai/prompts'

describe('EXTRACTION_PROMPT_VERSION', () => {
  it('is a stable string constant', () => {
    expect(typeof EXTRACTION_PROMPT_VERSION).toBe('string')
    expect(EXTRACTION_PROMPT_VERSION).toBe('v1')
  })
})

describe('buildExtractionSystemPrompt', () => {
  const today = '2026-07-02'

  it('includes today\'s date in the prompt', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toContain(today)
  })

  it('mentions strict JSON output requirement', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    // Should contain some variant of "strict JSON" or "only valid JSON"
    expect(prompt.toLowerCase()).toMatch(/strict json|only.*json|json.*only/)
  })

  it('includes the version constant in the prompt', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toContain(EXTRACTION_PROMPT_VERSION)
  })

  it('includes self-transfer detection section when ownAccounts provided', () => {
    const prompt = buildExtractionSystemPrompt({
      today,
      ownAccounts: ['315XXXX491', 'Opay Wallet'],
    })
    expect(prompt).toContain('315XXXX491')
    expect(prompt).toContain('Opay Wallet')
    expect(prompt.toLowerCase()).toContain('self-transfer')
  })

  it('mentions self-transfer detection even without ownAccounts', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt.toLowerCase()).toContain('self-transfer')
  })

  it('includes categories when provided', () => {
    const categories = ['transport', 'food', 'bank_fee', 'income']
    const prompt = buildExtractionSystemPrompt({ today, categories })
    for (const cat of categories) {
      expect(prompt).toContain(cat)
    }
  })

  it('does not hardcode a category list when none provided', () => {
    const prompt = buildExtractionSystemPrompt({ today, categories: [] })
    // Should instruct to use null, not list specific categories
    expect(prompt).toContain('null')
  })

  it('includes NGN rail code glossary for default NG country', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toContain('FIP')
    expect(prompt).toContain('CEVA')
    expect(prompt).toContain('OPY')
    expect(prompt).toContain('CPY')
    expect(prompt).toContain('NEFT')
    expect(prompt).toContain('NIP')
    expect(prompt).toContain('CPWInward')
  })

  it('references WAT timezone for NG country', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toContain('+01:00')
  })

  it('instructs to ignore promotional trailer text', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    // Should mention ignoring dial codes and promotional content
    expect(prompt).toMatch(/Dial \*|promotional|IGNORE/i)
  })

  it('instructs LLM to output minor units (kobo)', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt.toLowerCase()).toContain('kobo')
  })

  it('is country-parameterized — different country gives different context', () => {
    const ngPrompt = buildExtractionSystemPrompt({ today, country: 'NG' })
    const unknownPrompt = buildExtractionSystemPrompt({ today, country: 'XX' })
    // NG prompt should mention NGN and WAT; unknown country should not
    expect(ngPrompt).toContain('NGN')
    expect(ngPrompt).toContain('WAT')
    expect(unknownPrompt).not.toContain('WAT')
    // Unknown country context should fall back to USD
    expect(unknownPrompt).toContain('USD')
  })

  it('instructs to return null for unknown fields, not empty string', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toContain('null')
    // Confidence and honesty section should discourage hallucination
    expect(prompt.toLowerCase()).toMatch(/honest|hallucin|uncertain/)
  })

  it('includes confidence field description with 0..1 range', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(prompt).toMatch(/0\.\.1|0\s*to\s*1|0\.0\.\./i)
  })

  it('returns a non-empty string', () => {
    const prompt = buildExtractionSystemPrompt({ today })
    expect(typeof prompt).toBe('string')
    expect(prompt.length).toBeGreaterThan(200)
  })
})
