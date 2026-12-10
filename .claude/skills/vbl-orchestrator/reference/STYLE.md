# Quality bar (from dry run 03, "Rats à la Carte", which the user liked)

The pictures in this folder are the bar. The user's own words on them: "the rat looks pretty good, and the chef also looks really fun with the very exaggerated animations". Use the same approach on any brief: the material can change (clay, felt, jelly, paper…), the quality can't.

| Shot | What it shows |
|---|---|
| `rats-variants.jpg` | 10 rat colours, top camera. Each variant is distinct at about 40 px. |
| `chef-actions-sheet.jpg` | 11 chef actions: idle, knife up and hit, cackle, win, lose, cheer, warn, smack, toss up, toss. |
| `chef-face-closeup.jpg`, `chef-smack.jpg` | Face detail, and the anticipation and impact of a strike. |
| `cats-game-camera.jpg`, `cats-faces.jpg` | 3 cat variants and their prowl, crouch, pounce, stunned and hiss states. |
| `ingame-phone.jpg` | The whole board on a 390x844 phone: everything readable. |
| `home-screen.jpg`, `gameover-phone.png` | 3D title scene with the hero; the game-over receipt. |

## Models

- **One consistent material across every model.** The board, props and characters all match; a mix of styles looked worse than any single one.
- **Each character is one mesh:** merged parts with vertex colours, one draw call, ≤ 5k triangles. Parts are animated in the shader or by bone-like groups.
- **Silhouette first.** Read it from the game's camera, usually high and top-down, not from a nice front view. Big heads, big eyes with whites and catchlights, ears and tails that show from above.
- **Variants:** `build(W3, k)` gives distinct colour and pattern variants plus one small shape difference each (notched ear, tufts, bushy tail).
- **Faces carry the acting:** brows, lids, pupils that shrink or blow wide, mouth shapes.

## Animation (what made the chef fun)

- **Anticipation, then snap, then recoil.** Wind up far: lean back 0.3+ rad, tool high, brows down. On the hit frame, snap 85% of the way at once. Then spring the rest with a recoil, a body squash and a short hold (~0.4 s).
- **Exaggerate everything by 1.5× more than feels right.** It reads at phone size; subtle doesn't.
- **Secondary motion:** hat flops, moustache bounces, tails stream at speed, ears turn, fur puffs.
- **Idle life:** blinks, ear flicks, a look toward the action, breathing. Never a frozen pose.
- **Personality beats:** a cackle after a hit, a facepalm on a loss, a fist pump on a win, a smug slow blink.
- **The board must read:** a crouch has a butt wiggle visible from above; a pounce stretches the body ~40% long.

## Audio

- **Long-form music:** ≥ 2 minutes before it repeats, with sections that rise and fall (intro, A, B, a quiet break, a key change). A 3-second loop or one held note per bar reads as "da da horn, da da horn" and the user hates it.
- **Mild under play, full band at the climax.** During play, use intensity ≤ 0.35: melody played quietly, arpeggios, light percussion. Bring in the full band only for the last 15 s.
- **Duck under speech:** about -9 dB plus a dip at 1.3 kHz whenever a voice talks.
- **Sfx are small:** frequent events (pickups, steps) get a soft sine ping, never a fanfare. The fanfare is for winning only. Sfx at ~40% on phones; they read as "too loud and aggressive" otherwise.
- **Voice:** each line finishes before the next starts. Keep only the newest pending line, never cancel one mid-sentence.

## UI

- **Two fonts total:** one display font (Fraunces in the reference) and one text font (Nunito). No system-ui leftovers, in the canvas HUD too.
- **Little text.** One how-to line, big buttons, the hero in 3D on the title screen. "Too much text" and "too white" were both rejected.
- **Warm, dark, lit scenes** beat flat pale backgrounds.
- **Everything the user asked for must be visible at 375x812.** A leaderboard hidden on phones counts as missing.
