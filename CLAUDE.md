# antwork-skills — Claude Code plugin for Antwork

A skill library that routes `/antwork <command>` to specialized skills, each encoding the
correct sequence of Antwork MCP tool calls. Distributed as a Claude plugin (`plugin/`, bundled
`.mcp.json` → `api.antwork.io/mcp`), listed in the Claude Directory from that folder, or via `install.sh`.

This repo is **prompt content, not code**, with one exception: `mcp-server/` (below). The skills have no
dependencies and no test suite; the only builds copy or generate files from `skills/` (`build-plugin.sh`, the
claude.ai ZIP and the Perplexity plugin, below). Correctness means the instructions are accurate about Antwork's MCP tools.

## Layout

- `skills/<name>/SKILL.md` — one directory per skill; `SKILL.md` is the skill.
- `skills/<name>/templates/*.md` — output templates, inside the skill that renders them (since 1.3.0,
  so the skills CLI, which installs one skill folder at a time, carries them). `campaign-brief.md` lives
  in `antwork-campaign` and `antwork-repurpose` points at it there.
- `skills/antwork-audit/agents/*.md` — the 5 read-only audit subagents used by `/antwork audit`. The
  plugin lists them in `plugin/.claude-plugin/plugin.json` `agents`, which replaces the default `agents/` scan;
  add or rename an agent there too.
- `plugin/` — the Claude plugin, the folder the Claude Directory reads (plugin path `plugin`). Its
  `.claude-plugin/plugin.json` and `README.md` are edited there. Its `skills/`, `.mcp.json`, `LICENSE`
  and `.claude-plugin/icon.png` are written by `./build-plugin.sh` (the work is in `build-plugin.mjs`):
  **after any change to `skills/`, `.mcp.json` or `assets/icon.png`, run it and commit `plugin/`**; CI
  (`build-plugin.sh --check`) fails while it is stale. Never edit `plugin/skills/`.
  Since 1.8.0 the plugin is slimmer than the repo, because the Directory's policy check held 1.7.5 with
  "Needs a person's approval": it leaves out `antwork-clip` and `antwork-ship` (they run ffmpeg, a
  transcriber and git on the user's machine; `LOCAL_SKILLS` in `build-plugin.mjs`), its router has no
  row for them, and its `.mcp.json` is only `type` and `url`, without the `X-Antwork-Install` header.
  Nothing in `plugin/` may name those two skills, and a new skill that runs a program goes on that list.
  The build also fails on plugin text the Directory refuses (`pluginTextProblems`, ported from
  polynode-co/meerko): variables (also `{{…}}`, so templates use `[…]`), shell and package manager
  commands, settings and agent file names, hook names, command-line options, bare web addresses and
  links that aren't a plain `[text](target)`.
  It is a separate folder because the Directory refuses repo files in a plugin (this `CLAUDE.md`, scripts,
  other clients' manifests), so nothing but what the plugin loads goes in it. Its one image is the listing
  icon (the Directory refused 1.7.0 with "Images or fonts that can't be checked", so `assets/icon.png`
  holds only the PNG's IHDR, IDAT and IEND chunks; keep it that way). Keep other images and
  `curl … | sh` out of `plugin/`, and `$`-variables out of its agents, which the Directory scan flags.
- `.claude-plugin/marketplace.json` — the self-hosted marketplace; it lists `./plugin`.
- `install.sh` / `uninstall.sh` — non-plugin install path.
- `claude-ai/build.sh` — builds the claude.ai ZIP (one `antwork` skill; every other skill and
  agent becomes a file under `references/`). `.github/workflows/claude-ai-skill.yml` reruns it on
  every push to `main` that touches `skills/` or `claude-ai/` and replaces the asset on the
  `claude-ai-skill` release, whose URL antwork.io links to. Never rename that release or asset.
- `perplexity/build.sh` — generates `perplexity/antwork/`, the Perplexity plugin (`plugin.json`,
  an `mcp.json` with `"type": "http"` and no headers, and a copy of `skills/`). The folder is
  committed, because Perplexity's Import plugin from GitHub takes its URL. **Any change to
  `skills/` or `plugin/.claude-plugin/plugin.json` reruns it and commits the result**, or
  `.github/workflows/perplexity-plugin.yml` fails the PR. On `main` that workflow replaces the
  ZIP on the `perplexity-plugin` release, which antwork.io serves at
  `/downloads/antwork-perplexity-plugin.zip`. Never rename that release or asset, and never edit
  `perplexity/antwork/` by hand.
- `mcp-server/` — a stdio bridge to the hosted server (`index.mjs`, no dependencies), for clients that only start
  a local command and for Glama, whose listing (`glama.ai/mcp/servers/polynode-co/antwork-skills`, claimed through
  `glama.json` at the root) builds it in Docker and lists its tools with no credentials. With `ANTWORK_API_KEY` it
  forwards every request to `api.antwork.io/mcp`; without one it lists the tools from `tools.json` and refuses calls.
  `tools.json` is a copy of the served `tools/list`: **when the server's tools change, rerun
  `mcp-server/refresh-tools.mjs`** (needs an API key), never edit it by hand. Its tests (`node --test
  mcp-server/index.test.mjs`) run in CI (`mcp-server.yml`). Not part of the plugin: nothing under `plugin/` refers to it,
  and a change here needs no plugin version.
- `README.md` — the command table. **It must stay in sync with `skills/`.**

## Changing a skill

Applies to every change, by hand or unattended.

- **Base branch is `main`** — this repo has no `dev` branch. Branch from `main`, PR to `main`.
- Nothing to test; the builds are `./build-plugin.sh` and `perplexity/build.sh` (see Layout): run both
  and commit `plugin/` and `perplexity/antwork/` (CI checks each). Otherwise verification is by
  inspection; say so in the PR body rather than implying automated coverage.
- Raise `version` in `plugin/.claude-plugin/plugin.json` (and the two `.cursor-plugin/` manifests) with every
  change to the plugin: the Directory and existing installs only pick up a new version.
- **Never invent MCP tool names, parameters, or response shapes.** Every tool referenced in
  a skill must exist in the Antwork MCP server. If the issue requires a tool you cannot
  verify against `../antwork.io/agent-service/app/mcp/server.py`, stop and say so rather than
  guessing — a plausible-looking wrong tool name is worse than no change. The server's tools
  change: on 2026-08-24 the stored voice profile went (`prepare_voice_analysis`,
  `save_voice_analysis`, `voiceStale`), on 2026-10-03 eight tools were cut (antwork.io
  #1437), and on 2026-10-16 `whoami`, `get_workspace_settings`, `get_calendar`,
  `schedule_campaign`, `publish_campaign` and `retry_failed_post` were folded into
  `list_workspaces`, `get_post_context`, `list_posts`, `schedule_post` and `publish_post`,
  then `disconnect_social_account` went web-only (#1868), and on 2026-11-02 `create_campaign`
  was folded into `create_post(posts=[...])` (antwork.io #2425; 22 tools remain). `get_engagement_history`
  had been folded into `get_performance` on 2026-10-30, and the skills named it until 1.7.4.
  Each time these skills went on naming tools that no longer existed.
- Facts with a source of truth get checked against it, not memory: character limits live in
  `../antwork.io/src/lib/platforms/common/platform-rules.json`.
- `clawhub/antwork/SKILL.md` is a self-contained copy of the core rules for OpenClaw. It is
  not listed on ClawHub yet (installed by hand, see README). A change to a rule in `skills/` usually needs the same change there.
- Adding or renaming a skill means updating **both** `skills/<name>/SKILL.md` and the command
  table in `README.md`. A PR touching only one is incomplete.
- Adding or removing a skill also means updating the `SKILLS` list in `install.sh` (a removed one
  goes on its retired list there, and stays in `uninstall.sh` so old installs get cleaned up).
  Otherwise never touch `install.sh`, `uninstall.sh`, or `.mcp.json` unless the issue explicitly asks.
- **Single steps belong to the server, not here.** Drafting one post, scheduling, media
  and connections are spelled out in the MCP server's `instructions=` and tool
  descriptions. A skill that restates them only drifts (antwork-poster, -setup, -media and
  -engage were removed in 1.2.0 for that reason). Skills here are for multi-step workflows.
