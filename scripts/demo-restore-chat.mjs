/**
 * scripts/demo-restore-chat.mjs — put the live assistant section back.
 *
 * A previous patch had begun stripping it out before the decision changed: the section IS the agent
 * (its read half), so it stays. This restores the imports, wire types, and state the strip removed,
 * leaving the new file-upload additions in place.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'app/quid-demo/quid-demo-client.tsx'
let src = readFileSync(path, 'utf8')
let ok = true

function sub(from, to, label) {
  if (!src.includes(from)) {
    console.error('MISS:', label)
    ok = false
    return
  }
  src = src.replace(from, to)
}

sub(
  `import { ActivityLine } from '@/components/chat/activity-line'
import { AttachmentPreview } from '@/components/chat/attachment-preview'`,
  `import { MessageBubble } from '@/components/chat/message-bubble'
import { SuggestedPrompt } from '@/components/chat/suggested-prompt'
import { TypingIndicator } from '@/components/chat/typing-indicator'
import { ActivityLine } from '@/components/chat/activity-line'
import { AttachmentPreview } from '@/components/chat/attachment-preview'`,
  'chat imports',
)

sub(
  `import { ASK, GUARDRAILS, HONESTY, TARGET, THESIS, WEDGE } from '@/lib/demo/pitch'`,
  `import { ASK, GUARDRAILS, HONESTY, NOT_SHOWN, TARGET, THESIS, WEDGE } from '@/lib/demo/pitch'
import type { CoachArtifact } from '@/lib/coach/agent'`,
  'pitch + artifact imports',
)

sub(
  `/**
 * What comes back when an encrypted statement is uploaded.`,
  `interface ExecutedToolCall {
  name: string
  args: Record<string, unknown>
  result: unknown
}

interface ChatTurn {
  role: 'user' | 'coach'
  content: string
  toolCalls?: ExecutedToolCall[]
  /**
   * Rich content the assistant produced, rendered as a THREAD SIBLING rather than inside the bubble.
   * A card the assistant produced IS the answer, so it gets the full column width and its own tap
   * target instead of being squeezed into a speech bubble.
   *
   * Every figure in one is derived from a TOOL RESULT, never parsed back out of the prose — reading
   * numbers out of generated text would reintroduce exactly the invention the system prompt forbids.
   */
  artifacts?: CoachArtifact[]
  elapsedMs?: number
}

/**
 * What comes back when an encrypted statement is uploaded.`,
  'chat wire types',
)

sub(
  `  const [picked, setPicked] = React.useState<PickedFile | null>(null)`,
  `  const [turns, setTurns] = React.useState<ChatTurn[]>([])
  const [question, setQuestion] = React.useState('')
  const [asking, setAsking] = React.useState(false)

  const [picked, setPicked] = React.useState<PickedFile | null>(null)`,
  'chat state',
)

sub(
  `      setCaptureError(null)
      setLocked(null)
      void load(next, [])`,
  `      setCaptureError(null)
      setLocked(null)
      setTurns([])
      void load(next, [])`,
  'changeHome reset',
)

writeFileSync(path, src, 'utf8')
console.log(ok ? 'chat restored' : 'restore had misses')
process.exit(ok ? 0 : 1)
