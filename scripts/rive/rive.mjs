#!/usr/bin/env node
/* A tiny MCP client for the Rive desktop app's local server.
 *
 * WHY THIS EXISTS. Rive's MCP was registered mid-session, and a mid-session
 * registration does not load tool schemas until the CLI restarts. Rather than lose the
 * turn, this speaks the same protocol directly — it is plain JSON-RPC over HTTP on
 * localhost, no auth, so there is nothing to reproduce but the handshake.
 *
 * The handshake matters and is easy to get wrong: the server rejects any call made
 * before `notifications/initialized` with -32600, and that notification must be sent as
 * a NOTIFICATION (no `id`), not a request. State is held per-process on the server, so
 * `initialize` has to be re-sent by every new client process — which is exactly why the
 * batch form below exists. One process, one handshake, many calls.
 *
 * Usage:
 *   node scripts/rive/rive.mjs <tool> '<jsonArgs>'      one call
 *   node scripts/rive/rive.mjs --batch <file.json>      [{tool, args}, ...] in order
 *
 * A batch stops at the first error and prints what it completed, because a half-built
 * artboard is easier to reason about than a silent partial failure.
 */
import { readFileSync } from 'node:fs';

const URL_ = process.env.RIVE_MCP_URL || 'http://127.0.0.1:9791/mcp';
const IS_CLI = import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`;
let seq = 0;

async function rpc(method, params, notify = false) {
  const body = notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++seq, method, params };
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { error: { code: -1, message: 'non-JSON reply', data: text.slice(0, 400) } };
  }
}

async function handshake() {
  const init = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'spry-design', version: '1' },
  });
  if (init?.error) throw new Error('initialize failed: ' + JSON.stringify(init.error));
  await rpc('notifications/initialized', {}, true);
}

/* Unwrap MCP's content envelope to the payload a caller actually wants. `isError` is
   reported explicitly — a tool can fail while the HTTP call succeeds, and treating that
   as success is how a build silently does nothing. */
function unwrap(reply) {
  if (reply?.error) return { ok: false, error: reply.error };
  const r = reply?.result;
  if (!r) return { ok: false, error: 'empty result' };
  const text = (r.content || [])
    .map((c) => (c.type === 'text' ? c.text : `[${c.type}]`))
    .join('\n');
  return { ok: !r.isError, text, structured: r.structuredContent };
}

async function call(tool, args) {
  return unwrap(await rpc('tools/call', { name: tool, arguments: args ?? {} }));
}

/* Run a list of {label, tool, args} in order, printing each result and stopping at the
   first failure. Exported so a build script can compose steps in JS — hand-writing
   nested MCP argument objects as literal JSON is how a brace goes missing. */
export async function runBatch(steps, { quiet = false } = {}) {
  const results = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const out = await call(step.tool, step.args);
    results.push(out);
    if (!quiet) {
      console.log(`\n=== [${i + 1}/${steps.length}] ${step.label || step.tool} ${out.ok ? 'OK' : 'FAILED'} ===`);
      console.log((out.text || JSON.stringify(out.error)).slice(0, 4000));
    }
    if (!out.ok) {
      console.log(`\nSTOPPED at step ${i + 1}. ${steps.length - i - 1} step(s) not attempted.`);
      throw new Error(`step ${i + 1} (${step.label || step.tool}) failed`);
    }
  }
  return results;
}

export { call, handshake };

if (IS_CLI) {
  const argv = process.argv.slice(2);
  await handshake();
  if (argv[0] === '--batch') {
    await runBatch(JSON.parse(readFileSync(argv[1], 'utf8')));
  } else {
    const out = await call(argv[0], argv[1] ? JSON.parse(argv[1]) : {});
    console.log(out.ok ? out.text : 'FAILED: ' + JSON.stringify(out.error ?? out.text));
    if (!out.ok) process.exit(1);
  }
}
