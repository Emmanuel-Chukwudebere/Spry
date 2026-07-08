/**
 * lib/ai/mistral.ts
 *
 * Low-level Mistral API client with an injectable fetch for testability.
 * Never logs the API key. All network calls go through the injected fetchImpl.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The subset of the global fetch signature we need. */
export type FetchLike = typeof fetch

/** A single part of a vision user message content array. */
export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: string }

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const CHAT_URL = 'https://api.mistral.ai/v1/chat/completions'
const TRANSCRIPTION_URL = 'https://api.mistral.ai/v1/audio/transcriptions'

export const DEFAULT_EXTRACTION_MODEL = 'mistral-small-latest'
export const DEFAULT_TRANSCRIPTION_MODEL = 'voxtral-mini-2602'
/** Model used by the coach (R12) tool-calling chat. */
export const DEFAULT_CHAT_MODEL = 'mistral-small-latest'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a vision content array from a text prompt and a base64-encoded image.
 * `mime` defaults to 'image/png'.
 */
export function imageContent(
  text: string,
  base64: string,
  mime = 'image/png',
): ContentPart[] {
  return [
    { type: 'text', text },
    { type: 'image_url', image_url: `data:${mime};base64,${base64}` },
  ]
}

// ---------------------------------------------------------------------------
// chatJSON
// ---------------------------------------------------------------------------

export interface ChatJSONOpts {
  system: string
  user: string | ContentPart[]
  model?: string
  apiKey?: string
  fetchImpl?: FetchLike
}

/**
 * POST to Mistral chat/completions with response_format: json_object.
 * Returns the PARSED JSON object from choices[0].message.content.
 * Throws a descriptive error on non-2xx responses.
 */
export async function chatJSON(opts: ChatJSONOpts): Promise<unknown> {
  const {
    system,
    user,
    model = DEFAULT_EXTRACTION_MODEL,
    apiKey = process.env.MISTRAL_API_KEY,
    fetchImpl = fetch,
  } = opts

  if (!apiKey) {
    throw new Error('MISTRAL_API_KEY is not set')
  }

  const userContent: string | ContentPart[] = user

  const body = JSON.stringify({
    model,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
  })

  const response = await fetchImpl(CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body,
  })

  if (!response.ok) {
    throw new Error(
      `Mistral chat API error: HTTP ${response.status} ${response.statusText}`,
    )
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>
  }

  const raw = data.choices[0]?.message?.content
  if (typeof raw !== 'string') {
    throw new Error('Mistral chat API returned unexpected response shape')
  }

  return JSON.parse(raw)
}

// ---------------------------------------------------------------------------
// chatWithTools — tool-calling chat (R12 coach)
//
// A single round-trip to Mistral chat/completions in tool-calling mode. The
// caller (lib/coach/agent) orchestrates multiple rounds: it inspects the
// returned tool_calls, executes them server-side, appends the results as `tool`
// messages, and calls again. This function does NO orchestration and holds NO
// state — it just does one authenticated POST. Never logs the API key.
// ---------------------------------------------------------------------------

/** A function tool definition (OpenAI/Mistral-compatible JSON-schema shape). */
export interface ChatTool {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

/** A tool call the model asked us to execute (arguments is a JSON string). */
export interface ChatToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

/** One chat message in the running transcript. */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: ChatToolCall[]
  /** Present on `tool` messages: the id of the tool call this answers. */
  tool_call_id?: string
  /** Optional name (tool name on `tool` messages). */
  name?: string
}

/** The assistant's reply for one round: prose and/or requested tool calls. */
export interface ChatAssistantMessage {
  content: string | null
  tool_calls?: ChatToolCall[]
}

export interface ChatWithToolsOpts {
  messages: ChatMessage[]
  tools?: ChatTool[]
  model?: string
  apiKey?: string
  fetchImpl?: FetchLike
}

/**
 * POST one round to Mistral chat/completions with optional function tools.
 * Returns the assistant message (content and/or tool_calls). Throws a
 * descriptive (secret-free) error on non-2xx or unexpected shapes.
 */
export async function chatWithTools(
  opts: ChatWithToolsOpts,
): Promise<ChatAssistantMessage> {
  const {
    messages,
    tools,
    model = DEFAULT_CHAT_MODEL,
    apiKey = process.env.MISTRAL_API_KEY,
    fetchImpl = fetch,
  } = opts

  if (!apiKey) {
    throw new Error('MISTRAL_API_KEY is not set')
  }

  const payload: Record<string, unknown> = {
    model,
    temperature: 0.2,
    messages,
  }
  if (tools && tools.length > 0) {
    payload.tools = tools
    payload.tool_choice = 'auto'
  }

  const response = await fetchImpl(CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(
      `Mistral chat API error: HTTP ${response.status} ${response.statusText}`,
    )
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string | null; tool_calls?: ChatToolCall[] }
    }>
  }

  const msg = data.choices?.[0]?.message
  if (!msg) {
    throw new Error('Mistral chat API returned unexpected response shape')
  }

  return { content: msg.content ?? null, tool_calls: msg.tool_calls }
}

// ---------------------------------------------------------------------------
// transcribeAudio
// ---------------------------------------------------------------------------

export interface TranscribeAudioOpts {
  apiKey?: string
  fetchImpl?: FetchLike
}

/**
 * POST a Blob to Mistral audio/transcriptions.
 * Returns the transcribed text string.
 * Throws a descriptive error on non-2xx responses.
 */
export async function transcribeAudio(
  file: Blob,
  opts: TranscribeAudioOpts = {},
): Promise<string> {
  const {
    apiKey = process.env.MISTRAL_API_KEY,
    fetchImpl = fetch,
  } = opts

  if (!apiKey) {
    throw new Error('MISTRAL_API_KEY is not set')
  }

  const form = new FormData()
  form.append('model', DEFAULT_TRANSCRIPTION_MODEL)
  form.append('file', file, 'audio.webm')

  const response = await fetchImpl(TRANSCRIPTION_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  })

  if (!response.ok) {
    throw new Error(
      `Mistral transcription API error: HTTP ${response.status} ${response.statusText}`,
    )
  }

  const data = (await response.json()) as { text: string }

  if (typeof data.text !== 'string') {
    throw new Error('Mistral transcription API returned unexpected response shape')
  }

  return data.text
}
