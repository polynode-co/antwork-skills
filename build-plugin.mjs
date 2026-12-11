#!/usr/bin/env node
// Builds plugin/, the Claude plugin folder that the Claude Directory reads and
// that .claude-plugin/marketplace.json installs. Run through ./build-plugin.sh.
// Node's standard library only: this repo has no dependencies.
//
// The Directory scans everything in the plugin folder and refuses repo files
// such as CLAUDE.md, scripts and other clients' manifests. So the plugin gets
// its own folder, and only the files it loads go in it. skills/ at the root
// stays the one source, because Cursor, Codex, the skills CLI, install.sh and
// the claude.ai build all read it there.
//
// Written here, never edited by hand:
//   plugin/skills/                  <- skills/, without LOCAL_SKILLS, and the
//                                      router without their rows
//   plugin/.mcp.json                <- .mcp.json, with only type and url
//   plugin/LICENSE                  <- LICENSE
//   plugin/.claude-plugin/icon.png  <- assets/icon.png
// Edited by hand: plugin/.claude-plugin/plugin.json and plugin/README.md.
//
//   ./build-plugin.sh          rewrite the copied files, then check the folder
//   ./build-plugin.sh --check  fail if they differ from the sources, or if the
//                              folder breaks a Directory rule (CI)
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(ROOT, "plugin");

// Skills that have Claude run programs on the user's machine (ffmpeg, a local
// Whisper build, git). The Directory's policy check holds a plugin that does
// that for a person's approval (it refused 1.7.5), so the Directory plugin
// leaves them out. They stay in skills/ for every other way this repo ships:
// install.sh, the skills CLI, Cursor, Codex and the claude.ai package.
const LOCAL_SKILLS = ["antwork-clip", "antwork-ship"];
// What the router's description says about them. The build fails if a phrase is
// gone from skills/antwork/SKILL.md, so a reworded router can't leave one behind.
const LOCAL_ROUTER_PHRASES = [
  "posting about what they shipped from a git repo, cutting one long video into captioned vertical Shorts, ",
];
/** The plugin must not name a skill it doesn't carry, as a skill or as a command. */
const NAMES_LOCAL_SKILL = /antwork[- ](?:clip|ship)\b/i;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

/** Every file under the folder, relative to it, sorted. */
const filesIn = (dir, prefix = "") =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .flatMap((d) => (d.isDirectory() ? filesIn(join(dir, d.name), `${prefix}${d.name}/`) : [`${prefix}${d.name}`]))
        .sort()
    : [];

/** The router as the plugin carries it: no row and no phrase for a skill that was left out. */
function pluginRouter(text) {
  for (const phrase of LOCAL_ROUTER_PHRASES) {
    if (!text.includes(phrase)) fail(`skills/antwork/SKILL.md no longer says "${phrase}": update LOCAL_ROUTER_PHRASES in build-plugin.mjs`);
    text = text.replace(phrase, "");
  }
  return text
    .split("\n")
    .filter((line) => !LOCAL_SKILLS.some((name) => line.includes(`\`${name}\``)))
    .join("\n");
}

function buildInto(out) {
  rmSync(join(out, "skills"), { recursive: true, force: true });
  mkdirSync(join(out, ".claude-plugin"), { recursive: true });
  cpSync(join(ROOT, "skills"), join(out, "skills"), {
    recursive: true,
    filter: (src) => !/(?:^|[\\/])(?:\.DS_Store|Thumbs\.db)$/.test(src),
  });
  for (const name of LOCAL_SKILLS) rmSync(join(out, "skills", name), { recursive: true, force: true });
  const router = join(out, "skills", "antwork", "SKILL.md");
  writeFileSync(router, pluginRouter(readFileSync(router, "utf8")));

  // Only the server's type and address. A fixed header (the repo's own
  // .mcp.json sends X-Antwork-Install) reads to the Directory as sending data.
  const servers = JSON.parse(readFileSync(join(ROOT, ".mcp.json"), "utf8")).mcpServers;
  const mcpServers = Object.fromEntries(Object.entries(servers).map(([name, s]) => [name, { type: s.type, url: s.url }]));
  writeFileSync(join(out, ".mcp.json"), `${JSON.stringify({ mcpServers }, null, 2)}\n`);

  cpSync(join(ROOT, "LICENSE"), join(out, "LICENSE"));
  cpSync(join(ROOT, "assets", "icon.png"), join(out, ".claude-plugin", "icon.png"));
}

/** The files this script writes, as they are in a built folder. */
const GENERATED = (dir) => [...filesIn(join(dir, "skills")).map((p) => `skills/${p}`), ".mcp.json", "LICENSE", ".claude-plugin/icon.png"];
const HAND_EDITED = [".claude-plugin/plugin.json", "README.md"];

// ── The Directory's rule on plugin text ───────────────────────────────────────
// Ported from pluginTextProblems in polynode-co/meerko scripts/plugin-files.mts,
// whose plugin passes the Directory's policy check. Refused in every file,
// README included: shell and download commands, package manager names,
// variables, settings, credential and agent file names, hook names,
// command-line options, character codes, code that looks like an address and
// any link that isn't a plain [text](target). Web addresses and emails may stay
// only as plain links in the top-level README or license, and in link fields
// such as homepage or url in plugin.json and .mcp.json.
//
// Three of Meerko's patterns are left out, because this plugin is made of what
// they refuse: "a slash command" (every skill here is reached as a command of
// the router), "a step that starts another agent" (the audit runs five
// subagents, which plugin.json lists) and "a code block" (the output templates
// are fenced). Add them back if the Directory flags one.
const ADDRESS_FILES = new Set(["README.md", "CHANGELOG.md", "LICENSE"]);
const isLinkField = (key) => key === "homepage" || key === "repository" || /url$/i.test(key);
const PLAIN_LINK = /\[([^\][\n]+)\]\((?:https:\/\/|mailto:)[^\s()<>"]+\)/g;

const ADDRESS_PATTERNS = [
  ["a web address", /\b(?:https?|mailto|ftp):|\bwww\./i],
  ["an email address", /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  ["a domain", /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ai|app|co|com|dev|es|eu|io|me|net|org|sh|so|xyz)\b/i],
];

const FORBIDDEN_IN_PLUGIN_TEXT = [
  ["a variable", /\$\{?[A-Za-z_][\w.]*|\{\{[^}]*\}\}|%[A-Z_]+%|\buser_config\./],
  ["a shell or package manager command", /\b(?:npm|npx|pnpm|yarn|bunx|pipx?|brew|curl|wget|sudo|git clone|claude (?:mcp|plugin))\b/i],
  ["a settings or credential file name", /(?:^|[^\w])\.(?:env|mcp\.json|npmrc|netrc)\b|\b[\w.-]+\.(?:json|ya?ml|toml|ini|pem|env|key)\b|\bcredentials\b/i],
  ["an agent file name", /\b(?:CLAUDE|AGENTS|GEMINI|SKILL)\.md\b|\.cursorrules\b|copilot-instructions/i],
  ["a hook name", /\b(?:SessionStart|SessionEnd|PreToolUse|PostToolUse\w*|UserPromptSubmit|SubagentStart|SubagentStop|PreCompact|PermissionRequest)\b/],
  ["a command-line option", /(?:^|[\s(`"'])--[a-z][\w-]*/im],
  ["a character code", /&#?[a-z0-9]+;/i],
  ["code that looks like an address", /\b(?:window|document|globalThis|location|navigator|process)\.[a-z]\w*/],
  ["a link that isn't a plain [text](target)", /<(?:https?:|mailto:|a\s)|\]\[|^\s*\[[^\]]+\]:\s|\]\([^)]*\s"[^"]*"\)/im],
  ["an MCP server id", /\bplugin:[\w-]+:[\w-]+/],
];

/** Every string in a JSON value that isn't a link field, with its path. */
const jsonTexts = (value, path = "") =>
  typeof value === "string"
    ? [[path, value]]
    : Array.isArray(value)
      ? value.flatMap((v, i) => jsonTexts(v, `${path}[${i}]`))
      : value && typeof value === "object"
        ? Object.entries(value).flatMap(([k, v]) => (isLinkField(k) ? [] : jsonTexts(v, path ? `${path}.${k}` : k)))
        : [];

/** Where a plugin's text breaks the Directory's rule on commands and web addresses: one line per match. */
function pluginTextProblems(files) {
  const problems = [];
  for (const f of files) {
    if (/\.(?:png|jpe?g|gif|webp|ico)$/i.test(f.path)) continue;
    const content = f.content.toString();
    const texts = f.path.endsWith(".json") ? jsonTexts(JSON.parse(content)) : [["", content]];
    for (const [where, text] of texts) {
      const check = (t, patterns) => {
        for (const [what, pattern] of patterns) {
          const m = t.match(pattern);
          if (m) problems.push(`${f.path}${where ? ` (${where})` : ""} has ${what}: "${m[0].trim()}"`);
        }
      };
      check(text, FORBIDDEN_IN_PLUGIN_TEXT);
      // An address file keeps its plain links; the rest of its text, like every other file, holds no address.
      check(ADDRESS_FILES.has(f.path) ? text.replace(PLAIN_LINK, "$1") : text, ADDRESS_PATTERNS);
    }
  }
  return problems;
}

/** The size the Directory asks of the icon: a square PNG, 512 to 2,048 px a side, under 2 MB. */
function iconProblems(png) {
  if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47 || png.toString("latin1", 12, 16) !== "IHDR") return ["icon.png isn't a PNG"];
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  return [
    ...(w !== h ? [`icon.png is ${w}x${h}, not square`] : []),
    ...(w < 512 || w > 2048 ? [`icon.png is ${w} px a side, outside 512 to 2,048`] : []),
    ...(png.length >= 2_000_000 ? [`icon.png is ${png.length} bytes, 2 MB or more`] : []),
  ];
}

/** What the Directory would refuse in the plugin folder as it is on disk. */
function directoryProblems(dir) {
  const files = filesIn(dir).map((path) => ({ path, content: readFileSync(join(dir, path)) }));
  const text = (path) => files.find((f) => f.path === path)?.content.toString() ?? "";
  const manifest = JSON.parse(text(".claude-plugin/plugin.json") || "{}");
  const mcp = JSON.parse(text(".mcp.json") || "{}").mcpServers ?? {};
  const icon = files.find((f) => f.path === ".claude-plugin/icon.png");
  return [
    ...(!/^\d+\.\d+\.\d+$/.test(manifest.version ?? "") ? [`plugin.json's version "${manifest.version}" isn't MAJOR.MINOR.PATCH`] : []),
    ...(manifest.icon !== "./.claude-plugin/icon.png" ? ["plugin.json's icon isn't ./.claude-plugin/icon.png"] : []),
    ...(icon ? iconProblems(icon.content) : [".claude-plugin/icon.png is missing"]),
    ...(manifest.agents ?? []).filter((a) => !files.some((f) => `./${f.path}` === a)).map((a) => `plugin.json lists the agent ${a}, which isn't in the folder`),
    ...Object.entries(mcp).flatMap(([name, s]) => [
      ...(Object.keys(s).sort().join() !== "type,url" ? [`.mcp.json's ${name} server has more than a type and a url`] : []),
      ...(!String(s.url).startsWith("https://") ? [`.mcp.json's ${name} server isn't https://`] : []),
    ]),
    ...files
      .filter((f) => !/\.png$/i.test(f.path) && NAMES_LOCAL_SKILL.test(f.content.toString()))
      .map((f) => `${f.path} names a skill the plugin doesn't carry: "${f.content.toString().match(NAMES_LOCAL_SKILL)[0]}"`),
    ...pluginTextProblems(files),
  ];
}

function failOnDirectoryProblems() {
  const problems = directoryProblems(PLUGIN);
  if (problems.length) fail(`plugin/ breaks the Claude Directory's rules:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
}

if (process.argv.includes("--check")) {
  const stage = mkdtempSync(join(tmpdir(), "antwork-plugin-"));
  const stale = [];
  try {
    buildInto(stage);
    const expected = GENERATED(stage);
    for (const p of expected) {
      if (!existsSync(join(PLUGIN, p)) || !readFileSync(join(stage, p)).equals(readFileSync(join(PLUGIN, p)))) stale.push(`plugin/${p} differs from its source`);
    }
    for (const p of filesIn(PLUGIN)) if (!expected.includes(p) && !HAND_EDITED.includes(p)) stale.push(`plugin/${p} isn't a file of the plugin`);
    for (const p of HAND_EDITED) if (!existsSync(join(PLUGIN, p))) stale.push(`plugin/${p} is missing`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  if (stale.length) fail(`${stale.map((s) => `  - ${s}`).join("\n")}\nplugin/ is stale: run ./build-plugin.sh and commit the result`);
  failOnDirectoryProblems();
  console.log("plugin/ is up to date");
} else {
  buildInto(PLUGIN);
  failOnDirectoryProblems();
  console.log("built plugin/");
}
