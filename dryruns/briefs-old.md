# VBL 002 practice briefs and twists (archive: old, specific briefs)

Retired: too specific, every builder made the same game. `bin/brief.sh` deals from `briefs.md` only.

Written as if by the organisers. Sources: "VBL 002 handout.pdf" and "VBL 002 Viber Prep Guide.pdf" only.

What the documents fix about the format: the theme is "a game". The brief is unsealed at 6:00 PM, the build takes 60 minutes, and a twist drops at 30:00 that changes "one core rule". Every game goes live at the 7:00 PM buzzer. The room plays all four games on their phones after scanning a QR code, on their own mobile data (no venue Wi-Fi), with up to 50 people playing at once. They are standing, moving around or gathered by a large projector. The crowd is a mix of AI-forward people, AI-curious people and game lovers. The venue is DCTRL, a vintage-looking loft co-working space in downtown Vancouver, and the date is 12 December. The audience votes on two things, YOU and YOUR CREATION, and the winner takes $500.

---

## 1. One Thumb
**Brief:** "Build a game you play with one thumb and one kind of input: a tap, or a hold, nothing else. A first-time player should get it within ten seconds of scanning the code, and one round should last under a minute."
**Twist (30:00):** "New rule: the input now does the opposite. If tapping made you jump, tapping now makes you fall. Make the reversal readable and fair, not just confusing."
**Why it fits:** The guide makes it the builder's responsibility that people who scan the QR code "understand the rules and can play on their phones without friction" while standing up.

## 2. The Whole Room Is One Player
**Brief:** "Build a game where everyone in the room controls the same thing together. Every phone is a vote or a nudge, and the projector shows what the crowd is doing as one."
**Twist (30:00):** "The room is now split into two teams that pull against each other. Same controls, opposing goals, and the screen has to show who's winning."
**Why it fits:** It tests the guide's warning that serving "up to 50 concurrent users" "could be your single point of failure", and it uses the "large projector screen" the crowd gathers near.

## 3. Rain City Delivery
**Brief:** "Make a short arcade game set in a rainy downtown at night. You're delivering something across the city before it gets soaked, and a run should take about a minute."
**Twist (30:00):** "The rain is no longer the enemy. It's now the resource you need to collect to keep moving. Your hazard just became your fuel."
**Why it fits:** It draws on the handout's Downtown Vancouver skyline and the December date, and gives builders an art direction they could plausibly prep assets for, as the guide allows ("art, characters or sound you made ahead").

## 4. Ninety Seconds of Words
**Brief:** "Build a word game that a stranger can finish in ninety seconds and want to replay. Scores should be comparable across the room."
**Twist (30:00):** "One letter is now banned from every answer, and the game picks which letter at the start of each round."
**Why it fits:** It suits a room of "a few who just love games" alongside AI-curious people, and short, comparable rounds fit the play-all-four-then-vote flow in the handout.

## 5. No Words Allowed
**Brief:** "Your game may not use a single word of on-screen text: no instructions, no labels, no score captions. Players must learn everything from shapes, colour, motion and sound."
**Twist (30:00):** "The game must now also be fully playable with the sound off. Anything you were teaching through audio has to move to the screen."
**Why it fits:** It pushes on the "understand the rules ... without friction" requirement in a loud, standing room, where many phones will be on silent.

## 6. Last One Standing, Async
**Brief:** "Build a survival game where each run is solo, but every run adds to a shared room record. The projector should show the best survivors so far, live."
**Twist (30:00):** "When a player dies, they now leave something in the world that makes the next player's run harder (or easier, your call), so the room's runs start to affect each other."
**Why it fits:** Shared live state over phone networks is exactly the "network needs" risk the guide highlights, and a live board on the projector gives the roaming crowd something to gather around.

## 7. Build the Machine
**Brief:** "Make a small puzzle game where the player places pieces to send something from a start to a goal. Give us at least five levels, and the first one should teach itself."
**Twist (30:00):** "Pieces can no longer be placed by hand. Players now choose what each piece does, and the game places them at random, so the puzzle is about adapting rather than placing."
**Why it fits:** A self-teaching first level answers the guide's rules-on-the-phone requirement, and level design shows "your thought process" in a way the audience can follow and vote on.

## 8. Hot Potato Loft
**Brief:** "Build a party game that gets strangers in the room interacting with each other through their phones. It's a networking event, so make people look up."
**Twist (30:00):** "Players can no longer see their own status. Only other players can see it and tell them."
**Why it fits:** The handout's "come in, network and get settled", the guide's note that the audience "won't be seated" and "will roam around", and the need to win the room's vote.

## 9. Reflex Ladder
**Brief:** "Make a reaction-time game in which each round gets faster, and the score must be fair across very different phones and connections."
**Twist (30:00):** "Speed no longer wins on its own. Each round, players now have to hold back and react only to the right signal, and a false start ends your run."
**Why it fits:** Fairness across "their phone networks" (no venue Wi-Fi) is a real constraint the guide calls out, and timing-sensitive games expose network and latency choices.

## 10. Your AI, Your Opponent
**Brief:** "Build a game where the opponent or game master is driven by an AI you set up, and players should feel it reacting to them. Keep it fast and fun on a phone."
**Twist (30:00):** "The AI is now on the players' side. Same game, but it's their teammate or helper, and something else has to provide the challenge."
**Why it fits:** It speaks to the AI-forward and AI-curious audience and the stated goal to "show them what's possible in 60 minutes". It also stresses the guide's points on keeping "keys in an env file", "plan limits and credits" and rate limits, which matter even more with 50 people hitting an API.

---

## Patterns across briefs a builder should be ready for

- **Phone first, every time.** Every brief has to run in a mobile browser on cellular data and be reached by QR code, with no install and no Wi-Fi. Design for one-handed, standing, short sessions.
- **Teach the rules in seconds without the builder present.** Several briefs (1, 5, 7) are effectively tests of whether a stranger who just scanned the code can play. Expect an onboarding requirement to be explicit or implied.
- **Plan for 50 players at once.** Shared-state briefs (2, 6, 8) are where the guide's "single point of failure" bites. Know in advance how you'd do a shared room state or a live leaderboard, and how you'd fall back to solo play if it fails.
- **The projector is a second screen.** Briefs 2 and 6 assume something worth watching on the big screen. Be ready to ship a separate display or spectator view alongside the phone view.
- **Twists invert a core rule.** Every twist flips one core thing: input meaning, hazard versus resource, enemy versus ally, solo versus team, or what the player is allowed to see. Keep rules as data or config (one constants file, one rules function) so a flip is a small change, not a rewrite.
- **Fairness and latency matter for scored games.** Reaction, word and survival briefs need scores the room can compare. Decide in advance whether timing is measured on the device or on the server.
- **AI or API calls are a cost and rate-limit risk under load.** If a brief invites live AI (10), have keys in env, know your limits, and have a cached or offline fallback so the game still plays at 7:00 PM.
- **Bring a modular kit, not a finished game.** Prepared code, art and sound must "fit the brief we unseal", so reusable pieces (input handling, scoring, QR-friendly deploy, a leaderboard, an onboarding overlay) beat a pre-built game. Declare what you brought before the clock starts.
