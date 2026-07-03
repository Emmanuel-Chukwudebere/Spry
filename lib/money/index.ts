/**
 * lib/money — public barrel.
 *
 * Preserves the pre-existing `@/lib/money` import surface (the string-based
 * cents primitives) AND exposes the deterministic money engine (R6).
 *
 *   import { parseAmountToCents } from '@/lib/money'   // primitives (unchanged)
 *   import { rollupByCategory }   from '@/lib/money'   // engine (new)
 */

export * from './primitives'
export * from './engine'
