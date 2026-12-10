# Vibers League kit

Practice playbook for Vibers League VBL 002 (games, 60-minute solo build, judged on a public URL at 60:00).

- `RUNBOOK.md`: the step-by-step process for the day, refined after each dry run.
- `dryruns/`: one log per dry run (timings, kinks, fixes).
- `bin/ship.sh`: commit, deploy to Vercel prod, wait until it is verified live (~7 s).
- `.claude/launch.json`: local static server for the built-in browser (`game` serves `../game` on port 5173).

Dry-run game repos live outside this repo in `../dryruns/<name>/`, each a fresh GitHub repo + Vercel project, the way it will be on the day. They are throwaway practice and get deleted before the episode: the rules ban any repo or deployment made before the bell.
