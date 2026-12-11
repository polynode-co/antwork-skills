# Antwork: plan, draft, schedule and publish social posts from Claude

Antwork connects Claude to your social accounts. Claude drafts each post in the voice of the account it's for, read from that account's own recent posts. It schedules or publishes them to **LinkedIn (personal profile or company page), X, Instagram, Facebook Pages, Threads, TikTok, YouTube, Pinterest, Bluesky, Mastodon, Discord, Telegram, Slack and Google Business Profile**. Claude is asked to send a post only after you approve it; the section **What Claude can change** below says which tools act in public and what that approval does and does not guarantee.

This plugin bundles the Antwork connector (its MCP server) with skills for the multi-step workflows. The connector alone handles single steps: drafting one post, scheduling, publishing, media and connecting accounts. The skills cover the work that takes several steps and some judgment.

Antwork is open source (AGPL). The source, documentation, support, privacy policy and terms are linked from the plugin's listing.

## Get started

Add Antwork from the plugin directory of your Claude app.

1. Once the plugin is added, connect Antwork when Claude asks (or from the plugin's **Connectors** tab). You sign in to Antwork in your browser with Google or an email link. There is no API key to create or paste.
2. Ask Claude to connect a social account. It gives you a link for each network.
3. Try `/antwork audit` to see where you stand, then `/antwork ideas` or `/antwork calendar` for what to post next.

The free plan covers 2 social accounts and 10 posts a month, with no card. Paid plans start at 19 US dollars a month.

## Commands

You don't have to type a command: describe what you want ("plan next week", "how did last month do?") and the `antwork` router picks the skill.

| Command | What it does |
|---|---|
| `/antwork voice [account]` | Read an account's voice from its real posts, or capture one from samples. |
| `/antwork calendar <theme>` | Plan a content calendar around what's already scheduled, then schedule the batch. |
| `/antwork repurpose <source>` | Turn one piece (a blog post, newsletter, transcript) into a native version per platform. |
| `/antwork clip <video>` | Cut one long video into captioned vertical clips on your machine, each drafted for YouTube Shorts, TikTok, Instagram Reels and Facebook. Needs Claude working on your computer (Claude Code or Cowork). |
| `/antwork campaign <goal>` | Sequence a multi-post campaign or launch week. |
| `/antwork ideas [topic]` | Hooks and angles grounded in what already performed for the account. |
| `/antwork viral <niche or @creator>` | Study what went viral in a niche or for a creator, name the patterns, and write variations in your voice. |
| `/antwork analytics [range]` | Pull performance and engagement and write a report with what to do next. |
| `/antwork audit` | A full social-presence audit with a 0–100 Social Health Score. |
| `/antwork ship` | Turn the current repo's commits, merged PRs or a release into build-in-public posts. Needs Claude working on your computer. |

## What Claude can change

The connector has 23 tools. Nine only read (workspaces, accounts, posts, media, metrics, comments). The others write, and these act outside a draft:

| What happens | Tools |
|---|---|
| A post goes live in public on a social network | `publish_post` (at once), `schedule_post` (at the time set, with no further prompt), `update_post` when it schedules a post or sets it to repeat or to the evergreen queue |
| A live post changes | `update_post` (the text of a published post, on the networks that allow edits) |
| A post is deleted | `delete_post`: from Antwork, and from the networks too when asked to |
| A public reply is posted on a comment, or a comment is hidden | `reply_to_comment` |
| Media is stored, attached, detached or deleted | `add_media`, `attach_media`, `delete_media` (the library entry goes; the stored file is not erased by that call) |
| A workspace is created or changed | `create_workspace`, `update_workspace` (name, website, logo, time zone, posting rules), `set_default_workspace` |
| Posts are made on a schedule | `manage_routine` creates, changes, pauses, deletes and starts Autopilot routines |
| A message reaches the Antwork team | `report_issue`, with the session's earlier Antwork tool calls attached |

`create_post` only saves drafts in Antwork. Connecting a social account is your own step: `get_connection_urls` returns a link per network, and the account is connected when you open the link and sign in there. No tool disconnects an account, invites or removes a teammate, changes a role, takes a payment or changes your plan; those happen in the Antwork web app.

**Approval.** A post starts as a draft. The connector asks Claude to schedule or publish a post only after you approved it, and these skills stop for your yes on a plan before they create anything; a calendar or campaign plan you approve is the go-ahead to schedule its posts. The tools that send are marked so your Claude app can ask you to confirm each call, depending on your settings. That is how Claude is asked to behave, not a lock: Antwork's server cannot see your approval. Three things send without a fresh yes each time, once you set them up: an Autopilot routine in schedule or publish mode (draft mode only drafts), a post set to repeat or to the evergreen queue, and a first comment saved on a post. For a lock, turn on approvals in the workspace (Agency plan): every send then waits for a person's yes in Antwork, which no tool can give.

## The audit's agents

Where subagents are available (Claude Code, Cowork), `/antwork audit` runs five read-only agents in parallel: performance (30%), voice consistency (20%), cadence and timing (20%), content quality (20%), and platform coverage and growth (10%). In a chat, the same five dimensions run one after another. The weighted result is the Social Health Score.

## What the plugin runs and sends

The plugin is skills, five audit agents and one MCP server entry. It has no hooks, no scripts that start on their own, no bundled programs, and it adds no software.

- **One MCP server, Antwork's own.** Claude signs in to it with OAuth; the plugin holds no API key or token. What goes through it is what Claude sends when you use it: the text, media and times of the posts it drafts, schedules or publishes, comment replies, workspace and routine settings, and reads of your workspaces, connected accounts, posts, comments and their metrics. In Claude Code, each request also carries the header `X-Antwork-Install: antwork-skills`, which tells Antwork the connection came from this plugin rather than one added by hand. Antwork records it as the install source in its own product analytics and uses it for nothing else. What Antwork stores, and for how long, is in its privacy policy.
- **Local work a skill asks Claude to do**, only where Claude works on your computer. It shows in your session and follows your permission settings, like anything else Claude runs there:
  - `/antwork ship` reads the current repo's git history (commits, tags and change sizes) and, when a GitHub connector or the GitHub client is at hand, its merged pull requests and releases. It writes nothing to the repo.
  - `/antwork clip` cuts and captions the video on your machine with the ffmpeg you already have. It transcribes with a local speech-to-text model (a Whisper build) if you have one. The skill adds no software: if a tool is missing it tells you and stops, or goes on without captions. It works on a video file you already have and fetches none. The full video stays on your machine, with no cloud transcription; only the clips you approve are uploaded, to Antwork.
  - Attaching a local file to a post (a clip, a screenshot) is one HTTP PUT of that file to the one-time upload address that the connector's `add_media` tool returns, on Antwork's own server.
- **Nothing else.** The skills send no data to any other service.

## Help

Documentation, support, the privacy policy, the terms and the source repository are linked from the plugin's listing.

## License

MIT
