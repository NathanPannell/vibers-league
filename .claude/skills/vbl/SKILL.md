---
name: vbl
description: Run a Vibers League 60-minute solo game build (episode or dry run) - rules that disqualify, the bell-to-60:00 timeline, the one-command bootstrap, the ~7 s ship loop, local testing in the built-in browser, the stranger checklist, the twist and freeze protocol, and the optional feature packs (online multiplayer, global leaderboard). Use when the user says "VBL", "Vibers League", "dry run", "the bell", "start the build", or starts a timed game build from the vibers-league kit.
---

# Vibers League build

Kit repo: `C:\repo\vibers-league-workspace\vibers-league` (this skill, `bin/`, `templates/`, `RUNBOOK.md`, `dryruns/`). The game is built in `C:\repo\vibers-league-workspace\game` (dry runs: `..\dryruns\<slug>`). The game folder has its own `AGENTS.md` (copied from the template): read it; it overrides the global workflow (hackathon mode).

## Rules that disqualify (vibersleague.com/rules, section 8 and 13)

- **Nothing for the competition may exist before the bell:** no repository, hosting project, **database** or deployment. Create every one of them on camera after the bell. Signing in to accounts beforehand is fine.
- Templates and libraries must be public before the date the vibers are named, and disclosed. Personal agent configuration (this skill, CLAUDE.md, saved prompts, MCP servers) is allowed, disclosed, handed over at the dress rehearsal, then frozen: what is used on the night must match.
- No collaborators. Disclose every AI tool, account and plan tier before the clock starts.
- At 60:00: no new prompt, no new push. It must work at a public URL for a stranger, with no login wall and no narration.

## Timeline

| Clock | Do |
|---|---|
| 00:00 | `date` (note it). Pick the game in one sentence that fits the brief. |
| 00:01 | `bin/new-game.sh <slug>` → repo, Vercel project, analytics, share image, verified live URL (~45 s). |
| 00:02–05 | Replace the `GAME` section and `THEME` with the real core mechanic. Test locally, ship. |
| 05–30 | Depth that survives any twist: a second mechanic, juice, difficulty curve tuned by playing, one feature pack if it fits the brief. Ship every ~10 min. |
| 30:00 | Twist card. Re-read it, write it as a comment at the top of `index.html`, build the smallest version that clearly satisfies it, put it on the title screen, ship. |
| 30–55 | Make the twist good, then polish. |
| 55:00 | Freeze. Final ship. Check prod: fresh load, a full round, phone size, console errors. |
| 60:00 | Stop. |

## Commands

```bash
bin/new-game.sh vbl-<name>                    # from the kit folder; creates ../game
cd ../game && ../vibers-league/bin/ship.sh "msg"   # every change: syntax check, commit, deploy, wait for live, background push
```

Local test server: `preview_start` with name `game` (kit `.claude/launch.json`, `python -m http.server 5173` on `../game`).

## Feature packs

Read `packs/README.md` before using one: what each needs at the bell, how long it takes, and what can fail. Never create a pack's backend before the bell.

- Built into the template: share card and juice (`hitstop`, `flash`, `squash`, `music`): [packs/06-07-share-and-juice.md](packs/06-07-share-and-juice.md).
- Online 1v1 by link: `../vibers-league/bin/add-pack.sh online` from the game folder, nothing to create: [packs/01-online.md](packs/01-online.md). The GAME section must use `rng()` for shared randomness and skip `p.remote` players.
- Global leaderboard: `../vibers-league/bin/pack-leaderboard.sh` from the game folder, creates the Neon database after the bell (15 s): [packs/03-leaderboard.md](packs/03-leaderboard.md).

## After

Write `dryruns/NN.md` (timeline, kinks, ideas) for dry runs. Deleting practice repos and projects is irreversible: ask the user first.
