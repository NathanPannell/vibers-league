# Vibers League kit

Practice playbook for Vibers League VBL 002 (games, 60-minute solo build, judged on a public URL at 60:00).

## Start a build (two chats)

Open two Claude Code chats in this folder, both in the same permission mode, and paste one line into each:

1. **Primary (gameplay, you drive):** "You're the VBL primary for ../game. Name this chat "VBL primary". Here's the brief: …"
2. **Orchestrator (art and audio):** "You're the VBL orchestrator for ../game. Name this chat "VBL orchestrator"."

They find each other by name and exchange a sentence or two. The details are in `RUNBOOK.md`, "Two-chat mode", the `vbl` skill (primary) and the `vbl-orchestrator` skill.

## What's here

- `RUNBOOK.md`: the step-by-step process for the day, refined after each dry run.
- `bin/smoke.mjs`: headless Chrome check of a game (local folder or `--url`): boots, plays a round, fails on any page error, takes phone-size screenshots.
- `bin/publish.sh`: the orchestrator's safe asset publish (atomic swap, smoke test, rollback).
- `bin/og.mjs`: the WhatsApp and iMessage share card (real screenshot ≤ 300 KB plus meta tags) and `--check` for prod.
- `bin/track.mjs`: the action timeline per game (`timeline.tsv`): ships, deploy steps, prompts, publishes; `report` prints the stats.
- `examples/rats-a-la-carte/`: dry run 03's game, the art and animation quality bar (`.claude/skills/vbl-orchestrator/reference/`).
- `dryruns/`: one log per dry run (timings, kinks, fixes).
- `bin/ship.sh`: commit, deploy to Vercel prod, wait until it is verified live (~7 s).
- `.claude/launch.json`: local static server for the built-in browser (`game` serves `../game` on port 5173).

Dry-run game repos live outside this repo in `../dryruns/<name>/`, each a fresh GitHub repo + Vercel project, the way it will be on the day. They are throwaway practice and get deleted before the episode: the rules ban any repo or deployment made before the bell.
