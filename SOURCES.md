# Sources and limits

The nerdy bits: where the physics, technique and movement come from, and what is simplified.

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

Both players are fictional. They were made from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s body mesh, skeleton and system assets (skins, tee, trousers, shoes, hair, eyes), all released under CC0 1.0 (see `lib/MAKEHUMAN-LICENSE.txt`). `tools/build_people.py` shapes the bodies, cuts the trousers into shorts, paints the kit and removes makers' marks.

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
- The weight shift, the small step into each stroke, the recovery and the slight difference between one swing and the next are tuned by eye, not measured.
- Clothes bend with the body. They are not simulated as loose cloth.
- One type of rubber is modelled. Shot difficulty and scoring are tuned for teaching, not measured from players.
- The ball is drawn larger than life so you can see it.

