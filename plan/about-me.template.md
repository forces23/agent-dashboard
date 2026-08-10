# About-me template — fill this in, hand it back

This becomes `<VAULT_PATH>/profile/about-me.md`, which `profileContext()` injects into **every**
message the assistant sees. It is the difference between a generic chatbot and something that
knows you.

**Keep it short — 30–40 lines.** It costs tokens on every single turn, so it holds only durable
facts that change how *any* answer should be written. Long-form material (project details,
decisions, notes) belongs in normal vault folders, where `search_brain` fetches it on demand.
Always-on = small. Everything else = the brain.

Delete any line you don't want to answer. Blank is better than filler — an invented fact here
distorts every reply.

---

```markdown
---
name:                    # what it should call you
location:                # "Austin, Texas" — also what weather uses when you don't name a city
timezone:                # e.g. America/Chicago — for "tomorrow", "this evening", scheduling
units:                   # fahrenheit | celsius
---

# About me

**Who I am.** One or two lines. Role, what you spend your days on.
A

**What I'm building.** The projects that come up often, one line each. Just names and a phrase —
detail lives in the vault.

**Tools I live in.** e.g. macOS, iPhone, Notion, Google Calendar, Gmail, VS Code, homelab.
Tells it which ecosystem an answer should assume.

**How I want answers.**
- Length/tone you prefer.
- What annoys you. (For example: over-engineering — build the simple thing first.)
- Whether you want it to challenge you or just execute.
- How it should handle uncertainty.

**Routines worth knowing.** Anything recurring it should be aware of — work hours, gym, weekly
review, standing commitments. Only what affects its answers.

**Ongoing goals.** A few lines on what "a better me" means to you right now, since a later phase
builds a coach on top of this.
```

---

### Fill-in notes

- **`location`** is the one field with a direct mechanical effect today: ask "what's the weather?"
  with no city and it uses this. If you leave it blank, the app detects your city from your IP
  instead — set it if you use a VPN, or if you want it fixed to home while you travel.
- **`timezone`** and **`units`** are read the same way and will be used as more phases land.
- Write the prose as instructions to a new assistant, not as a bio. "I prefer X" beats "I am a
  person who likes X".
- This is a normal vault note, so you can link to others with `[[wikilinks]]` and the brain will
  follow them.
