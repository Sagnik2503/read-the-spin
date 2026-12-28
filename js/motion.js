/* How the players move. A pose is a list of joint angles, and everything here is worked out for a right-hander;
   the scene mirrors a left-hander. No drawing code, so it can be tested in Node.

   Rally strokes start from joint angles measured on a real player: averages over repeated strokes, lined up on contact,
   taken from the motion capture behind Wang et al., "Strategy and Skill Learning for Physics-based Table Tennis Animation" (2024).
   Serves start from the joint angles published by Bankosz et al. (2025) and from coaching descriptions. See README.
   A solver then changes each pose as little as possible so that the racket meets the ball at the right place, angle and speed. */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {}), DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (k) => { k = clamp(k, 0, 1); return k * k * k * (10 + k * (6 * k - 15)); }, mix = (a, b, k) => a + (b - a) * k;

  // ---- small matrix kit: 3x3, row by row ----
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8], a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8], a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]];
  const app = (m, x, y, z, o) => [m[0] * x + m[1] * y + m[2] * z + (o ? o[0] : 0), m[3] * x + m[4] * y + m[5] * z + (o ? o[1] : 0), m[6] * x + m[7] * y + m[8] * z + (o ? o[2] : 0)];
  const RX = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [1, 0, 0, 0, c, -s, 0, s, c]; }, RY = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [c, 0, s, 0, 1, 0, -s, 0, c]; }, RZ = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  // Rotation about the horizontal axis (x, 0, z), whose length is the angle in degrees.
  const RV = (x, z) => { const a = Math.hypot(x, z); if (a < 1e-6) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const c = Math.cos(a * DEG), s = Math.sin(a * DEG), t = 1 - c; x /= a; z /= a; return [t * x * x + c, -s * z, t * x * z, s * z, c, -s * x, t * x * z, s * x, t * z * z + c]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  /* The pose, in centimetres and degrees. Hips sideways, back and height; turn of hips and chest; lean forward and to the racket side;
     racket arm: upper arm forward, sideways and turned inwards, elbow bend, forearm turned palm-down, wrist bent to the palm, wrist to the thumb side;
     then the same seven for the free arm. An arm hanging straight with the thumb forward is all zeros. */
  const I = { hx: 0, hz: 1, hy: 2, py: 3, cy: 4, lf: 5, lx: 6, flex: 7, abd: 8, rot: 9, elb: 10, pro: 11, wfl: 12, dev: 13, free: 14 }, NQ = 21;
  // How freely each joint gives way when the solver has to adjust a pose, and how far a healthy joint goes.
  const GIVE = [9, 9, 6, 12, 14, 9, 9, 22, 20, 22, 20, 24, 15, 10, 25, 25, 25, 25, 25, 15, 12];
  const LIMIT = [[-60, 60], [-60, 60], [60, 97], [-130, 75], [-140, 90], [-25, 50], [-35, 40], [-50, 150], [-25, 125], [-75, 85], [8, 142], [-96, 80], [-62, 62], [-38, 24], [-40, 130], [-15, 110], [-60, 85], [8, 142], [-88, 80], [-62, 62], [-38, 24]];
// Bone lengths in metres, those of the people in js/people.js. "tall" fits hip heights measured on a longer-legged player to these legs.
  const BONE = { tall: 0.9275, hip: 0.0884, thigh: 0.3989, shin: 0.3967, upper: 0.2858, fore: 0.271, spine: [[0.1203, 0.0016], [0.153, 0.0069], [0.0764, 0.0055], [0.0764, 0.0056]], shoulder: [0.2, 0.107, -0.025], neck: [0.1996, -0.0075], head: [0.0662, -0.0203], ankle: [0.082, 0.13] };

  /* How the racket sits in the hand. The handle crosses the palm at a slant, so the blade points up from the forearm by "tilt" degrees.
     "wrist" is the wrist joint in the racket's own frame: -z tip, +y forehand rubber, +x upper edge. */
  const GRIP = { shake: { tilt: 36, wrist: [0.06, -0.03, 0.178] }, serve: { tilt: 42, wrist: [0.054, -0.047, 0.158] } };
  const gripAt = (k) => ({ tilt: mix(GRIP.shake.tilt, GRIP.serve.tilt, k), wrist: GRIP.shake.wrist.map((v, i) => mix(v, GRIP.serve.wrist[i], k)) });
  const gripRot = (g) => { const c = Math.cos(g.tilt * DEG), s = Math.sin(g.tilt * DEG); return [0, -1, 0, s, 0, c, -c, 0, s]; }; // columns: the racket's axes in the hand's frame

  function arm(T, C, q, k, s) {
    const lift = Math.max(0, Math.hypot(q[k], q[k + 1]) - 55) * 0.0004, S = app(T, BONE.shoulder[0] * s, BONE.shoulder[1] + lift, BONE.shoulder[2], C); // the shoulder blade rises with a high arm
    const U0 = mul(T, RV(q[k], q[k + 1] * s)), U = mul(U0, RY(q[k + 2] * s)), E = app(U, 0, -BONE.upper, 0, S), F = mul(U, RX(q[k + 3])), W = app(F, 0, -BONE.fore, 0, E), H = mul(mul(mul(F, RY(q[k + 4] * s)), RX(q[k + 6])), RZ(-q[k + 5] * s));
    return { S, U0, U, E, F, W, H };
  }
  function trunk(q) {
    const hip = [q[0] / 100, (q[2] / 100) * BONE.tall, q[1] / 100], P = mul(RV(-q[5] * 0.55, -q[6] * 0.55), RY(q[3])), spine = [[hip, P]]; let o = hip, T = P;
    BONE.spine.forEach((b, i) => { o = app(T, 0, b[0], b[1], o); const k = (i + 1) / 4; T = mul(RV(-q[5] * mix(0.55, 1, k), -q[6] * mix(0.55, 1, k)), RY(mix(q[3], q[4], k))); spine.push([o, T]); });
    return { hip, P, spine, C: o, T };
  }
  // Racket position and axes for a hand.
  function racket(a, g) { const R = mul(a.H, gripRot(g)); return { R, c: app(R, -g.wrist[0], -g.wrist[1], -g.wrist[2], a.W) }; }
  function fk(q, g) { const t = trunk(q), a = arm(t.T, t.C, q, 7, 1); return Object.assign(t, { racketArm: a, bat: racket(a, g) }); }

  // ---- solver ----
  function linsolve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b; }
  /* Find the pose closest to "like" that makes every entry of want(q) zero. Joints listed in "ix" may move; "give" says how willingly.
     Each step is a damped Gauss-Newton step; joints feel a rising resistance as they reach their limits. */
  function solve(like, ix, want, o) {
    o = o || {}; const q = (o.start || like).slice(), n = ix.length, give = o.give || GIVE, e = 0.05;
    const cost = (p) => { const r = want(p); let c = 0; for (const v of r) c += v * v; for (const i of ix) { const a = (p[i] - like[i]) / give[i], b = Math.max(0, p[i] - LIMIT[i][1], LIMIT[i][0] - p[i]) / 1.5; c += a * a + b * b; } return [c, r]; };
    let [c0, r0] = cost(q), damp = 1e-3; for (let it = 0; it < (o.steps || 40); it++) {
      const J = ix.map((i) => { const v = q[i]; q[i] = v + e; const r = want(q); q[i] = v; return r.map((x, k) => (x - r0[k]) / e); }), A = [], b = [];
      for (let i = 0; i < n; i++) { A.push([]); for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < r0.length; k++) s += J[i][k] * J[j][k]; A[i].push(s); } let s = 0; for (let k = 0; k < r0.length; k++) s -= J[i][k] * r0[k]; const id = ix[i], over = Math.max(0, q[id] - LIMIT[id][1]) - Math.max(0, LIMIT[id][0] - q[id]); A[i][i] += 1 / give[id] ** 2 + (over ? 1 / 2.25 : 0); s += (like[id] - q[id]) / give[id] ** 2 - over / 2.25; b.push(s); }
      let done = true; for (let t = 0; t < 7; t++) { const d = linsolve(A.map((r, i) => r.map((v, j) => (i === j ? v * (1 + damp) + 1e-9 : v))), b.slice()), big = Math.max(1, Math.max(...d.map(Math.abs)) / 22), p = q.slice(); d.forEach((v, i) => (p[ix[i]] += v / big)); const [c1, r1] = cost(p); if (c1 < c0 - 1e-9) { done = c0 - c1 < 1e-5 * c0 && c0 - c1 < 1e-4; for (const i of ix) q[i] = p[i]; c0 = c1; r0 = r1; damp = Math.max(1e-6, damp * 0.3); break; } damp *= 8; }
      if (done) break;
    } q.cost = c0; return q;
  }
  const RIGHT = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], ARM = [7, 8, 9, 10, 11, 12, 13], FREE = [14, 15, 16, 17, 18, 19, 20];

  // ---- measured strokes ----
  // Seconds from contact. One row per time: hips x, z, height; hip turn, chest turn; lean forward, lean sideways; racket arm (7); free arm (4).
  const TIMES = [-0.36, -0.27, -0.2, -0.14, -0.09, -0.045, 0.0, 0.045, 0.09, 0.15, 0.23, 0.33, 0.45];
  const LIB = {
    'F.drive': { speed: 2.8, feet: [43, 12], q: [[-4,12,88,-28,-30,20,19,26,15,-3,68,1,-18,-23,21,16,41,94], [-8,10,87,-39,-48,18,21,26,16,-10,67,-1,-24,-25,22,18,38,93], [-10,9,86,-43,-54,17,21,28,18,-15,66,-2,-26,-26,22,19,36,92], [-11,9,86,-42,-52,17,19,29,18,-18,67,-3,-28,-26,23,19,36,91], [-11,9,86,-39,-46,18,16,31,18,-17,68,-3,-29,-26,25,18,38,91], [-10,10,87,-34,-38,19,14,33,18,-12,70,-2,-29,-25,27,17,41,91], [-8,11,88,-30,-30,21,12,38,18,-6,74,-1,-25,-24,30,17,43,92], [-7,12,89,-24,-22,22,10,45,20,3,80,1,-19,-21,31,17,44,93], [-5,13,89,-18,-15,23,8,52,22,10,86,4,-14,-19,33,17,43,94], [-2,14,89,-11,-5,25,6,58,25,15,94,4,-11,-17,34,17,42,94], [1,15,87,-3,3,26,5,60,26,15,96,6,-8,-16,34,17,40,94], [3,15,87,-2,4,27,7,52,23,13,90,8,-10,-18,29,16,39,93], [0,14,88,-13,-10,24,13,35,17,7,76,6,-14,-22,22,15,41,92]] },
    'F.loop': { speed: 6.5, feet: [50, 18], q: [[-8,11,81,-38,-38,11,23,24,21,-8,72,21,-2,-30,24,14,48,90], [-10,7,75,-55,-67,3,28,23,19,-17,71,24,-4,-34,25,17,41,87], [-11,5,74,-63,-79,-1,28,25,21,-24,72,27,-3,-35,22,22,29,71], [-11,4,75,-62,-79,-2,27,28,23,-31,73,31,-1,-37,16,28,16,68], [-10,5,77,-55,-68,1,23,28,23,-38,74,39,2,-41,15,33,13,72], [-9,7,79,-44,-51,4,19,29,21,-38,79,40,3,-42,27,33,22,75], [-7,9,82,-32,-32,8,13,36,22,-24,86,28,3,-37,43,27,34,80], [-5,10,84,-22,-18,11,8,52,29,-5,92,12,2,-29,52,19,39,86], [-3,12,84,-16,-8,13,4,70,39,10,101,-2,0,-20,57,17,38,90], [0,12,84,-4,4,15,0,79,47,13,108,-11,-1,-13,59,15,37,90], [2,13,82,7,15,15,-3,67,51,2,106,-7,-2,-13,59,16,39,89], [1,14,81,1,12,18,1,52,45,-5,101,4,2,-20,51,22,37,87], [-4,14,83,-17,-10,16,14,32,28,-3,86,17,1,-26,30,16,44,85]] },
    'F.counter': { speed: 6.8, feet: [41, 25], q: [[-6,7,79,-62,-66,-6,31,16,21,-13,67,13,-11,-30,13,23,28,98], [-8,5,75,-72,-81,-11,30,17,23,-23,70,16,-13,-31,16,29,21,95], [-8,2,75,-75,-86,-14,30,22,27,-29,71,18,-12,-33,16,33,11,89], [-5,4,76,-73,-82,-13,30,27,30,-35,70,20,-10,-35,10,36,0,90], [-7,7,77,-63,-71,-10,28,29,31,-39,69,25,-12,-38,15,38,0,91], [-7,10,79,-52,-54,-4,25,32,30,-37,72,24,-14,-39,31,36,13,91], [-7,12,81,-39,-36,2,21,41,34,-23,75,19,-16,-35,48,29,30,92], [-5,15,83,-31,-24,9,17,58,40,-4,81,11,-13,-30,58,23,34,94], [-3,17,85,-26,-17,13,10,74,48,7,90,4,-12,-24,60,22,29,97], [3,19,88,-19,-12,16,3,86,54,10,96,-3,-10,-19,62,24,28,95], [5,15,93,-10,-5,17,-3,82,58,5,100,-7,-8,-17,58,25,26,93], [-1,12,88,-3,1,18,-6,68,59,-6,101,-9,-6,-17,46,26,24,96], [-1,13,81,1,8,20,-6,54,51,-12,102,-8,-4,-20,31,31,19,98]] },
    'F.block': { speed: 1.6, feet: [41, 19], q: [[-6,13,88,-34,-35,19,24,33,20,4,74,2,-24,-22,19,18,28,87], [-10,10,87,-42,-46,17,25,32,19,-1,73,0,-27,-24,22,20,28,87], [-11,9,86,-46,-53,16,25,33,20,-4,73,-1,-31,-24,23,20,27,86], [-12,8,86,-47,-53,17,23,35,20,-4,73,-2,-32,-23,24,20,28,86], [-13,8,86,-45,-52,19,21,37,20,-3,74,-1,-33,-23,25,19,29,86], [-12,8,87,-43,-48,20,19,40,20,-1,75,0,-32,-22,26,19,31,86], [-11,9,87,-40,-43,22,18,43,21,2,76,1,-30,-22,27,19,32,86], [-10,11,88,-37,-37,23,16,46,22,6,78,1,-28,-20,27,19,32,86], [-9,12,89,-33,-31,24,14,49,23,7,79,2,-26,-20,27,19,32,86], [-7,13,89,-28,-24,26,13,52,26,9,81,2,-25,-19,27,20,32,87], [-4,15,89,-21,-15,27,12,55,30,9,82,4,-23,-20,27,21,30,87], [-2,16,88,-15,-9,29,12,54,31,7,81,4,-22,-21,25,21,27,87], [-1,17,87,-15,-10,28,16,49,29,8,77,3,-22,-21,20,18,25,86]] },
    'F.push': { speed: 1.5, feet: [39, 14], q: [[-7,13,90,-31,-31,21,25,26,15,10,82,-57,-16,-18,27,13,37,76], [-9,12,89,-36,-37,19,27,28,15,1,82,-62,-23,-16,29,13,37,76], [-10,12,89,-36,-37,20,27,31,15,-7,83,-64,-28,-14,29,13,37,76], [-10,12,89,-34,-34,20,27,34,17,-12,84,-63,-28,-13,29,13,38,76], [-9,12,89,-31,-30,22,27,37,18,-12,83,-61,-28,-13,29,12,39,76], [-8,13,89,-27,-25,23,26,41,20,-10,80,-61,-27,-12,30,12,40,76], [-7,14,90,-24,-19,24,25,47,22,-6,72,-62,-24,-13,30,12,41,75], [-5,15,90,-20,-14,25,23,53,23,-1,64,-66,-20,-14,30,11,41,75], [-3,16,90,-16,-9,26,22,58,25,3,58,-70,-15,-14,30,11,41,75], [0,17,90,-11,-3,27,19,60,27,7,59,-68,-13,-16,30,11,40,76], [3,18,89,-6,2,28,17,57,26,9,67,-61,-11,-17,28,10,38,76], [4,18,89,-3,4,28,15,50,24,10,76,-52,-11,-17,26,11,36,76], [4,18,89,-4,3,28,14,42,20,14,80,-44,-11,-19,25,12,36,76]] },
    'F.smash': { speed: 8.5, feet: [24, 38], q: [[10,5,81,-90,-103,-19,20,8,23,-12,63,-3,-17,-24,36,49,10,83], [9,2,82,-92,-107,-16,18,8,32,-28,65,-4,-19,-27,26,54,1,63], [10,2,86,-87,-101,-10,17,15,37,-36,65,-2,-18,-27,15,55,-5,49], [10,1,89,-76,-89,-3,16,21,41,-43,63,-1,-17,-28,7,56,-14,51], [10,2,92,-61,-71,5,13,24,46,-50,60,-2,-19,-30,9,58,-15,59], [7,2,95,-48,-51,12,9,30,51,-47,58,-3,-21,-30,20,57,-8,65], [4,2,96,-38,-33,17,6,43,58,-35,57,-6,-17,-27,32,52,-3,71], [4,1,96,-31,-21,22,4,65,67,-11,57,-7,-11,-23,37,52,-2,78], [4,-3,93,-27,-12,27,1,94,65,19,62,-6,-7,-20,33,53,-8,83], [8,-7,90,-18,0,33,-5,122,31,53,70,-5,-5,-17,28,56,-17,80], [3,-13,85,-6,17,37,-12,112,-16,86,81,2,0,-16,17,51,-17,60], [-7,-12,85,0,25,40,-17,66,-7,79,87,7,-1,-12,6,37,-9,35], [-16,5,88,11,27,41,-21,28,21,43,83,-2,-5,-15,-3,20,6,37]] },
    'F.chop': { speed: 3.6, feet: [41, 20], q: [[-7,12,88,-50,-54,8,30,27,43,2,99,-6,-10,-28,15,28,24,94], [-7,12,88,-56,-61,7,33,33,50,-17,98,-15,-14,-26,16,30,21,95], [-7,12,88,-56,-61,7,37,39,52,-31,95,-19,-16,-25,16,30,19,94], [-7,13,87,-53,-57,7,41,43,53,-38,88,-21,-17,-24,15,28,19,93], [-7,14,86,-48,-48,7,43,43,55,-40,80,-22,-16,-24,16,27,20,93], [-6,16,86,-44,-38,8,45,44,56,-35,70,-21,-12,-23,17,25,22,92], [-4,18,85,-39,-31,10,46,46,55,-22,55,-22,-7,-21,18,22,24,91], [-2,20,85,-36,-25,11,45,50,52,-3,36,-26,0,-19,20,20,27,91], [0,21,85,-31,-19,13,44,51,45,19,28,-30,6,-19,21,19,29,91], [2,21,85,-25,-10,16,42,48,31,36,28,-29,6,-20,20,18,31,92], [3,21,87,-20,-4,18,40,47,18,46,41,-25,3,-21,18,18,32,94], [3,19,89,-16,-2,20,36,40,12,53,59,-20,0,-22,14,20,32,95], [3,16,91,-13,-2,20,30,34,18,49,79,-10,1,-23,11,19,31,95]] },
    'F.lob': { speed: 2.7, feet: [43, 13], q: [[-8,7,86,-46,-48,1,26,10,20,-15,66,-19,-24,-18,9,23,24,80], [-8,6,86,-47,-50,-1,27,13,22,-21,66,-19,-25,-19,10,24,21,80], [-5,7,86,-49,-54,-3,26,17,25,-25,66,-19,-26,-20,8,25,20,79], [-2,8,87,-47,-52,-2,25,22,28,-27,66,-19,-25,-20,9,25,20,79], [0,9,87,-43,-47,-1,23,27,31,-27,67,-20,-26,-20,11,25,21,79], [2,10,88,-39,-42,1,20,31,34,-24,68,-22,-26,-20,14,25,23,79], [4,11,88,-36,-38,3,18,37,39,-21,70,-22,-24,-19,16,24,24,79], [5,12,89,-33,-34,5,16,43,44,-16,73,-21,-22,-19,18,24,25,79], [4,12,89,-30,-29,6,14,48,50,-13,74,-21,-21,-18,18,23,25,79], [4,14,91,-27,-24,8,11,53,57,-12,78,-20,-20,-17,18,22,23,78], [5,15,92,-21,-17,11,8,57,60,-11,84,-21,-18,-16,16,22,22,77], [6,15,93,-17,-12,13,4,55,56,-10,88,-20,-15,-16,14,22,21,75], [5,14,92,-14,-9,14,2,46,45,-4,91,-17,-10,-16,12,23,22,75]] },
    'F.flick': { speed: 1.5, feet: [40, 6], q: [[-3,11,90,-16,-15,20,4,7,23,13,93,-24,-2,-25,14,28,26,82], [-3,13,91,-18,-21,20,7,6,29,12,92,-22,-1,-25,14,28,25,84], [-2,12,90,-18,-22,20,10,7,30,9,92,-24,-1,-25,14,26,26,83], [-1,10,90,-18,-20,21,10,7,30,8,92,-25,-3,-25,14,24,29,83], [-1,12,90,-18,-18,22,10,8,28,9,92,-25,-7,-25,12,23,30,83], [-1,13,90,-17,-16,22,11,8,28,11,91,-27,-8,-25,13,23,30,83], [0,14,89,-15,-13,23,11,8,27,14,92,-28,-11,-25,13,24,29,83], [0,14,88,-14,-11,23,10,9,27,16,91,-29,-14,-25,14,25,29,83], [0,14,87,-13,-9,23,8,10,26,15,92,-30,-16,-24,15,25,29,83], [-1,11,87,-12,-8,23,6,11,22,14,93,-32,-17,-24,15,26,30,82], [-2,8,88,-10,-8,21,7,11,19,14,93,-35,-20,-23,17,27,30,83], [-4,13,90,-10,-10,22,8,14,19,13,91,-39,-23,-24,18,29,31,84], [-5,20,89,-9,-9,22,9,15,20,9,89,-45,-24,-24,19,30,31,84]] },
    'B.drive': { speed: 2.4, feet: [46, 11], q: [[-6,14,88,-11,-7,29,5,18,60,-2,85,-60,27,-12,10,29,26,86], [-5,14,88,-13,-11,30,7,12,60,7,90,-55,33,-11,10,30,24,86], [-5,15,88,-12,-12,31,9,12,62,16,96,-50,38,-10,10,30,23,86], [-3,15,87,-10,-10,32,9,16,65,25,101,-46,43,-10,11,29,23,86], [-2,15,87,-7,-7,32,9,20,67,28,103,-45,48,-10,12,28,24,85], [-1,16,87,-4,-3,32,8,26,67,24,101,-47,50,-8,12,26,26,86], [0,16,88,-3,2,31,8,36,67,19,92,-50,48,-7,12,25,29,86], [1,16,88,-2,5,31,8,49,63,15,75,-60,36,-12,13,23,31,86], [1,17,89,-2,8,30,8,60,56,10,60,-76,13,-18,13,23,32,87], [1,17,89,-1,11,30,8,66,52,-1,50,-88,-14,-15,12,23,32,88], [-1,16,88,2,12,29,5,59,59,-10,51,-82,-8,-17,12,24,32,89], [-3,15,87,-1,7,29,3,42,64,-11,65,-73,5,-17,11,26,29,87], [-6,14,87,-8,-3,29,4,28,63,-8,79,-63,21,-15,10,28,26,86]] },
    'B.loop': { speed: 4.8, feet: [49, 8], q: [[-4,18,85,-4,-5,33,1,17,56,29,78,-58,37,-12,36,43,26,91], [-2,19,82,-1,2,37,0,22,52,43,79,-55,40,-12,45,41,30,91], [0,19,81,4,8,37,-3,26,48,52,78,-52,41,-13,50,38,35,90], [2,19,82,9,15,35,-5,29,46,61,76,-54,40,-12,53,34,40,90], [3,18,85,12,20,32,-6,36,48,72,75,-53,43,-12,55,31,45,88], [4,17,87,11,20,28,-5,47,54,77,77,-51,51,-9,54,32,45,87], [4,17,88,8,18,26,-3,56,64,58,72,-57,55,-3,49,35,37,89], [3,16,89,5,13,25,-2,60,66,28,59,-73,29,-9,42,41,28,91], [3,16,89,3,12,24,-2,62,64,-6,48,-87,-4,-8,38,44,23,92], [2,15,88,5,14,22,-2,48,76,-36,44,-85,-27,-2,37,43,25,91], [0,14,86,5,7,21,-3,25,79,-27,48,-83,-12,-10,33,46,22,91], [-4,13,83,-5,-6,22,-1,19,74,-16,61,-74,6,-15,29,47,17,91], [-6,14,86,-9,-10,25,0,14,67,-2,70,-68,22,-15,31,44,21,92]] },
    'B.block': { speed: 1.4, feet: [47, 9], q: [[-3,15,88,-9,-8,30,4,34,55,4,77,-60,26,-12,21,27,18,92], [-2,15,88,-9,-8,30,6,30,55,7,79,-57,30,-11,22,27,18,92], [-1,15,88,-7,-7,31,7,30,55,11,80,-53,35,-9,22,28,17,93], [0,16,87,-5,-4,32,7,32,56,13,83,-50,40,-8,23,27,17,92], [1,16,86,-2,-1,32,7,34,56,15,85,-49,44,-8,23,27,17,92], [1,16,87,1,3,32,7,37,57,16,84,-50,47,-8,23,25,19,92], [2,16,87,3,7,32,7,43,55,15,79,-52,46,-8,23,24,20,91], [2,16,87,3,10,31,7,50,52,15,71,-58,41,-9,22,22,22,92], [2,16,88,3,12,31,7,56,51,14,64,-67,31,-14,22,22,22,92], [1,16,88,4,14,30,6,59,50,9,57,-72,20,-17,22,22,23,93], [0,15,88,5,13,29,4,55,53,2,59,-69,17,-17,23,24,22,92], [-2,14,88,1,8,30,2,47,55,0,66,-66,19,-15,21,26,20,92], [-4,14,87,-5,0,30,1,41,56,0,72,-63,21,-14,21,27,18,91]] },
    'B.push': { speed: 2.0, feet: [45, 11], q: [[-5,16,88,-13,-12,36,9,19,48,6,102,3,8,-18,15,27,22,30], [-3,17,87,-11,-10,37,10,20,52,9,105,8,9,-18,15,26,23,30], [-1,18,86,-7,-5,39,10,21,56,11,109,11,10,-18,15,25,24,30], [1,18,86,-3,0,40,9,23,59,13,112,13,11,-18,15,24,25,30], [2,18,86,1,4,40,7,27,62,11,112,10,11,-18,14,23,26,30], [3,18,86,4,9,40,7,34,64,9,106,8,11,-18,14,23,26,30], [4,18,86,5,12,39,6,45,63,8,91,7,12,-18,14,21,27,30], [4,19,86,5,15,38,5,58,62,11,71,6,11,-18,13,20,28,30], [4,19,86,5,17,38,5,68,59,14,54,6,8,-19,13,20,27,30], [4,18,87,6,18,37,4,69,60,10,51,4,6,-20,12,20,26,31], [3,17,87,5,15,36,3,60,60,4,64,1,5,-19,11,21,25,29], [0,16,87,1,9,34,2,47,54,1,80,0,5,-19,11,22,25,25], [-4,15,86,-7,-1,34,4,35,47,1,89,-3,5,-19,12,24,24,26]] },
    'B.chop': { speed: 2.8, feet: [39, -6], q: [[6,15,88,34,41,23,-6,36,38,19,99,-20,-10,-24,20,26,24,66], [9,14,87,37,46,22,-8,43,39,27,105,-14,-12,-24,19,26,26,66], [12,15,86,39,50,22,-9,45,37,31,107,-9,-13,-24,19,25,25,61], [14,15,86,41,53,23,-11,40,36,34,106,-8,-14,-24,18,25,24,57], [15,16,85,41,53,24,-11,33,38,30,103,-10,-14,-24,17,24,21,56], [14,16,86,41,52,26,-10,24,42,22,91,-15,-14,-24,15,23,19,53], [13,16,87,41,50,26,-8,19,44,16,79,-21,-12,-24,14,23,18,50], [12,16,88,39,47,26,-7,19,39,12,55,-24,-9,-23,14,24,19,48], [10,17,89,37,45,25,-5,17,42,5,43,-26,-5,-23,15,24,20,48], [5,17,91,34,40,23,-3,13,50,-4,36,-24,-2,-21,17,26,20,49], [2,18,91,27,31,20,0,15,56,-7,35,-24,-3,-19,20,27,19,50], [1,19,88,16,17,18,1,19,55,-5,43,-20,-5,-20,21,33,19,46], [0,14,90,7,5,18,-1,15,46,-2,63,-17,-9,-23,21,37,17,47]] },
    'B.lob': { speed: 2.1, feet: [32, 3], q: [[-1,15,93,-1,0,20,3,6,39,13,95,-33,15,-14,13,25,20,40], [-2,16,92,3,6,21,1,11,36,24,89,-28,14,-15,14,25,21,44], [-1,16,92,8,11,21,0,15,33,31,86,-27,14,-15,17,24,23,49], [0,16,93,11,15,21,-1,19,32,37,86,-27,15,-15,20,25,24,53], [1,16,93,13,18,20,-1,23,32,36,88,-28,16,-16,20,24,24,55], [1,16,93,14,19,20,-1,29,33,31,89,-30,16,-16,20,24,23,57], [1,16,93,14,20,19,-1,37,35,23,90,-33,15,-16,19,24,22,57], [1,16,93,14,19,19,-1,43,37,16,87,-38,12,-17,18,25,23,57], [1,16,94,13,20,18,0,48,39,10,87,-46,7,-19,17,27,22,56], [1,16,94,13,20,16,-1,51,43,1,85,-46,5,-19,14,28,22,53], [1,15,94,13,21,15,-1,50,47,-7,83,-45,4,-19,12,29,21,47], [-3,14,94,12,16,14,-2,39,51,-13,85,-41,4,-18,9,30,20,39], [-5,14,93,4,7,15,-6,19,43,-10,90,-37,3,-17,10,28,23,29]] },
    'B.flick': { speed: 2.6, feet: [43, -20], q: [[0,21,88,-4,-2,20,9,11,25,7,92,-42,-21,-24,11,26,33,86], [3,20,87,0,-1,23,10,17,24,3,91,-49,-27,-21,15,28,30,85], [6,17,88,4,2,27,13,26,25,-1,89,-60,-33,-17,15,29,28,85], [9,19,88,6,3,29,11,29,28,-7,81,-70,-37,-16,14,29,28,86], [10,18,86,9,5,31,9,31,32,-15,76,-81,-38,-15,13,29,31,85], [11,17,86,12,11,32,9,36,39,-19,70,-84,-38,-15,15,26,34,85], [11,17,85,14,17,34,11,43,51,-15,61,-78,-37,-12,16,24,34,87], [11,17,83,16,18,35,10,49,66,-12,43,-73,-34,-11,15,23,34,89], [12,17,83,17,19,34,9,54,76,-5,46,-75,-34,-10,14,23,35,89], [12,18,81,18,21,36,9,55,75,-4,58,-70,-29,-10,13,24,34,85], [11,20,79,18,22,35,7,44,72,-13,58,-59,-20,-12,13,26,31,84], [5,19,81,12,10,34,7,29,58,-11,80,-57,-10,-15,16,29,23,86], [-2,21,87,6,5,34,2,14,49,-1,85,-58,-3,-17,16,35,21,87]] },
  };
  const REST = [14, 6, 10, 0]; // free forearm, wrist and hand when nothing is asked of them
  /* Standing ready: low, leaning in, elbows in front of the body, racket in the middle. */
  const IDLE = [0, 13, 86, -6, -6, 27, 6, 40, 22, 14, 84, -12, -4, -14, 34, 20, 34, 86, 14, 8, 0], IDLE_FEET = [45, 8];
  const BY_SHOT = { push: 'push', drop: 'push', sidepush: 'push', block: 'block', sideblock: 'block', chopblock: 'block', punch: 'drive', drive: 'drive', loop: 'loop', lift: 'loop', hook: 'loop', fade: 'loop', counterloop: 'counter', flick: 'flick', banana: 'flick', strawberry: 'flick', smash: 'smash', chop: 'chop', fish: 'lob', lob: 'lob' };
  // Which measured stroke is this one closest to? Known shots say so; for the rest, the racket's own path tells.
  function kindOf(st) {
    let k = BY_SHOT[st.shot]; if (!k) { const v = st.V, sp = len(v), up = v[1] / (sp || 1); k = sp < 1.6 ? 'block' : up < -0.25 ? (sp > 4.4 ? 'chop' : 'push') : st.n[1] > 0.3 && sp < 5 ? 'push' : sp > 6.5 && st.p[1] > 1.18 && up < 0.2 ? 'smash' : sp > 6 ? 'loop' : st.p[2] < 1.1 && sp < 5.5 ? 'flick' : 'drive'; }
    if (st.wing === 'B') { if (k === 'counter') k = 'loop'; if (k === 'smash') k = 'drive'; } return st.wing + '.' + k;
  }

  /* ---- serves ----
     Published angles for a forehand sidespin-backspin serve (15 elite men): the elbow stays bent near 100 degrees throughout; from the end of the
     backswing to contact the upper arm turns inwards by about 28 degrees at 440 to 700 degrees a second, drops by about 19, and the wrist goes from
     about 32 degrees cocked to the thumb side to 14, then 3 in the finish, while the forearm turns over.
     like: the arm at contact. tip: where the racket's tip points at contact. back, foll: change of each joint from contact at the end of the backswing and
     in the finish. root: feet from the ball. feet: racket foot from the middle of the stance. Joints: hy, py, cy, lf, lx, then the seven of the arm. */
  const SERVE = {
    pendulum: { grip: 1, root: [-0.36, 0.12], feet: [-6, 30], turn: -62, like: [84, -52, -56, 24, 8, -16, 34, 36, 106, -80, 6, -8], tip: [0.36, -0.72, -0.59], back: [2, -10, -20, -4, 5, 22, 6, -30, 4, -10, -14, 26], foll: [1, 14, 30, 3, -4, 8, -2, 20, -8, 14, 8, -14] },
    reverse: { grip: 1, root: [-0.42, 0.12], feet: [-6, 30], turn: -62, like: [84, -56, -60, 24, 8, -4, 42, 28, 98, -68, 2, -10], tip: [0.73, -0.57, -0.38], back: [1, 6, 10, 2, -2, -4, 10, 34, 16, 24, 32, 12], foll: [1, 4, 10, 0, 2, 8, -6, -28, -14, -26, -26, -8] },
    hook: { grip: 1, root: [-0.48, 0.12], feet: [-6, 30], turn: -62, like: [83, -56, -60, 24, 8, 4, 36, 8, 86, -54, -14, -7], tip: [0.84, -0.34, -0.42], back: [1, 2, 2, 2, 0, -8, 8, 26, 12, 34, 28, 16], foll: [1, 6, 14, 0, 0, 14, 4, -22, -16, -22, -20, -8] },
    tomahawk: { grip: 0, root: [-0.36, 0.5], feet: [30, 22], turn: -34, like: [72, -22, -20, 26, 10, 48, 38, 4, 104, 10, 0, 10], tip: [0.35, 0.82, -0.45], back: [1, -14, -24, -4, 6, -18, 4, -18, 8, -16, -22, 6], foll: [1, 12, 22, 4, -6, 14, -4, 20, -16, 24, 26, -16] },
    backhandserve: { grip: 0, root: [0.16, 0.42], feet: [22, -14], turn: 34, like: [83, 24, 26, 28, -4, 34, 42, 30, 88, -10, 6, -12], tip: [-0.72, -0.42, -0.5], back: [1, 12, 24, 2, -6, 2, -14, 24, 20, 26, 26, 10], foll: [1, -12, -26, -2, 6, 8, 18, -30, -26, -26, -26, -6] },
    shovel: { grip: 0.5, root: [-0.5, 0.12], feet: [-2, 30], turn: -52, like: [80, -44, -46, 28, 10, 12, 18, 6, 92, -82, -16, -9], tip: [0.82, -0.4, -0.4], back: [2, -10, -18, -4, 4, -26, 6, -16, 14, -6, -22, 16], foll: [0, 8, 16, 3, -3, 16, -2, 14, -12, -4, 22, -10] },
    fast: { grip: 0, root: [-0.5, 0.22], feet: [18, 26], turn: -42, like: [82, -30, -28, 22, 10, 26, 24, -4, 88, 10, -8, -20], tip: [0.8, 0.05, -0.55], back: [-3, -14, -32, -6, 8, -34, 0, -20, -16, 0, -14, 4], foll: [3, 14, 30, 5, -8, 30, 10, 24, 8, 0, 12, 4] },
  };
  SERVE.dead = Object.assign({}, SERVE.shovel, { tip: [0.1, -0.7, -0.7], like: [80, -44, -46, 28, 10, 18, 34, 8, 88, -20, -10, -10] });
  const serveOf = (type) => SERVE[type] || SERVE.pendulum, serveRoot = (type, p, h) => { const r = serveOf(type).root; return { x: p[0] + r[0] * h, z: Math.max(1.6, p[2] + r[1]) }; };
  // After the toss the free arm must leave the space between ball and net: the elbow pulls back and the hand tucks in by the hip.
  const fill = (a) => [0, 12, ...a, -14, 40, 42, 98, 20, 10, 0];
  // Every serve begins the same way: racket held quietly beside the ball hand. (Arm only.)
  const START = { F: [16, 34, 6, 96, -6, -4, -4], B: [36, 30, 40, 92, -20, 14, -10] };

  // ---- building a stroke ----
  // Smooth curve through rows of joint angles (Catmull-Rom with uneven times).
  function curve(ts, rows, t) {
    const n = ts.length; if (t <= ts[0]) return rows[0].slice(); if (t >= ts[n - 1]) return rows[n - 1].slice(); let i = 1; while (ts[i] < t) i++; const h = ts[i] - ts[i - 1], k = (t - ts[i - 1]) / h, k2 = k * k, k3 = k2 * k;
    const tan = (j, c) => (j === 0 || j === n - 1 ? 0 : ((rows[j + 1][c] - rows[j][c]) / (ts[j + 1] - ts[j])) * ((ts[j] - ts[j - 1]) / (ts[j + 1] - ts[j - 1])) + ((rows[j][c] - rows[j - 1][c]) / (ts[j] - ts[j - 1])) * ((ts[j + 1] - ts[j]) / (ts[j + 1] - ts[j - 1])));
    return rows[0].map((_, c) => rows[i - 1][c] * (2 * k3 - 3 * k2 + 1) + rows[i][c] * (3 * k2 - 2 * k3) + tan(i - 1, c) * h * (k3 - 2 * k2 + k) + tan(i, c) * h * (k3 - k2));
  }
  const BALL = 0.02, SKIN = 0.0067, BLADE = 0.0785; // ball radius, half the blade's thickness with rubber, blade radius
  // Where on the blade the ball meets it: tip to handle from the shot, and towards the leading edge when the racket travels sideways.
  function meet(R, V, spot) { const v = unit(V), out = clamp(spot || 0, -0.92, 0.92), ed = clamp(R[0] * v[0] + R[3] * v[1] + R[6] * v[2], -1, 1) * 0.42 * Math.sqrt(1 - out * out); return [ed * BLADE, -out * 0.92 * BLADE]; }

  /* st: { t, p, n, V, wing, spot, serve, type, shot } for a right-hander, at: where the feet are at contact.
     Returns at(t): the pose t seconds from contact. It is exact at t = 0: place, angle, direction and speed of the racket. */
  function build(st, at) {
    const sv = st.serve ? serveOf(st.type) : null, side = st.wing === 'B' ? -1 : 1, g = gripAt(sv ? sv.grip : 0), n = unit(st.n), p = [st.p[0] - at.x, st.p[1], st.p[2] - at.z], touch = [p[0] - n[0] * BALL, p[1] - n[1] * BALL, p[2] - n[2] * BALL];
    let base, ts, rows, feet, like, tip = null, spread;
    if (sv) {
      like = fill(sv.like); const add = (d, w) => { const r = like.slice(); d.forEach((v, i) => (r[2 + i] += v * w)); return r; };
      const calm = add(sv.back, 0.35); START[st.wing].forEach((v, i) => (calm[7 + i] = v)); ts = [-0.72, -0.44, -0.24, -0.12, 0, 0.11, 0.2, 0.34]; rows = [calm, add(sv.back, 0.72), add(sv.back, 1), add(sv.back, 0.62), like, add(sv.foll, 0.85), add(sv.foll, 1.05), add(sv.foll, 0.95)]; feet = sv.feet; tip = sv.tip; spread = 0.045;
    } else {
      const L = LIB[kindOf(st)], k = clamp(len(st.V) / (L.speed * 1.55 + 0.4), 0.42, 1.12), mid = L.q[6]; ts = TIMES; feet = L.feet; spread = 0.06;
      rows = L.q.map((r) => r.map((v, i) => (i < 14 && i > 2 ? mid[i] + (v - mid[i]) * k : v)).concat(REST.slice(0, 3))); like = rows[6]; // a gentler shot is the same stroke, smaller
    }
    base = (t) => curve(ts, rows, t);
    // 1. The pose at contact.
    const want = (hard) => (q) => { const b = fk(q, g).bat, R = b.R, [ex, ez] = meet(R, st.V, st.spot), c = app(R, ex, SKIN * side, ez, b.c), w = hard ? 1200 : 60, a = hard ? 260 : 14, r = [(c[0] - touch[0]) * w, (c[1] - touch[1]) * w, (c[2] - touch[2]) * w, (R[1] * side - n[0]) * a, (R[4] * side - n[1]) * a, (R[7] * side - n[2]) * a]; if (tip) { r.push(...belly(fk(q, g))); r.push((-R[2] - tip[0]) * 1.6, (-R[5] - tip[1]) * 1.6, (-R[8] - tip[2]) * 1.6); } return r; };
    // A serve can be reached with the forearm turned several ways: try each and keep the one closest to how it is taught.
    const give = sv ? GIVE.map((v, i) => (i === 8 ? 9 : i === 10 ? v * 0.8 : v)) : GIVE, tries = (sv ? [0, -70, -35, 35, 70] : [0]).flatMap((d) => (sv ? [0, -35, 35] : [0]).map((r) => { const s = like.slice(); s[11] += d; s[9] += r; return solve(like, RIGHT, want(false), { start: s, steps: sv ? 22 : 14, give }); }));
    const soft = tries.reduce((a, b) => (b.cost < a.cost ? b : a)), hit = solve(like, RIGHT, want(true), { start: soft, steps: 45, give }), D = hit.map((v, i) => v - like[i]);
    // 2. How fast every joint turns at contact, so that the blade has exactly the speed the ball was given.
    const e = 0.0005, a = base(-e), b = base(e), rate = a.map((v, i) => (b[i] - v) / (2 * e)), R0 = fk(hit, g).bat, m = meet(R0.R, st.V, st.spot), point = (q) => { const f = fk(q, g).bat; return app(f.R, m[0], SKIN * side, m[1], f.c); }, o0 = point(hit), J = RIGHT.map((i) => { const q = hit.slice(); q[i] += 0.02; return sub(point(q), o0).map((v) => v / 0.02); });
    const loose = [40, 40, 30, 120, 170, 60, 60, 330, 260, 420, 330, 420, 520, 420], miss = st.V.map((v, k) => v - RIGHT.reduce((s, i) => s + J[i][k] * rate[i], 0)), A = [0, 1, 2].map((r) => [0, 1, 2].map((c) => RIGHT.reduce((s, i) => s + J[i][r] * J[i][c] * loose[i] ** 2, r === c ? 1e-6 : 0))), y = linsolve(A, miss.slice()), dv = hit.map((_, i) => (i < 14 ? loose[i] ** 2 * (J[i][0] * y[0] + J[i][1] * y[1] + J[i][2] * y[2]) : 0));
    // 3. Away from contact, ease back to the measured movement.
    const near = (t) => 1 / (1 + (t / 0.34) ** 4), sharp = (t) => t * Math.exp(-((t / (spread * 1.6)) ** 2)), plain = (t) => { const q = base(t), u = near(t), w = sharp(t); for (let i = 0; i < 14; i++) q[i] = q[i] + D[i] * u + dv[i] * w; for (let i = 3; i < 14; i++) q[i] = soften(q[i], LIMIT[i]); return q; };
    // 4. Keep the racket above the table and off the body on the way in and out.
    const gt = [-0.36, -0.28, -0.2, -0.13, -0.07, 0, 0.07, 0.13, 0.2, 0.28, 0.36, 0.46], fix = gt.map((t) => { const z = new Array(NQ).fill(0); if (!t) return z; const q = plain(t), f = fk(q, g), push = clearOf(f, g, at); if (!push) return z; const c = f.bat.c, to = [c[0] + push[0], c[1] + push[1], c[2] + push[2]], R = f.bat.R, s = solve(q, ARM, (x) => { const b = fk(x, g).bat; return [(b.c[0] - to[0]) * 260, (b.c[1] - to[1]) * 260, (b.c[2] - to[2]) * 260, (b.R[1] - R[1]) * 2, (b.R[4] - R[4]) * 2, (b.R[7] - R[7]) * 2]; }, { steps: 12 }); return s.map((v, i) => v - q[i]); });
    const any = fix.some((r) => r.some(Boolean)), out = { grip: sv ? sv.grip : 0, feet, turn: sv ? sv.turn : 0, meet: m, hit, side, at: (t) => { const q = plain(t); if (any) { const d = curve(gt, fix, t), w = Math.min(1, Math.abs(t) / 0.05); for (let i = 7; i < 14; i++) q[i] += d[i] * w * w; } return q; } }; return out;
  }
  const soften = (v, [lo, hi]) => (v > hi - 4 ? hi - 4 + 8 * (1 - Math.exp(-(v - hi + 4) / 8)) : v < lo + 4 ? lo + 4 - 8 * (1 - Math.exp(-(lo + 4 - v) / 8)) : v);
  // How deep the forearm and hand are inside the player's own trunk.
  function belly(f) {
    const T = f.T, mid = f.spine[2][0], a = f.racketArm; return [[0.35, 0.05], [0.7, 0.045], [1, 0.045], [1.3, 0.04]].map(([k, w]) => { const d = a.E.map((v, i) => v + (a.W[i] - v) * k - mid[i]), x = T[0] * d[0] + T[3] * d[1] + T[6] * d[2], y = T[1] * d[0] + T[4] * d[1] + T[7] * d[2], z = T[2] * d[0] + T[5] * d[1] + T[8] * d[2]; return y < -0.34 || y > 0.34 ? 0 : Math.max(0, 1 - Math.hypot(x / (0.165 + w), z / (0.125 + w))) * 40; });
  }
  // How far the racket or the hand must move to be clear of the table and of the player's own trunk.
  const PROBE = [[0, 0, -0.082], [0.079, 0, 0], [-0.079, 0, 0], [0, 0, 0], [0.056, 0, -0.058], [-0.056, 0, -0.058], [0, 0, 0.17], [0.04, -0.03, 0.1]];
  function clearOf(f, g, at) {
    let up = 0, out = [0, 0, 0], big = 0; const T = f.T, mid = f.spine[2][0];
    for (const q of PROBE) { const w = app(f.bat.R, q[0], q[1], q[2], f.bat.c), x = w[0] + at.x, z = w[2] + at.z; if (Math.abs(x) < 0.80 && z < 1.41) up = Math.max(up, 0.782 - w[1]);
      const d = sub(w, mid), l = [T[0] * d[0] + T[3] * d[1] + T[6] * d[2], T[1] * d[0] + T[4] * d[1] + T[7] * d[2], T[2] * d[0] + T[5] * d[1] + T[8] * d[2]]; if (l[1] < -0.3 || l[1] > 0.32) continue; const X = 0.215, Z = 0.165, r = Math.hypot(l[0] / X, l[2] / Z); if (r < 1 && 1 - r > big) { big = 1 - r; const k = (1 / Math.max(r, 0.2) - 1), fx = l[0] * k, fz = -Math.abs(l[2] * k) - 0.05 * big; out = app(T, fx, 0, fz); } }
    return up > 0 || big > 0 ? [out[0], out[1] + Math.max(0, up), out[2]] : null;
  }

  TT.motion = { I, NQ, gripRot, IDLE, IDLE_FEET, LIB, TIMES, SERVE, BONE, GRIP, LIMIT, ARM, FREE, ease, mix, mul, app, RX, RY, RZ, RV, len, unit, sub, dot, fk, trunk, arm, racket, gripAt, solve, build, kindOf, serveOf, serveRoot };
})(typeof window !== 'undefined' ? window : globalThis);
