# Read the Spin

A 3D table tennis trainer that runs in the browser. It teaches you to read the spin on a ball and choose the right shot.

Each ball works the same way:

1. **Watch** the other player's racket in slow motion.
2. **Read** the spin. The ball freezes and you pick one of three cards.
3. **Play** a shot, and later choose your footwork and timing too.
4. **See** the replay, with your ball next to the better one, and one sentence on why.

## Run it

Open `index.html` in a browser. If your browser blocks local files, run `python3 -m http.server` in this folder and open `http://localhost:8000`.

To put it online with GitHub Pages: upload the folder to a repository, then choose **Settings > Pages > Deploy from a branch > main**.

There is no build step. Three.js is included in `lib/`. The Lexend font loads from Google Fonts; without a connection the system font is used.

## What is in it

- **Learn**: 19 lessons, each adding one new idea: spin, timing, footwork, sidespin, contact, serves, pressure, full games.
- **Practice**: return any ball you like, or build one. Practise your own serves and see what comes back.
- **Contact lab** (in Practice): choose where the racket touches the ball, which way it brushes, how fast, how thin, and with which part of the blade. The physics decides what comes out. Eight goals, from a heavy short backspin serve to a dead serve with the same swing.
- **Match**: first to 5 points against four strengths of opponent, paused or live.
- **Movement**: two realistic players. Rally strokes follow joint angles measured on a real player, fingers close round the handle, and eyes follow the ball. After you answer, the film winds back so you see the whole stroke you chose.
- **Moves**: 20 shots, 8 serves and 7 footwork patterns, animated, with stages you can freeze, **Contact**, **Hand** and **Feet** views, dials for the contact point, and numbered footprints. **Body right now** shows hip, chest, elbow and wrist angles, how fast each joint is moving, and racket speed.

A small second picture follows the racket hand whenever the hand is what matters.

Keys: `1` to `6` pick a card, `Space` hits or continues, `R` watches again. Drag to look around. Click the far side of the table to aim.

## Files

| File | Job |
| --- | --- |
| `js/physics.js` | Ball flight, bounce, racket contact |
| `js/data.js` | Shots, serves, footwork and lessons |
| `js/coach.js` | Rates shots, explains mistakes, plays the opponent |
| `js/motion.js` | How the body moves: measured strokes, serves, and the solver that makes racket and ball meet |
| `js/people.js` | The two people: shape, bones and pictures, packed (1.3 MB) |
| `js/hand.js` | Grips: bends each finger until it touches the racket |
| `js/body.js` | Lays the people's bones along the moving skeleton |
| `js/scene.js` | 3D hall, players, animation, cameras |
| `js/game.js` | Flow of a ball, a lesson and a match |
| `js/ui.js` | Cards, panels and labels |
| `tests/run.js` | Physics, coaching and movement checks: `node tests/run.js` |

## Where the physics comes from

- Air drag and spin curve, and the table bounce that loses energy with speed: [Conti et al. 2026](https://arxiv.org/html/2606.28805), measured from 277 matches.
- Racket rebound that softens with impact speed: [Gossard et al. 2026](https://arxiv.org/html/2604.11349).
- Cross-check of flight constants: [TT3D](https://arxiv.org/html/2504.10035).

- Every serve is one real brush: the falling ball gets both its speed and its spin from a single racket contact, limited by rubber friction. That gives about 45 to 55 turns/s, close to the 46 (men) and 39 (women) averages measured by [Yoshida et al.](https://lida.sport-iat.de/twm/Record/4031190?lng=en) at a World Championships, where the range was 14 to 63.
- The blade swings round the wrist, so the tip is faster than the part by the handle: [Larry Hodges on contact point](https://www.tabletenniscoaching.com/node/3393).

## Where the serve technique comes from

- Contact on the blade for backspin, sidespin and topspin: [PingSkills](https://pingskills.com/table-tennis-forum/contact-points-for-various-serves)

- Pendulum: [Greg's Table Tennis Pages](https://gregsttpages.com/?p=2300)
- Reverse pendulum: [PingSkills](https://www.pingskills.com/tutorials/types-of-table-tennis-serves/reverse-pendulum-serve), [JOOLA](https://joola.com/blogs/updates/3-simple-steps-for-learning-the-reverse-pendulum-serve-by-matt-hetherington)
- Tomahawk: [Expert Table Tennis](https://www.experttabletennis.com/tomahawk-serve/)
- Forehand and backhand backspin: [Human Kinetics](https://us.humankinetics.com/blogs/excerpt/techniques-for-mastering-table-tennis-backspin-serve)
- Reading spin at contact: [Larry Hodges](https://tabletenniscoaching.com/node/3266)
- Toss and open palm: [Laws of Table Tennis](https://tabletennisengland.co.uk/content/uploads/2024/07/Laws-2023-24-July-24.pdf)

## Where the people come from

The players are `Sports_Male_02` and `Sports_Male_03` from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, copyright Microsoft (see `lib/ROCKETBOX-LICENSE.txt`). Their football kit was repainted in club colours, logos were removed, and the long socks were shortened.

## Where the grip and stance come from

- Shakehand grip: [Expert Table Tennis](https://www.experttabletennis.com/table-tennis-grip)
- Ready position: [Expert Table Tennis](https://www.experttabletennis.com/table-tennis-stance-and-ready-position/)
- Footwork order and stance width: [Table Tennis Teacher](https://tabletennisteacher.com/footwork/), [Butterfly on the step-around](https://butterflyonline.com/step-around-footwork)
- Loosened fingers for pendulum serves: [PingSkills](https://pingskills.com/table-tennis-forum/pendulum-serve-grips)

## Where the movement comes from

- Body first, then shoulder, elbow and wrist: [topspin forehand modelling study](https://www.researchgate.net/publication/370285928_Biomechanics_of_Topspin_Forehand_Loop_in_Table_Tennis_An_Application_of_OpenSim_Musculoskeletal_Modelling) and [Topspin11 on the forehand loop](https://topspin11.com/techniques/forehand-loop/) (a coaching site; it also gives 25 to 35 degrees of wrist lay-back).
- Rally strokes: joint angles averaged from the motion capture behind [Wang et al. 2024, Strategy and Skill Learning for Physics-based Table Tennis Animation](https://jiashunwang.github.io/PhysicsPingPong/). It records one left-handed player, mirrored here. Only rounded averages are included, not the recordings. The repository states no licence, so check with the authors before any commercial use.
- Serve joint angles (elbow near 100 degrees, forearm turned 64 to 94 degrees, short wrist action): [Bankosz et al. 2025](https://www.mdpi.com/2076-3417/15/1/470), 15 male players, forehand sidespin-backspin serves.
- Raised elbow and hanging forearm in the pendulum: [Pingpong King](https://www.pingpong-king.com/blog/pendulum-serve-in-table-tennis), [PingSkills](https://www.pingskills.com/table-tennis-forum/pendulum-serve).
- Rally grip: [Greg's Table Tennis Pages](https://gregsttpages.com/?p=835), [Expert Table Tennis](https://www.experttabletennis.com/table-tennis-grip), [PingSkills on the fingers](https://pingskills.com/tutorials/improving-your-strokes/the-role-of-the-fingers-in-the-shakehand-grip).

These were read as search summaries or web pages, not as full papers.

## Limits

- The rally strokes come from one player, so they show one good style, not the only one. A solver bends each stroke a little so the racket meets the ball exactly.
- No serve was motion-captured. The pendulum follows published angles; the other serves combine those with coaching descriptions and are tuned by eye. The pendulum turns the forearm to the end of its range.
- Footwork order comes from coaching guides. Split step timing and the exact blade spot for each rally shot are set by eye.
- In live play the ball is hit about 0.12 seconds after the key, the time a forward swing takes.
- The hook, shovel and fast serve animations, and the fade loop, reverse flick, sidespin push and sidespin block, are the author's interpretation. No coaching source was checked for their details.
- One type of rubber is modelled. Shot difficulty and scoring are tuned for teaching, not measured from players.
- The ball is drawn larger than life so you can see it.

## Licence

MIT. See `LICENSE`. Three.js has its own MIT licence in `lib/three.LICENSE.txt`, and the player models have theirs in `lib/ROCKETBOX-LICENSE.txt`.
