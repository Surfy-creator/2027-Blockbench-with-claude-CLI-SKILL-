#!/usr/bin/env node
// bb — CLI for the Blockbench MCP plugin, without loading its tools into Claude's context.
// Usage:
//   bb list [filter]          tool names + one-line summary (current Blockbench state)
//   bb schema <tool>          parameters of one tool
//   bb <tool> [json|@file]    call a tool; text is printed, images are saved and their path printed
//   bb reset                  forget the cached MCP session (offscreen views etc. are dropped by the server later)
// The MCP session is reused across calls (id cached in %TEMP%/bb-cli/session), so state such as
// offscreen views survives between commands.
// Env: BB_MCP_URL (default http://localhost:3000/bb-mcp)
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const URL_ = process.env.BB_MCP_URL || 'http://localhost:3000/bb-mcp'
const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }
const DIR = join(tmpdir(), 'bb-cli')
const SESSION_FILE = join(DIR, 'session')
let session

async function rpc(method, params, id = 1) {
  const headers = session ? { ...HEADERS, 'mcp-session-id': session } : HEADERS
  const res = await fetch(URL_, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: id ?? undefined, method, params }) })
  if (res.status === 404 || res.status === 400) throw Object.assign(new Error(`HTTP ${res.status}`), { stale: true })
  session ??= res.headers.get('mcp-session-id')
  if (id === null) return
  const text = await res.text()
  // Streamable HTTP may answer as SSE: keep the last data line
  const json = text.startsWith('{') ? text : text.split('\n').filter(l => l.startsWith('data:')).pop()?.slice(5)
  const msg = JSON.parse(json)
  if (msg.error) throw new Error(msg.error.message)
  return msg.result
}

async function initialize() {
  session = undefined
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'bb-cli', version: '1' } })
  await rpc('notifications/initialized', undefined, null)
  mkdirSync(DIR, { recursive: true })
  writeFileSync(SESSION_FILE, session)
}

// Runs fn with the cached session; re-initializes once if the server no longer knows it.
async function withSession(fn) {
  try { session = readFileSync(SESSION_FILE, 'utf8').trim() || undefined } catch {}
  if (!session) await initialize()
  try { return await fn() } catch (e) {
    if (!e.stale) throw e
    await initialize()
    return fn()
  }
}

async function tools() {
  return (await rpc('tools/list', {}, 2)).tools
}

function strip(schema) {
  const { $schema, additionalProperties, ...rest } = schema
  return rest
}

function saveImage(tool, item, i) {
  mkdirSync(DIR, { recursive: true })
  const ext = (item.mimeType || 'image/png').split('/')[1]
  const file = join(DIR, `${tool}-${Date.now()}-${i}.${ext}`)
  writeFileSync(file, Buffer.from(item.data, 'base64'))
  return file
}

function parseArgs(raw) {
  if (!raw) return {}
  return JSON.parse(raw.startsWith('@') ? readFileSync(raw.slice(1), 'utf8') : raw)
}

async function main([cmd, arg]) {
  if (!cmd) throw new Error('usage: bb list [filter] | bb schema <tool> | bb <tool> [json|@file] | bb reset')
  if (cmd === 'reset') return rmSync(SESSION_FILE, { force: true })
  await withSession(async () => {
    if (cmd === 'list') {
      for (const t of await tools()) {
        if (arg && !t.name.includes(arg)) continue
        console.log(`${t.name} — ${(t.description || '').split(/(?<=\.)\s/)[0]}`)
      }
    } else if (cmd === 'schema') {
      const t = (await tools()).find(x => x.name === arg)
      if (!t) throw new Error(`unknown tool "${arg}" in the current Blockbench state (see bb list)`)
      console.log(t.description)
      console.log(JSON.stringify(strip(t.inputSchema)))
    } else {
      const result = await rpc('tools/call', { name: cmd, arguments: parseArgs(arg) }, 3)
      result.content.forEach((item, i) => {
        if (item.type === 'text') console.log(item.text)
        else if (item.type === 'image') console.log(`[image] ${saveImage(cmd, item, i)}`)
        else console.log(JSON.stringify(item))
      })
      if (result.isError) process.exitCode = 1
    }
  })
}

main(process.argv.slice(2)).catch(e => {
  const down = e.cause?.code === 'ECONNREFUSED'
  console.error(down ? `Blockbench MCP not reachable at ${URL_}: open Blockbench (MCP plugin loaded).` : e.message)
  process.exitCode = 1
})
