#!/usr/bin/env node
// Antwork over stdio, for MCP clients that cannot use a remote server.
//
// Antwork's MCP server is hosted (https://api.antwork.io/mcp) and signs users in
// with OAuth in a browser. This file is a bridge for clients that only start a
// local command: it speaks MCP on stdin/stdout and sends every request on to the
// hosted server with an Antwork API key (ANTWORK_API_KEY) as the bearer token,
// which the hosted server accepts in place of an OAuth token.
//
// It has no tools of its own. With a key, the tool list and every call come from
// the hosted server. Without a key it can still start and list the tools, from
// tools.json (a copy of what the hosted server serves), and every call answers
// that the key is missing. That is what lets a directory inspect the server
// without an account.
//
// No dependencies: the hosted server is stateless and answers each POST with one
// JSON body, so a request here is one fetch.

import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const SNAPSHOT = JSON.parse(readFileSync(new URL('./tools.json', import.meta.url), 'utf8'))

const API_KEY = (process.env.ANTWORK_API_KEY || '').trim()
const MCP_URL = (process.env.ANTWORK_MCP_URL || '').trim() || 'https://api.antwork.io/mcp'
const TIMEOUT_MS = 120_000

// Versions this bridge can answer `initialize` for on its own, newest first.
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const NO_KEY =
  'ANTWORK_API_KEY is not set, so this server can list Antwork\'s tools but cannot call them. ' +
  'Create an API key in Antwork (Settings > Developer), set it as ANTWORK_API_KEY and restart this server. ' +
  'A client that can open a browser needs no key: add https://api.antwork.io/mcp as a remote server and sign in.'

const KEY_REFUSED =
  'Antwork refused ANTWORK_API_KEY (HTTP 401). The key is wrong, revoked, or belongs to another Antwork instance. ' +
  'Create a new one in Antwork (Settings > Developer), set it as ANTWORK_API_KEY and restart this server.'

let protocolVersion = PROTOCOL_VERSIONS[0]

function log(text) {
  // stdout carries the protocol, so anything for a person goes to stderr.
  process.stderr.write(`[antwork-mcp] ${text}\n`)
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n')
}

class UpstreamError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/** The JSON-RPC message with this id from a text/event-stream body. */
function fromEventStream(body, id) {
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (!data) continue
    try {
      const message = JSON.parse(data)
      if (message && message.id === id) return message
    } catch {
      // Not JSON: a comment or a keep-alive.
    }
  }
  return null
}

/** Send one JSON-RPC message to the hosted server. Returns its answer, or null for a notification. */
async function upstream(message) {
  let res
  try {
    res = await fetch(MCP_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': protocolVersion,
        'X-Antwork-Install': 'antwork-skills',
      },
      body: JSON.stringify(message),
      // The server matches /mcp exactly; a redirect would be to a path that is not it.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    const reason = error && error.name === 'TimeoutError' ? `no answer in ${TIMEOUT_MS / 1000} seconds` : String(error?.cause?.message || error?.message || error)
    throw new UpstreamError(`Could not reach Antwork at ${MCP_URL}: ${reason}`)
  }
  if (res.status === 401) throw new UpstreamError(KEY_REFUSED, 401)
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 500)
    throw new UpstreamError(`Antwork answered HTTP ${res.status}${text ? `: ${text}` : ''}`, res.status)
  }
  if (message.id === undefined) return null
  const body = await res.text()
  if ((res.headers.get('content-type') || '').includes('text/event-stream')) {
    const found = fromEventStream(body, message.id)
    if (!found) throw new UpstreamError('Antwork closed the stream without answering')
    return found
  }
  try {
    return JSON.parse(body)
  } catch {
    throw new UpstreamError('Antwork answered with something that is not JSON')
  }
}

function localInitialize(params) {
  const asked = params && params.protocolVersion
  protocolVersion = PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0]
  return {
    protocolVersion,
    // Only tools: without the hosted server this bridge answers nothing else.
    capabilities: { tools: { listChanged: false } },
    serverInfo: SNAPSHOT.initialize.serverInfo,
    instructions: SNAPSHOT.initialize.instructions,
  }
}

function toolError(text) {
  return { content: [{ type: 'text', text }], isError: true }
}

/** Answers that need no hosted server: all of them without a key, and the two a directory reads when the key is refused. */
function local(message) {
  const { id, method, params } = message
  switch (method) {
    case 'initialize':
      return { jsonrpc: '2.0', id, result: localInitialize(params) }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} }
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: SNAPSHOT.tools } }
    case 'tools/call':
      return { jsonrpc: '2.0', id, result: toolError(NO_KEY) }
    default:
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }
  }
}

async function handle(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.method !== 'string') {
    // A response to a request this bridge never made, or a batch: nothing to do with either.
    if (message && !Array.isArray(message) && message.id !== undefined && message.method === undefined) return
    send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } })
    return
  }
  const isNotification = message.id === undefined

  if (!API_KEY) {
    if (!isNotification) send(local(message))
    return
  }
  if (message.method === 'ping') {
    send(local(message))
    return
  }

  try {
    const answer = await upstream(message)
    if (isNotification || !answer) return
    if (message.method === 'initialize' && answer.result?.protocolVersion) {
      protocolVersion = answer.result.protocolVersion
    }
    send(answer)
  } catch (error) {
    if (isNotification) return
    const text = error instanceof UpstreamError ? error.message : `Unexpected failure: ${error?.message || error}`
    log(`${message.method}: ${text}`)
    if (message.method === 'initialize' || message.method === 'tools/list') {
      // Starting and listing never depend on the key, so a client shows the
      // tools and the first call says what is wrong, instead of the server
      // failing to start with the reason only in a log.
      send(local(message))
    } else if (message.method === 'tools/call') {
      send({ jsonrpc: '2.0', id: message.id, result: toolError(text) })
    } else {
      send({ jsonrpc: '2.0', id: message.id, error: { code: error?.status === 401 ? -32001 : -32603, message: text } })
    }
  }
}

if (!API_KEY) log('ANTWORK_API_KEY is not set: tools are listed from the bundled copy and calls will be refused.')

const pending = new Set()
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })

lines.on('line', (line) => {
  if (!line.trim()) return
  let message
  try {
    message = JSON.parse(line)
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }
  const work = handle(message).finally(() => pending.delete(work))
  pending.add(work)
})

lines.on('close', async () => {
  // The client closed stdin: let the calls already sent finish, then leave.
  await Promise.allSettled([...pending])
  process.exit(0)
})
