/* The hands. Each grip is worked out the way a hand really closes: the palm is placed against the handle, and every finger joint bends until
   that part of the finger touches the racket. Finger lengths and thickness are those of the people in js/people.js.
   A hand has its own frame: wrist at the origin, fingers towards -y, palm facing -x, thumb towards -z. Everything here is a right hand; js/body.js mirrors it. */
(function () {
  'use strict';
  const TT = window.TT, M = TT.motion, P = TT.people, DEG = Math.PI / 180, { dot, unit, sub, len, mix } = M;
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const spin = (v, k, d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG), q = cross(k, v), t = dot(k, v) * (1 - c); return [v[0] * c + q[0] * s + k[0] * t, v[1] * c + q[1] * s + k[1] * t, v[2] * c + q[2] * s + k[2] * t]; };
  const cols = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], PALM = [-1, 0, 0], OPP = unit([-0.75, -0.1, 0.65]);

  // The model's own hand, moved into the hand's frame.
  const J = P.joints, W = J.R_Hand, FRAME = (() => { const y = unit(sub(W, J.R_Finger2)), a = sub(J.R_Finger4, J.R_Finger1), z = unit(add(a, y, -dot(a, y))); return cols(cross(y, z), y, z); })();
  const own = (n) => { const d = sub(J[n], W), F = FRAME; return [F[0] * d[0] + F[3] * d[1] + F[6] * d[2], F[1] * d[0] + F[4] * d[1] + F[7] * d[2], F[2] * d[0] + F[5] * d[1] + F[8] * d[2]]; };
  const REST = [0, 1, 2, 3, 4].map((f) => { const p = ['', '1', '2'].map((k) => own('R_Finger' + f + k)); p.push(add(p[2], unit(sub(p[2], p[1])), P.tips[f] * 0.9)); return p; });
  const LEN = REST.map((p) => [0, 1, 2].map((k) => len(sub(p[k + 1], p[k])))), FR = [1, 2, 3, 4].map((f) => { const t = P.thick[f]; return [t[0], (t[0] + t[1]) / 2, t[1], t[2] * 1.08]; }), TR = [0.0142, P.thick[0][1], P.thick[0][1] * 0.94, P.thick[0][2] * 0.98];

  // One joint's place and axes: bend axis, bone direction, third axis.
  const seat = (p, d, ax) => [p, cols(ax, d, cross(ax, d))];
  // A finger from its joint angles: sideways spread, then the bend of each of the three joints. Gives the joints' places, the tip and every bone's axes.
  function finger(i, a) { const d0 = spin([0, -1, 0], [1, 0, 0], a[0] + [-5, 0, 4, 9][i]), ax = unit(cross(d0, PALM)), pts = [REST[i + 1][0]], bone = []; let bend = 0; for (let k = 0; k < 3; k++) { bend += a[k + 1]; const d = spin(d0, ax, bend); bone.push(seat(pts[k], d, ax)); pts.push(add(pts[k], d, LEN[i + 1][k])); } return { pts, bone }; }
  // The thumb: out from the palm, across it, then its two joints.
  function thumb(a) { let d = unit([-Math.sin(a[1] * DEG), -Math.cos(a[0] * DEG) * Math.cos(a[1] * DEG), -Math.sin(a[0] * DEG) * Math.cos(a[1] * DEG)]); const ax = unit(cross(d, OPP)), pts = [REST[0][0]], bone = []; for (let k = 0; k < 3; k++) { if (k) d = spin(d, ax, a[k + 1]); bone.push(seat(pts[k], d, ax)); pts.push(add(pts[k], d, LEN[0][k])); } return { pts, bone }; }
  // The same axes for the hand as it was modelled.
  const MODEL = REST.map((p, f) => { const d0 = unit(sub(p[1], p[0])), a0 = unit(cross(d0, f ? PALM : OPP)); return [0, 1, 2].map((k) => { const d = unit(sub(p[k + 1], p[k])), ax = unit(add(a0, d, -dot(a0, d))); return seat(p[k], d, ax); }); });

  // Distance to the racket's handle and blade, for a hand in grip g. Points are in the hand's frame.
  function racketField(g) {
    const R = M.gripRot(g), toBat = (p) => [R[0] * p[0] + R[3] * p[1] + R[6] * p[2] + g.wrist[0], R[1] * p[0] + R[4] * p[1] + R[7] * p[2] + g.wrist[1], R[2] * p[0] + R[5] * p[1] + R[8] * p[2] + g.wrist[2]], toHand = (p) => M.app(R, p[0] - g.wrist[0], p[1] - g.wrist[1], p[2] - g.wrist[2]);
    const field = (p) => { const [x, y, z] = toBat(p), fl = z > 0.14 ? 1 + (z - 0.14) * 4 : 1, hx = 0.0142 * fl, hy = 0.0118 * fl, q = Math.hypot(x / hx, y / hy), rad = (q - 1) * Math.min(hx, hy) * (q > 1 ? Math.min(1.25, q) : 1), hd = Math.max(rad, 0.072 - z, z - 0.18), r = Math.hypot(x, z) - 0.0785, bd = Math.hypot(Math.max(0, r), Math.max(0, Math.abs(y) - 0.0067)) + Math.min(0, Math.max(r, Math.abs(y) - 0.0067)); return Math.min(hd, bd); };
    return { field, toHand };
  }
  const press = (F, pts, r) => { let m = 0; for (let k = 1; k < pts.length; k++) for (let j = 1; j <= 5; j++) { const t = j / 5, p = add(pts[k - 1], sub(pts[k], pts[k - 1]), t); m += Math.max(0, mix(r[k - 1], r[k], t) - 0.0006 - F(p)) ** 2; } return m; };
  // Joint angles that put a fingertip on a chosen spot without going through the racket.
  const TRY = [[0, 0, 0, 0], [0, -22, 10, -10], [0, 18, -14, -10]], reach = (shape, a0, lim, goal, F, r) => TRY.map((d) => settle(shape, a0, a0.map((v, i) => v + d[i]), lim, goal, F, r)).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  function settle(shape, a0, from, lim, goal, F, r) {
    const cost = (a) => { const p = shape(a).pts, e = p[3]; let c = 9e4 * dot(sub(e, goal), sub(e, goal)) + 3.5e5 * press(F, p, r); a.forEach((v, i) => { c += ((v - a0[i]) / 60) ** 2 * (i ? 0.25 : 3) + (Math.max(0, lim[i][0] - v, v - lim[i][1]) / 4) ** 2; }); return c; };
    let a = from, c = cost(a); for (let step = 16; step > 0.2; step *= 0.7) for (let n = 0; n < 2; n++) for (let i = 0; i < a.length; i++) for (const s of [step, -step]) { const b = a.slice(); b[i] += s; const v = cost(b); if (v < c) { c = v; a = b; } } return [a, c];
  }
  // grip: how far towards the serving grip. index, thumb: where each tip rests, in the racket's frame. curl: fixed bends for free fingers.
  function hold(o) {
    const { field: F, toHand } = racketField(M.gripAt(o.grip || 0));
    return [reach(thumb, [38, 28, 12, 10], [[0, 74], [-14, 66], [-24, 48], [-24, 60]], toHand(o.thumb), F, TR), ...[0, 1, 2, 3].map((i) => (i === 0 ? reach((a) => finger(0, a), [-6, 24, 34, 14], [[-24, 14], [-12, 80], [2, 90], [0, 50]], toHand(o.index), F, FR[0]) : o.curl ? o.curl[i - 1] : reach((a) => finger(i, a), [4, 48, 66, 34], [[-12, 20], [4, 88], [10, 102], [4, 66]], toHand(add([[-0.001, 0.0185, 0.107], [-0.004, 0.0182, 0.123], [-0.008, 0.0172, 0.138]][i - 1], [-0.004, 0.006, 0], o.slack || 0)), F, FR[i])))];
  }
  const free = (sp, bends, th) => () => [th, ...[0, 1, 2, 3].map((i) => [sp[i], ...bends[i]])];
  const FIST = [[2, 60, 88, 40], [0, 66, 92, 42], [-5, 68, 90, 42]];
  /* shake: the rally grip. fore and back: the same grip with the index finger or the thumb a little higher to support that side.
     loose: relaxed in the backswing. pinch: the serving grip, thumb and index finger hold the blade, three fingers curl away from the handle. */
  const SHAPES = {
    shake: () => hold({ index: [-0.047, -0.0138, 0.034], thumb: [-0.006, 0.0158, 0.068] }), fore: () => hold({ index: [-0.044, -0.0138, 0.02], thumb: [-0.01, 0.0158, 0.071] }), back: () => hold({ index: [-0.053, -0.0138, 0.041], thumb: [0.002, 0.0158, 0.05] }), loose: () => hold({ index: [-0.047, -0.0165, 0.036], thumb: [-0.004, 0.0178, 0.066], slack: 1 }),
    pinch: () => hold({ grip: 1, index: [-0.036, -0.0138, 0.02], thumb: [0.012, 0.0158, 0.045], curl: FIST }), swing: () => hold({ grip: 1, index: [-0.038, -0.0138, 0.024], thumb: [0.01, 0.0158, 0.048], curl: [[3, 48, 74, 32], [0, 52, 76, 34], [-6, 54, 76, 34]] }),
    flat: free([-3, 0, 3, 7], [[4, 5, 3], [3, 5, 3], [4, 6, 3], [6, 7, 4]], [58, 4, 4, 2]), soft: free([0, 0, 0, 0], [[22, 28, 14], [28, 33, 17], [33, 36, 18], [36, 36, 18]], [44, 26, 14, 18]), fist: free([2, 0, -2, -5], [[52, 66, 34], [60, 74, 38], [64, 76, 38], [64, 74, 38]], [34, 44, 30, 34]),
  };
  const store = {}, shape = (k) => store[k] || (store[k] = SHAPES[k]());
  // Joint angles between two shapes, and where every finger bone then is.
  const between = (a, b, k) => { k = Math.max(0, Math.min(1, k)); const A = shape(a), B = shape(b); return A.map((f, i) => f.map((v, j) => mix(v, B[i][j], k))); }, bones = (a) => a.map((f, i) => (i ? finger(i - 1, f) : thumb(f)).bone);
  function warm() { const todo = Object.keys(SHAPES), next = () => { const k = todo.shift(); if (k) { shape(k); setTimeout(next, 0); } }; setTimeout(next, 100); }
  TT.hand = { warm, shape, between, bones, finger, thumb, racketField, FRAME, MODEL, FR, TR, SHAPES };
})();
