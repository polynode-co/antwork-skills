#!/usr/bin/env node
// Rewrites tools.json from what the hosted server serves today.
//
//   ANTWORK_API_KEY=ak_... node mcp-server/refresh-tools.mjs
//
// Any key with the `read` scope will do: this asks for `initialize` and
// `tools/list` and calls no tool. Run it when the server's tools change, so the
// list a directory reads without a key matches the one a signed-in client gets.

import { writeFileSync } from 'node:fs'

const API_KEY = (process.env.ANTWORK_API_KEY || '').trim()
const MCP_URL = (process.env.ANTWORK_MCP_URL || '').trim() || 'https://api.antwork.io/mcp'
const PROTOCOL_VERSION = '2025-11-25'

if (!API_KEY) {
  console.error('Set ANTWORK_API_KEY (Antwork > Settings > Developer). The server lists its tools only to a signed-in client.')
  process.exit(1)
}

async function rpc(method, params) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'MCP-Protocol-Version': PROTOCOL_VERSION,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    redirect: 'error',
  })
  if (!res.ok) throw new Error(`${method}: HTTP ${res.status} ${await res.text()}`)
  const body = await res.json()
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

const initialize = await rpc('initialize', {
  protocolVersion: PROTOCOL_VERSION,
  capabilities: {},
  clientInfo: { name: 'antwork-skills-refresh-tools', version: '1' },
})
const { tools } = await rpc('tools/list', {})

const snapshot = {
  source: {
    server: MCP_URL,
    serverVersion: initialize.serverInfo?.version,
    taken: new Date().toISOString().slice(0, 10),
    how: 'initialize and tools/list as served to an API key (refresh-tools.mjs)',
  },
  initialize: { serverInfo: initialize.serverInfo, instructions: initialize.instructions },
  tools,
}
writeFileSync(new URL('./tools.json', import.meta.url), JSON.stringify(snapshot, null, 2) + '\n')
console.log(`tools.json: ${tools.length} tools from ${MCP_URL} (server ${initialize.serverInfo?.version})`)
