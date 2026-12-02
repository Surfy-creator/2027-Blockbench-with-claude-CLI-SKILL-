#!/usr/bin/env node
// bb — CLI for the Blockbench MCP plugin, without loading its tools into Claude's context.
// Usage:
//   bb list [filter]          tool names + one-line summary (current Blockbench state)
//   bb schema <tool>          parameters of one tool
//   bb <tool> [json|@file]    call a tool; text is printed, images are saved and their path printed
// Env: BB_MCP_URL (default http://localhost:3000/bb-mcp)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const URL_ = process.env.BB_MCP_URL || 'http://localhost:3000/bb-mcp'
const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }
let session

async function rpc(method, params, id = 1) {
  const headers = session ? { ...HEADERS, 'mcp-session-id': session } : HEADERS
  const res = await fetch(URL_, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: id ?? undefined, method, params }) })
  session ??= res.headers.get('mcp-session-id')
  if (id === null) return
  const text = await res.text()
  // Streamable HTTP may answer as SSE: keep the last data line
  const json = text.startsWith('{') ? text : text.split('\n').filter(l => l.startsWith('data:')).pop()?.slice(5)
  const msg = JSON.parse(json)
  if (msg.error) throw new Error(msg.error.message)
  return msg.result
}

async function open() {
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'bb-cli', version: '1' } })
  await rpc('notifications/initialized', undefined, null)
}

async function close() {
  if (session) await fetch(URL_, { method: 'DELETE', headers: { 'mcp-session-id': session } }).catch(() => {})
}

async function tools() {
  return (await rpc('tools/list', {}, 2)).tools
}

function strip(schema) {
  const { $schema, additionalProperties, ...rest } = schema
  return rest
}

function saveImage(tool, item, i) {
  const dir = join(tmpdir(), 'bb-cli')
  mkdirSync(dir, { recursive: true })
  const ext = (item.mimeType || 'image/png').split('/')[1]
  const file = join(dir, `${tool}-${Date.now()}-${i}.${ext}`)
  writeFileSync(file, Buffer.from(item.data, 'base64'))
  return file
}

function parseArgs(raw) {
  if (!raw) return {}
  return JSON.parse(raw.startsWith('@') ? readFileSync(raw.slice(1), 'utf8') : raw)
}

async function main([cmd, arg]) {
  if (!cmd) throw new Error('usage: bb list [filter] | bb schema <tool> | bb <tool> [json|@file]')
  await open()
  try {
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
  } finally {
    await close()
  }
}

main(process.argv.slice(2)).catch(e => {
  const down = e.cause?.code === 'ECONNREFUSED'
  console.error(down ? `Blockbench MCP not reachable at ${URL_}: open Blockbench (MCP plugin loaded).` : e.message)
  process.exitCode = 1
})
