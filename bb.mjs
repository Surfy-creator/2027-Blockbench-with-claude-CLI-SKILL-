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

const INLINE_LIMIT = 4000 // longer resource text goes to a file, not to the terminal

const firstSentence = text => (text || '').split(/(?<=\.)\s/)[0]

// Writes data under %TEMP%/bb-cli (or to `out`) and returns the path.
function save(name, data, out) {
  mkdirSync(DIR, { recursive: true })
  const file = out || join(DIR, `${Date.now()}-${name.replace(/[^\w.-]+/g, '_').slice(-80)}`)
  writeFileSync(file, data)
  return file
}

const extOf = mime => (mime || 'application/octet-stream').split('/')[1].split(/[+;]/)[0]

// Prints one resource content (from resources/read or an embedded tool result).
function printResource({ uri, mimeType, text, blob }, out) {
  if (text !== undefined && !out && text.length <= INLINE_LIMIT) return console.log(text)
  const name = uri.split(/[/:]/).filter(Boolean).pop() || 'resource'
  const file = save(name.includes('.') ? name : `${name}.${extOf(mimeType)}`, text ?? Buffer.from(blob, 'base64'), out)
  console.log(`[resource] ${uri} -> ${file}`)
}

function printContent(tool, items) {
  items.forEach((item, i) => {
    if (item.type === 'text') console.log(item.text)
    else if (item.type === 'image' || item.type === 'audio')
      console.log(`[${item.type}] ${save(`${tool}-${i}.${extOf(item.mimeType)}`, Buffer.from(item.data, 'base64'))}`)
    else if (item.type === 'resource') printResource(item.resource)
    else if (item.type === 'resource_link') console.log(`[link] ${item.uri} (${item.name || ''}) — bb read ${item.uri}`)
    else console.log(JSON.stringify(item))
  })
}

function parseArgs(raw) {
  if (!raw) return {}
  return JSON.parse(raw.startsWith('@') ? readFileSync(raw.slice(1), 'utf8') : raw)
}

const USAGE = `usage:
  bb list [filter]            tools of the current Blockbench state
  bb schema <tool>            parameters of one tool
  bb <tool> [json|@file]      call a tool
  bb resources [filter]       resources and URI templates (validator, live .bbmodel, nodes, textures...)
  bb read <uri> [outfile]     read a resource (long or binary content is saved to a file)
  bb prompts                  prompts offered by the plugin
  bb prompt <name> [json]     get a prompt's text
  bb reset                    forget the cached MCP session`

const COMMANDS = {
  async list(filter) {
    for (const t of await tools()) if (!filter || t.name.includes(filter)) console.log(`${t.name} — ${firstSentence(t.description)}`)
  },
  async schema(name) {
    const t = (await tools()).find(x => x.name === name)
    if (!t) throw new Error(`unknown tool "${name}" in the current Blockbench state (see bb list)`)
    console.log(t.description)
    console.log(JSON.stringify(strip(t.inputSchema)))
  },
  async resources(filter) {
    const keep = r => !filter || `${r.uri || r.uriTemplate} ${r.name}`.includes(filter)
    for (const r of (await rpc('resources/list', {}, 4)).resources.filter(keep)) console.log(`${r.uri} — ${r.name}`)
    console.log('templates:')
    for (const t of (await rpc('resources/templates/list', {}, 5)).resourceTemplates.filter(keep))
      console.log(`  ${t.uriTemplate} — ${firstSentence(t.description)}`)
  },
  async read(uri, out) {
    if (!uri) throw new Error('usage: bb read <uri> [outfile]')
    for (const c of (await rpc('resources/read', { uri }, 6)).contents) printResource(c, out)
  },
  async prompts() {
    for (const p of (await rpc('prompts/list', {}, 7)).prompts) {
      const args = (p.arguments || []).map(a => (a.required ? a.name : `${a.name}?`)).join(', ')
      console.log(`${p.name}${args ? ` (${args})` : ''} — ${firstSentence(p.description)}`)
    }
  },
  async prompt(name, raw) {
    if (!name) throw new Error('usage: bb prompt <name> [json]')
    for (const m of (await rpc('prompts/get', { name, arguments: parseArgs(raw) }, 8)).messages) printContent(name, [m.content])
  },
}

async function main([cmd, ...args]) {
  if (!cmd || cmd === 'help') return console.log(USAGE)
  if (cmd === 'reset') return rmSync(SESSION_FILE, { force: true })
  await withSession(async () => {
    if (COMMANDS[cmd]) return COMMANDS[cmd](...args)
    const result = await rpc('tools/call', { name: cmd, arguments: parseArgs(args[0]) }, 3)
    printContent(cmd, result.content)
    if (result.isError) process.exitCode = 1
  })
}

main(process.argv.slice(2)).catch(e => {
  const down = e.cause?.code === 'ECONNREFUSED'
  console.error(down ? `Blockbench MCP not reachable at ${URL_}: open Blockbench (MCP plugin loaded).` : e.message)
  process.exitCode = 1
})
