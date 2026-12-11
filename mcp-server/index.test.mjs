// node --test mcp-server/
//
// Drives index.mjs the way a client does: one JSON-RPC message per line on
// stdin, answers read from stdout. The hosted server is a local HTTP server
// here, so nothing leaves the machine.

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const ENTRY = fileURLToPath(new URL('./index.mjs', import.meta.url))
const SNAPSHOT = JSON.parse(readFileSync(new URL('./tools.json', import.meta.url), 'utf8'))
const INIT = { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } }

function start(env) {
  const child = spawn(process.execPath, [ENTRY], {
    env: { PATH: process.env.PATH, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const waiting = new Map()
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line)
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })
  let nextId = 1
  return {
    request(method, params) {
      const id = nextId++
      const answer = new Promise((resolve) => waiting.set(id, resolve))
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      return answer
    },
    notify(method) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n')
    },
    stop() {
      const exited = new Promise((resolve) => child.on('exit', resolve))
      child.stdin.end()
      return exited
    },
  }
}

/** A stand-in for the hosted server: answers from `answer(message, request)` and records what it was sent. */
async function hosted(answer) {
  const seen = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      const message = JSON.parse(body)
      seen.push({ message, headers: req.headers })
      const { status = 200, json } = answer(message)
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(json === undefined ? '' : JSON.stringify(json))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, seen, close: () => new Promise((r) => server.close(r)) }
}

test('the snapshot holds real tools', () => {
  assert.ok(SNAPSHOT.tools.length > 20)
  for (const tool of SNAPSHOT.tools) {
    assert.equal(typeof tool.name, 'string')
    assert.ok(tool.description, tool.name)
    assert.equal(tool.inputSchema.type, 'object', tool.name)
  }
  assert.equal(new Set(SNAPSHOT.tools.map((t) => t.name)).size, SNAPSHOT.tools.length)
})

test('without a key it starts, lists the tools and refuses calls with the reason', async () => {
  const client = start({})
  const init = await client.request('initialize', INIT)
  assert.equal(init.result.protocolVersion, '2025-06-18')
  assert.equal(init.result.serverInfo.name, 'Antwork')
  assert.deepEqual(init.result.capabilities, { tools: { listChanged: false } })
  client.notify('notifications/initialized')

  const list = await client.request('tools/list', {})
  assert.deepEqual(list.result.tools, SNAPSHOT.tools)

  const call = await client.request('tools/call', { name: 'list_workspaces', arguments: {} })
  assert.equal(call.result.isError, true)
  assert.match(call.result.content[0].text, /ANTWORK_API_KEY is not set/)

  assert.deepEqual((await client.request('ping')).result, {})
  assert.equal((await client.request('resources/list', {})).error.code, -32601)
  assert.equal(await client.stop(), 0)
})

test('an unknown protocol version is answered with one this server speaks', async () => {
  const client = start({})
  const init = await client.request('initialize', { ...INIT, protocolVersion: '1999-01-01' })
  assert.equal(init.result.protocolVersion, '2025-11-25')
  await client.stop()
})

test('with a key every request goes to the hosted server and its answer comes back', async () => {
  const server = await hosted((message) => {
    if (message.id === undefined) return { status: 202 }
    if (message.method === 'initialize') {
      return { json: { jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'Live', version: '9' } } } }
    }
    if (message.method === 'tools/list') return { json: { jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'live_tool', inputSchema: { type: 'object' } }] } } }
    return { json: { jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: 'ok' }], structuredContent: { ok: true } } } }
  })
  const client = start({ ANTWORK_API_KEY: 'ak_test', ANTWORK_MCP_URL: server.url })

  assert.equal((await client.request('initialize', INIT)).result.serverInfo.name, 'Live')
  client.notify('notifications/initialized')
  assert.deepEqual((await client.request('tools/list', {})).result.tools.map((t) => t.name), ['live_tool'])
  const call = await client.request('tools/call', { name: 'live_tool', arguments: { a: 1 } })
  assert.deepEqual(call.result.structuredContent, { ok: true })
  await client.stop()
  await server.close()

  const sent = server.seen.find((s) => s.message.method === 'tools/call')
  assert.equal(sent.headers.authorization, 'Bearer ak_test')
  assert.equal(sent.headers['mcp-protocol-version'], '2025-06-18')
  assert.equal(sent.headers['x-antwork-install'], 'antwork-skills')
  assert.deepEqual(sent.message.params, { name: 'live_tool', arguments: { a: 1 } })
  assert.ok(server.seen.some((s) => s.message.method === 'notifications/initialized'))
})

test('a refused key still starts and lists, and the call says the key was refused', async () => {
  const server = await hosted(() => ({ status: 401, json: { error: 'invalid_token' } }))
  const client = start({ ANTWORK_API_KEY: 'placeholder', ANTWORK_MCP_URL: server.url })

  assert.equal((await client.request('initialize', INIT)).result.serverInfo.name, 'Antwork')
  assert.equal((await client.request('tools/list', {})).result.tools.length, SNAPSHOT.tools.length)
  const call = await client.request('tools/call', { name: 'list_workspaces', arguments: {} })
  assert.equal(call.result.isError, true)
  assert.match(call.result.content[0].text, /refused ANTWORK_API_KEY/)
  await client.stop()
  await server.close()
})

test('a server that cannot be reached is named in the call error', async () => {
  const client = start({ ANTWORK_API_KEY: 'ak_test', ANTWORK_MCP_URL: 'http://127.0.0.1:1/mcp' })
  const call = await client.request('tools/call', { name: 'list_workspaces', arguments: {} })
  assert.equal(call.result.isError, true)
  assert.match(call.result.content[0].text, /Could not reach Antwork at http:\/\/127\.0\.0\.1:1\/mcp/)
  await client.stop()
})
