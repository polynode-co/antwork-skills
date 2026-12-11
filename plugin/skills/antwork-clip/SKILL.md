---
name: antwork-clip
description: Use when the user wants to turn one long video (an episode, stream, podcast, webinar or their own footage) into several short vertical clips with burned-in captions and post each one to YouTube Shorts, TikTok, Instagram Reels and Facebook through Antwork. Trigger on "/antwork clip", "clip this video", "cut this into Shorts", "make Reels/TikToks from this episode", "find the best moments in this stream", "turn my podcast into shorts", or a long video file plus a request to post pieces of it. Cuts on the user's machine with the video tools already installed there (ffmpeg and, if present, a local Whisper transcriber); plans the clips for approval before cutting, then drafts one post per clip with a version per network.
---

# Clip: one long video into captioned vertical Shorts

The cutting runs on the user's machine. The judgment is the job: finding the few moments that stand on their own and grab in the first two seconds, then writing each network's copy in that account's voice. Run the steps in order and stop where they say stop.

This needs an agent that works on the user's computer with the video file in reach (Claude Code, Cowork, Codex, Cursor). In a chat without that, say this workflow needs a local coding agent; the user can still cut clips themselves and add each one at a draft's `mediaUrl`.

## Arguments

`/antwork clip <video file>`, and the user may add, in plain words:

- **How many clips.** Not said: propose 3 to 5, fewer if the video doesn't have them.
- **How long.** A range in seconds. Not said: 15 to 60.
- **Which networks.** Not said: the connected YouTube, TikTok, Instagram and Facebook accounts, confirmed in step 6.

## 1. Check the tools

Check once which of these the machine already has, and tell the user what you found:

- **ffmpeg, with its companion ffprobe (required).** Missing: ask the user to add it with their system's package manager, and stop. This skill adds no software itself.
- **Caption burning.** ffmpeg needs its subtitles filter, which comes with builds that include libass; some default builds leave it out. Without it, tell the user and offer to cut without captions.
- **A local transcriber (optional), whichever is present:** whisper.cpp (with one of its model files), faster-whisper, openai-whisper, or another local Whisper build that gives word timestamps.

  None present: go on without captions, with the user naming the moments by timestamp, or wait while the user adds a transcriber themselves. A model's first run can fetch large weights; ask before starting one.

**The video never leaves the machine** until the user's own finished clips go to Antwork in step 7. No cloud transcription, and nothing sent to any other service.

## 2. Get the source

- **A local file:** use it in place; never modify it.
- **A link instead of a file:** this skill works on a file the user already has. Ask for the file. Clip only video the user owns or has the rights to repost; the rights are the user's responsibility.

Work in a folder named `antwork-clips` under the current folder, with one subfolder per source, and tell the user the path. Read the source once with ffprobe: duration, width, height, frame rate, and whether it has an audio stream.

## 3. Transcribe, with word timestamps

Extract the audio with ffmpeg as mono 16 kHz 16-bit PCM WAV, the format the Whisper family expects. Transcribe it with the transcriber you found, in the video's spoken language, asking for **word-level timestamps** and JSON output (each of the three tools has a setting for both).

Normalize the result to one JSON file of words, a flat list in which each entry has `start` and `end` in seconds of the source and the `word` itself. Read the transcript as sentences (join words, break on punctuation) with their start times.

## 4. Pick the moments, then stop for approval

Look for moments that work for someone who never saw the rest of the video:

- **Self-contained:** a full thought, story, answer or reaction. No "as I said earlier", no setup that lives outside the clip.
- **A hook in the first 2 seconds:** start on the strongest line (a claim, a number, a question, a reaction, the punchline's setup), not on "so" or "um" or a greeting. Cut the warm-up.
- **A payoff at the end:** end on the line that lands, not mid-sentence. Let the last word finish (about 0.3 s after it).
- **Inside the length range** (default 15 to 60 s; a Short is at most 3 minutes, and nothing here gets close).
- Snap both ends to word boundaries from the words file, with about 0.15 s of air before the first word.

Prefer moments with energy (laughter, a strong opinion, a surprise) and spread them across the video rather than taking three from one stretch. Skip anything that looks private: names, addresses, screens with data.

**Show the plan and wait.** One row per clip:

| # | Start - end (length) | Hook (first words) | Why it stands alone | Framing |
|---|---|---|---|---|

Framing is where the 9:16 crop sits (step 5): centre by default. Say which networks each clip goes to and that captions will be burned in. No cutting before the user approves, edits or drops rows.

## 5. Cut each clip to 9:16

**Framing.** Pull one still frame from the middle of each approved clip and look at it. Default is a centre crop; if the speaker or the action is off-centre, move the crop sideways toward them and say so. The user can choose instead:

- **crop** (default): fills the phone, cuts the sides. Right for one speaker or one subject.
- **pad**: the whole frame on black bars, only when the user asks for it (two people far apart, a screen recording). Never a blurred copy of the video behind it: a landscape video shrunk onto a vertical frame reads as a repost.
- An already vertical source just scales to 1080x1920.

**Captions.** For each clip, write one subtitle file in the ASS format from the words file:

- Times relative to the clip's start. Only the words inside the clip.
- Script resolution 1080 by 1920, so sizes and margins are in output pixels.
- One style: Arial, bold, size 84, white text with a 6-pixel black outline and no shadow, bottom-centre aligned, side margins 90 and a vertical margin of 620, which keeps the captions above the bottom of the frame where the apps put their own buttons and caption.
- 2 to 4 words per line. Start a new line after 4 words, after about 18 characters, or after a word that ends in a full stop, question mark, exclamation mark or comma.
- Each line shows from its first word until the next line starts, and no longer than half a second after its own last word or past the clip's end.
- Replace any brace characters in the words with parentheses; ASS reads braces as formatting.

Check a line or two against the audio; fix misheard names by hand in the subtitle file.

**Render** each clip with ffmpeg, re-encoding so the cut is frame-accurate:

- Picture: scale the source to cover 1080x1920 and crop to exactly that (for pad, scale to fit inside it and pad with black), square pixels, then burn the clip's subtitle file in with the subtitles filter. Without captions, leave that filter out.
- Video: H.264, 4:2:0 pixel format, a constant quality around CRF 20.
- Audio: AAC at 160 kbps, 48 kHz, loudness normalized to about -14 LUFS.
- Container: MP4 with the fast-start flag, so it plays while loading.
- Name the outputs by clip number, in the work folder.

Check each output with ffprobe: it must say H.264 and AAC, 1080x1920, and the planned length. A source under 1080p will look soft once cropped; say so rather than hiding it. Show the user one frame of the first finished clip (captions and framing) before rendering the rest.

## 6. Accounts and voice

1. `list_social_accounts` for the connected accounts. If none, `get_connection_urls` and stop. Confirm one account per network (with several on one network, the user picks).
2. `get_post_context(account_ids=[...])` once for all of them. Each account's `recentPosts` are its voice (caption length, hashtags, emoji, calls to action); `performance.topPosts`, when present, show which hooks worked there. Never reuse one account's voice for another. No history means the user gives a tone or a sample.

Write per clip, per network, each within its limit:

- **YouTube:** a title in `platform_options.title` (at most 100 characters; without it YouTube gets the first 100 characters of the text), a short description as `text`, and `hashtags`, which on YouTube become the video's tags. A vertical clip of 3 minutes or less is a Short on its own. Set `privacyStatus` only if the user names one.
- **TikTok:** a short caption (limit 2,200) that adds to the hook rather than repeating the captions, hashtags as the account uses them.
- **Instagram:** a Reel caption (limit 2,200) with the hook up front. A video post is a Reel; `postToGrid` puts it on the profile grid too, only if the user wants it.
- **Facebook:** a Page post in that account's voice; a short vertical Page video is shown as a Reel.

Credit the source when it isn't the user's own show. Show all the copy with the clips before anything is created; editing text in chat is cheaper than editing drafts.

## 7. Draft each clip and attach it

For each approved clip, in order:

1. `create_post(posts=[{account_id, text, hashtags?, platform_options?}, ...])`, one entry per network, each with its own copy. The versions are one post and return `postIds`. A draft for TikTok or YouTube says `mediaRequired` until step 2 runs; that is expected.
2. `add_media(upload={"mime_type": "video/mp4", "byte_size": <bytes>}, attach_to_post_ids=[<that clip's postIds>])`. One ticket per file, asked for right before its upload: the `uploadUrl` lasts 10 minutes.
3. Send that clip's file to the `uploadUrl` in one HTTP PUT request, the file's bytes as the request body. The response is the result: `attached`, `notAttached` with reasons, and `publishBlockers`. Anything in `notAttached` or `publishBlockers` goes to the user as is.

Never attach one clip's file to another clip's posts. Nothing is scheduled or live yet.

## 8. Publish, schedule or keep as drafts

Offer the three choices once for the whole set, then do what the user picked:

- **TikTok settings are the user's.** A TikTok post carries `settingsRequired.tiktokChoices` (privacy, comments, duet, stitch, commercial content). Ask each one with no defaults; never pick them. The user may say the same answers apply to every clip. Send them as `tiktok_settings` with `userConsented: true`, keyed by post id for several posts. If the result offers `lastUsed`, ask once whether to reuse it: a yes is `{"useLast": true, "userConsented": true}`.
- **Schedule:** a clip series reads best spread out, one clip per slot. `schedule_post(post_ids=[...], scheduled_for="next_slot")` gives each post its account's next free slot in turn, or `schedule_post(schedules=[{post_id, scheduled_for}, ...])` sets each time (up to 25). Each account has a daily cap (`dailyPostCap` in `get_post_context`); plan under it.
- **Publish now:** `publish_post(post_ids=[...])`, at most 10 per call. A `pending` answer means one `get_post` after `checkAfterSeconds`, not polling.
- **Keep as drafts:** give each post's `editUrl`.

Report what actually happened, one line per clip and network, with live URLs when published. Never say "posted" when only drafts exist. Leave the clips in the work folder and say where.

## Guardrails

- **Plan before cutting.** No clip is rendered, uploaded or drafted before the user approves the plan in step 4.
- **Local only.** The source and its audio stay on the machine; only the user's approved clips go to Antwork.
- **Rights are the user's.** Clip only what they own or may repost, and credit sources they don't own.
- **No invented quotes.** Copy and titles describe what is said in the clip; a title never promises what the clip doesn't show.
