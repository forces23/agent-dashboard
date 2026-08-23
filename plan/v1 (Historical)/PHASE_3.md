# Phase 3 — Voice in ("talk to it") — **attempted, reverted, on hold**

> Status: **not shipped.** The code was written, then removed on 2026-08-09. Nothing about voice
> remains in the app. This file exists so the blocker isn't rediscovered from scratch.

## What happened

Built browser dictation — one mic button, `webkitSpeechRecognition`, transcript into the chat
box. It typecheck-passed, built, and was wired into both composers. In the browser it failed with
**`network`**, and the feature was pulled.

## Why it failed — the part worth remembering

`network` from the Web Speech API doesn't mean a connectivity problem. **Chromium browsers that
aren't Google Chrome ship without access to Google's speech endpoint**, so recognition fails
immediately no matter how the code is written:

- Brave [deliberately disables it](https://github.com/brave/brave-browser/issues/2802).
- Electron and other embedded Chromium builds [throw `network` under every circumstance](https://groups.google.com/a/chromium.org/g/chromium-dev/c/RBZXqc0Zvmc).
- Arc and similar re-skinned Chromium builds are in the same position.

**The Web Speech API is therefore not a portable foundation.** It works in real Google Chrome and
in Safari, and nowhere else worth relying on. That's a property of the browser, not of the code —
no implementation detail fixes it.

A second lesson from the same attempt: the first cut had a `VOICE_PROVIDER` seam, a status route,
a provider-agnostic hook, a panel section and on-device negotiation — 309 lines for one button.
That complexity caused its *other* bug (`language-not-supported`, from requesting on-device
recognition that wasn't installed). **Build the seam when there's a second thing to hide behind
it.**

## The two ways forward, when this is revisited

1. **Use Chrome or Safari.** Zero code; the deleted implementation worked there. Free, words
   appear live while speaking, but dictation only exists in those browsers.
2. **Server-side Whisper** — record with `MediaRecorder`, POST the clip to a small Next route,
   transcribe via OpenRouter's existing endpoint, put the text in the composer. Works in *every*
   browser, needs no new key (`OPENROUTER_API_KEY` already covers it), and is more accurate.
   Costs roughly half a cent per minute of speech, and the text appears after you stop rather
   than as you speak.

   ```
   POST https://openrouter.ai/api/v1/audio/transcriptions
   { "model": "openai/whisper-1", "input_audio": { "data": "<base64>", "format": "webm" } }
   → { "text": "…", "usage": { "seconds": 9.2, "cost": 0.000508 } }
   ```

Option 2 is the recommendation if voice returns: it removes the browser dependency permanently,
which is the actual problem.

## Unrelated, but observed

Notion pops up "Start AI Meeting Note" whenever **any** app takes the microphone. It isn't caused
by this feature and would reappear with any approach; it's switched off in Notion's AI
meeting-notes settings.

## Removal record

Deleted: `components/VoiceInput.tsx`, `lib/voice.ts`, `app/api/voice/route.ts`,
`components/useSpeech.ts`, the `.voice-live` CSS, the capabilities-panel Voice section, and the
mounts in `SessionView.tsx` / `ClaudeChat.tsx`. Both composers are back to their pre-Phase-3
shape; `package.json` was never touched.
