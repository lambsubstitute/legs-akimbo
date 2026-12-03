# Legs Akimbo (ragdoll running proof of concept)

A silly run for Daniel: move two thighs and two calves by hand, try to cover 100 m, mostly fall over.

## Run it

    python3 -m http.server 8813 -d ragdoll-poc     # from the project folder
    cd ragdoll-poc && npm test                     # physics tests, Node only, no installs

Then open http://localhost:8813/.

## Controls

| Key | Does |
|---|---|
| Q / W | Q: right thigh forward, left back. W: the other way |
| O / P | O: right calf bends, left straightens. P: the other way |
| R | Restart (any time) |

On a phone, use the four buttons (several at once works). After a fall, tap the track to restart.
The clock starts on the first press. It is a fall when the head, torso or hands touch the track. Knees are allowed.

Hint: Q with O, then W with P, a bit over half a second each, letting go briefly between.

## Names and high scores

Type a name to start. The Scores button shows the top ten and lets someone else play.
Each name keeps its best run. Scores stay in that browser and are not shared between devices.

## Files

- `scores.js`: high score rules (localStorage keys `legs-akimbo-scores` and `legs-akimbo-name`). Tests in `test/scores.test.js`.

- `sim.js`: physics and rules. No DOM, no randomness, fixed 1/60 s tick. Difficulty numbers are in `TUNE`.
- `main.js`: input, loop, screens, best distance (localStorage key `legs-akimbo-best`).
- `draw.js`: all the art.
- `test/sim.test.js`: tests. `test/search.js`: looks for good rhythms (`node test/search.js 60 1 upright`).

## Known limits

- A hidden helping hand twists the torso upright (up to 120 Nm). Without it, it is much harder. See `balanceMax`.
- The runner's body parts do not collide with each other.
- Same input gives the same run on the same browser. Other browsers round differently, and tiny
  differences grow: the test rhythm finishes 100 m in Node 23 but fell at 69.5 m in the Browser pane
  (best of five such rhythms there: 79.9 m).
  If a new Node version breaks the 100 m test, run the search again for a fresh rhythm.
- Not tried on a real phone or by a real person. No sound. Needs a keyboard or a touch screen.
