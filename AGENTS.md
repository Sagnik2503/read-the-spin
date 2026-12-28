# Read the Spin: notes for coding agents

A 3D table tennis trainer that teaches players to read spin. Plain HTML, CSS and JavaScript with a vendored Three.js (r160). No build step, no package manager, no dependencies to install.

## Commands

- Run: open `index.html`, or `python3 -m http.server` and go to `http://localhost:8000`.
- Test: `node tests/run.js` (about 20 seconds). It stops at the first failure. There is no filter flag and no linter.

The tests cover only `physics`, `data`, `coach` and `motion`. Check changes to any other file in a browser, with the console open. `#learn`, `#practice`, `#match` and `#moves` in the URL open each section directly.

## Architecture

Every file in `js/` is an IIFE that adds one object to the global `TT`. They are classic scripts, not modules, so the order in `index.html` matters: each file reads the ones before it as it loads.

| File | Global | Job |
| --- | --- | --- |
| `physics.js` | `TT.phys` | Flight, bounce, net, racket contact, and the solvers that work backwards from a target |
| `data.js` | `TT.data` | Shots, serves, footwork, lessons (`levels`) and their text |
| `coach.js` | `TT.coach` | Builds incoming balls, resolves and rates shots, explains mistakes, plays the opponent |
| `motion.js` | `TT.motion` | Strokes and serves as joint angles, plus the solver that puts the racket on the ball |
| `people.js` | `TT.people` | Packed player models (3.8 MB of base64), built by `tools/build_people.py` |
| `hand.js`, `body.js` | `TT.hand`, `TT.body` | Finger grips; fitting the models to the skeleton |
| `scene.js` | `TT.scene` | Three.js hall, players, cameras |
| `game.js` | `TT.game` | Game state, phases, main loop, saving |
| `review.js` | `TT.review` | "Review players" screen: each movement and a rally, made with the game's own clips |
| `ui.js` | `TT.ui` | HTML panels, input, startup |

Things that span files:

- **Node-safe core.** `physics`, `data`, `coach` and `motion` run in Node for the tests. Keep `window`, the DOM and Three.js out of them.
- **Clips.** `game.js` puts flights, strokes and moves on one timeline, and `scene.js` draws the clip as a function of time `T`. Replays and scrubbing depend on this, so don't add per-frame state that can't be recomputed from `T`.
- **Real contact.** Spin and speed come out of a simulated racket contact, and the visible swing uses that same contact. Don't fake a result or an animation separately; learners read the spin from the swing.
- **Diagnosis by simulation.** The coach finds what went wrong by replaying the shot with one mistake fixed at a time.
- **UI actions.** Buttons carry `data-a` (action) and `data-v` (value). One click listener in `ui.js` looks them up in the action table `A`.

## Units and directions

- Metres, seconds, radians in the physics. `x` is right, `y` is up, `z` points towards the player, who stands at `+z` and hits towards `-z`.
- A ball state is `[x, y, z, vx, vy, vz, wx, wy, wz]`. `P.flip` turns it round to the other player's view.
- Spin in `data.js` and ball specs is in turns per second: `top > 0` is topspin, `side > 0` curves to the receiver's right. Convert with `P.spinVec` or `P.C.RPS`.
- Poses in `motion.js` use centimetres and degrees.
- Motion is worked out for a right-hander and mirrored for a left-hander. `hand` is `1` or `-1`. Lesson text should say "racket side" or "playing side" where left and right would be wrong for a left-hander.

## Adding content

- **Shot:** add it to `shots` and to `plain` in `data.js` (loading crashes without the `plain` entry), then check `kindOf` in `motion.js` picks a sensible stroke.
- **Serve:** add it to `serves` and `steps` in `data.js`, and to `SERVE` in `motion.js`. Without the last one it silently uses the pendulum motion.
- **Lesson:** add it to `levels` in `data.js`. Each chapter introduces one new decision.

The tests loop over all shots, serves and lessons, so new ones are checked automatically. A shot built for something other than topspin also needs an entry in `against` in `tests/run.js`.

## Conventions

- Match the existing style: dense code, long lines, short names, and a comment at the top of each file saying what it is for. Don't reformat code you aren't changing.
- Text for players is short, plain and free of jargon.
- Don't edit `js/people.js` or `lib/three.min.js` by hand, and avoid printing them: both are huge.
- Progress is saved in `localStorage` under `read-the-spin-v1`. Keep existing `id`s and the saved shape working, or players lose their progress.
- If you change a physics constant, a technique or a movement, update `SOURCES.md`. Be honest there about what is measured and what is tuned by eye.
- Keep the licence files in `lib/`.
