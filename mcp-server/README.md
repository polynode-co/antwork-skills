# Antwork over stdio

Antwork's MCP server is hosted at `https://api.antwork.io/mcp` and signs you in through your browser. If your client
can add a remote server, use that: there is nothing to install and no key to keep. See the
[main README](../README.md#connect).

This folder is for the clients that can only start a local command. `index.mjs` speaks MCP on stdin and stdout and
sends every request on to the hosted server, with an Antwork API key as the bearer token. It has no tools of its own
and no dependencies; it needs Node.js 20 or later.

## Run it

1. In Antwork, open **Settings > Developer** and create an API key. Give it the scopes you want the assistant to
   have: `read`, `write`, `publish` (to schedule or publish) and `media`.
2. Clone this repository and point your client at the file:

```json
{
  "mcpServers": {
    "antwork": {
      "command": "node",
      "args": ["/path/to/antwork-skills/mcp-server/index.mjs"],
      "env": { "ANTWORK_API_KEY": "ak_..." }
    }
  }
}
```

| Variable | Required | What it is |
|---|---|---|
| `ANTWORK_API_KEY` | To call tools | An Antwork API key (`ak_...`). Sent only to the server below, as the bearer token. |
| `ANTWORK_MCP_URL` | No | The MCP endpoint. Defaults to `https://api.antwork.io/mcp`; set it for a self-hosted Antwork. |

## Without a key

The server still starts and lists Antwork's tools, and every tool call answers that `ANTWORK_API_KEY` is missing and
where to create one. The same happens when Antwork refuses the key: the tools are listed and the call says the key was
refused. This is what lets a directory such as Glama build and inspect the server without an account.

That list comes from `tools.json`, a copy of the name, description and schemas of each tool exactly as the hosted
server serves them (its `source` field says when and how it was taken). With a key, the list comes from the hosted
server and `tools.json` is not used.

## When the server's tools change

```bash
ANTWORK_API_KEY=ak_... node mcp-server/refresh-tools.mjs   # rewrites tools.json from the live server
node --test mcp-server/index.test.mjs
```

Never edit `tools.json` by hand.
