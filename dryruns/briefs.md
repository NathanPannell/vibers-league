# VBL practice briefs and twists

Open-ended, the way the real night's prompts will read: a genre, a dimension or a mechanic, with a clear goal and nothing about setting or story. Four builders given the same brief should make four different games. `bin/brief.sh` deals one (brief only) and `bin/twist.sh` reveals its twist at 30:00.

Fixed for every brief: the room plays on their phones from a QR code, on mobile data, up to 50 at once, and a round lasts about a minute. The old, specific briefs are in `briefs-old.md`.

---

## 1. Platformer
**Brief:** "Make a 2D platformer. Get the player from the start to the goal in about a minute."
**Twist (30:00):** "The floor is now the danger and the ceiling is safe: anything that touched the ground before now costs you, and the player has to find a way to stay up."
**Why:** The most familiar genre there is, so the test is whether you can make it yours (look, verb, goal) in 60 minutes and make jumping feel good on a touchscreen.

## 2. Endless Runner
**Brief:** "Make an endless runner. Survive as long as you can; the best run in the room wins."
**Twist (30:00):** "The world now runs backwards: the player stands still and the world rushes at them, or the player runs the other way, so whatever they used to dodge now has to be caught."
**Why:** A one-input loop that tests feel, pacing and a score the room can compare.

## 3. Go 3D
**Brief:** "Make a 3D game. Any genre, any goal, as long as the third dimension matters to how you play."
**Twist (30:00):** "The camera is now locked to one fixed angle the player can't change, and the game still has to be playable and fair."
**Why:** It tests whether you can ship 3D on a phone in an hour, and whether depth is part of the game rather than decoration.

## 4. Underwater
**Brief:** "Make a game built around underwater mechanics: buoyancy, drag, currents or holding your breath."
**Twist (30:00):** "Air is now the hazard and water is safe: the player must stay under, and the surface is what hurts."
**Why:** A mechanic theme rather than a setting: the water has to change how things move, not just colour the background blue.

## 5. On the Beat
**Brief:** "Make a rhythm game. Players score by acting in time with the music."
**Twist (30:00):** "The beat now speeds up or slows down on its own during the round, and players have to keep up."
**Why:** Timing on phones is hard (latency, audio unlock on iOS), and audio is usually the last thing anyone polishes.

## 6. Gravity
**Brief:** "Make a game about gravity. The pull, its direction or its strength should be what the player plays with."
**Twist (30:00):** "Gravity now changes on its own on a timer, and the player can no longer control it; they have to react."
**Why:** A physics mechanic with a hundred readings (orbits, flipping, falling, throwing), so builders should diverge fast.

## 7. Puzzle
**Brief:** "Make a puzzle game a stranger can solve in about a minute. One idea, a few levels that build on it."
**Twist (30:00):** "There is now a move limit, and each move costs a point the player can't get back."
**Why:** It tests teaching a rule without words and designing levels in under an hour.

## 8. The Whole Room
**Brief:** "Make a game for the whole room. Everyone who scans the code plays in the same round at the same time."
**Twist (30:00):** "Every player now wins or loses together: no individual scores, only one shared result for the room."
**Why:** Shared state for 50 phones is the night's biggest technical risk, and the projector is a second screen worth using.

## 9. One Button
**Brief:** "Make a game played with a single button. One input, nothing else."
**Twist (30:00):** "Holding the button now does something different from tapping it, and the game needs both."
**Why:** The tightest constraint there is: all the depth has to come from timing and design.

## 10. Stack It
**Brief:** "Make a game about building something as high, big or tall as you can before it falls."
**Twist (30:00):** "You are now tearing it down: the goal flips to removing pieces without making it collapse."
**Why:** A physics-and-balance loop with obvious tension and an easy score for the room to compare.

## 11. Catch and Collect
**Brief:** "Make a game about collecting things. The more you gather in a minute, the higher you score."
**Twist (30:00):** "Everything you've collected now slows you down or weighs you down, so greed has a cost."
**Why:** The simplest arcade loop, so the work goes into feel, juice and a twist on what's worth grabbing.

## 12. Top-Down
**Brief:** "Make a top-down game. Move around a space and reach a goal before time runs out."
**Twist (30:00):** "The player can now only see a small circle around themselves; the rest of the map is dark."
**Why:** Open on purpose (racer, maze, shooter, stealth, herding), so it tests picking one idea fast and committing.

---

## Patterns a builder should be ready for

- **Pick the idea in five minutes.** An open brief rewards committing to one verb and one goal early; the twist will need room to land.
- **Keep rules as data.** Twists flip one core rule (direction, hazard versus safe, control, scoring, visibility). Keep them in one constants block or rules function so a flip is a small change.
- **Phone first, one minute a round.** Touch controls, portrait screen, readable in ten seconds, works on mobile data.
- **Shared-room briefs need a fallback.** If the shared state fails under 50 players, the game should still play solo.
