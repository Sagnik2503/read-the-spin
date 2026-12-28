// Physics and coaching checks. Run with: node tests/run.js
const path = require('path'), assert = require('assert');
for (const f of ['physics', 'data', 'coach', 'motion']) require(path.join(__dirname, '..', 'js', f + '.js'));
const { phys: P, coach: K, data: D, motion: M } = globalThis.TT;
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const ball = (o) => { const b = K.makeBall(Object.assign({ kind: 'stroke', fromX: 0, x: 0, z: 1.12, top: 0, side: 0, speed: 7 }, o)); assert.equal(b.out.result, 'in', JSON.stringify(o)); return b; };
const bounce = (top) => { const s = [0, 0.78, 1, 0, -3, 2.5, top * P.C.RPS, 0, 0]; P.bounce(s); return s[5]; }; // forward speed after the same bounce
const play = (b, shot, read, extra) => K.resolve(b, Object.assign(K.perfect(b, shot, 'F', 1), read ? { read } : {}, extra));
const B = { top: ball({ top: 60, speed: 8 }), back: ball({ top: -45, speed: 5 }), dead: ball({ speed: 6 }), right: ball({ top: 10, side: 55 }), left: ball({ top: 10, side: -55 }), short: ball({ top: -40, speed: 3.9, z: 0.42 }), high: ball({ speed: 5, z: 0.95, arc: 0.9 }) };

test('topspin keeps more speed through the bounce than no-spin, backspin less', () => assert(bounce(60) > bounce(0) && bounce(0) > bounce(-45)));
test('topspin dips: same launch lands shorter than no-spin, backspin floats longer', () => { const s = [0, 1, 1.5, 0, 1, -7, 0, 0, 0], z = (t) => { const q = s.slice(); q[6] = -t * P.C.RPS; return P.flight(q).z; }; assert(z(60) > z(0) && z(0) > z(-60)); });
test('positive sidespin curves to the player\'s right, then kicks left off the racket', () => {
  const curve = (b) => b.bounce.s[3] - b.s0[3]; assert(curve(B.right) > 0.3 && curve(B.left) < -0.3);
  const s = [0, 1, 1.5, 0, 0, 5, 0, 55 * P.C.RPS, 0]; assert(P.hit(s, [0, 0, -1], [0, 0, -1], 0.6)[3] < -0.5);
});
test('vertical racket: topspin climbs, backspin drops', () => { const v = (t) => P.hit([0, 1, 1.5, 0, 0, 5, t * P.C.RPS, 0, 0], [0, 0, -1], [0, 0, -1], 0.6)[4]; assert(v(60) > 1 && v(-60) < -1); });
test('a block returns topspin and fails against backspin', () => { assert.equal(play(B.top, 'block').out.result, 'in'); assert.notEqual(play(B.back, 'block').out.result, 'in'); });
test('push and lift both return backspin', () => { for (const s of ['push', 'lift']) assert.equal(play(B.back, s).out.result, 'in'); });
test('reading backspin as topspin puts a push short of the net', () => assert(['own', 'net'].includes(play(B.back, 'push', { main: 'top', dir: 'none', heavy: true }).out.result)));
test('missing the sidespin moves the landing spot sideways', () => { const a = play(B.right, 'drive').s1, b = play(B.right, 'drive', { main: 'top', dir: 'none', heavy: true }).s1; assert(P.flight(b).x < P.flight(a).x - 0.15); });
test('a smash is a good choice only for the high ball', () => { const f = (b) => K.rateShot(b, 'smash', 'F', 1).fit; assert(f(B.high) > 0.5 && f(B.back) < 0.3 && f(B.top) < 0.3); });
test('a short backspin ball bounces twice', () => assert(B.short.double));
test('every serve can be served legally and lands on the table', () => { for (const s of D.serves) for (let i = 0; i < 4; i++) { const b = K.makeBall(K.makeSpec({ serve: [s.id], fake: true })); assert(['in'].includes(b.out.result), s.id + ' ' + b.out.result); } });
test('every challenge ball can be returned by at least one good shot', () => { for (const l of D.levels) for (const g of l.gen || []) { let ok = 0; for (let i = 0; i < 2; i++) { const b = K.makeBall(K.makeSpec(g)); if (b.out.result !== 'in') continue; const wing = K.autoWing(P.at(b.sim.frames, b.tPeak)[0], 1); if (K.options(b, wing, 1)[0].fit > 0.3) ok++; } assert(ok, l.id); } });
test('left-handers get mirrored results', () => assert.equal(K.resolve(B.top, K.perfect(B.top, 'loop', 'F', -1)).out.result, 'in'));
test('a contact worked out backwards gives the same ball when played forwards', () => { const w = P.spinVec(-30, -30, 0), q = P.solveContactServe([-0.45, 0.93, 1.5], 5, w, { x: 0, z: -0.45 }); assert(P.len(q.spin) > 35 * P.C.RPS); const c = P.contactFor([0, P.DROP, 0], q.s.slice(3, 6), q.spin, 0.62), s = P.hit([0, 1, 0, 0, P.DROP, 0, 0, 0, 0], c.n, c.V, 0.62); for (let i = 3; i < 9; i++) assert(Math.abs(s[i] - q.s[i]) < (i < 6 ? 0.05 : 5), i + ''); });
test('serve spin stays within what has been measured in elite play (up to 83 turns/s)', () => { for (const s of D.serves) for (let i = 0; i < 6; i++) { const b = K.makeBall(K.makeSpec({ serve: [s.id], skill: 0.95 })), r = Math.hypot(b.s0[6], b.s0[7], b.s0[8]) / P.C.RPS; assert(r < 83, s.id + r); } });
test('a ball bends away from the brush: racket across to the server\'s left bends it to the receiver\'s left', () => { const r = K.labContact({ x: 0, y: 0, dir: 180, speed: 7, solid: 0.5, spot: 0, ball: 'serve' }); assert(r.side < -10); });
test('the tip gives more spin than the handle with the same swing', () => { const f = (spot) => K.labContact({ x: 0, y: -0.75, dir: -90, speed: 6, solid: 0.12, spot, ball: 'serve' }).rps; assert(f(1) > f(0) && f(0) > f(-1)); });
test('every contact lab goal has a solution', () => { for (const g of K.GOALS) { const o = K.labSolve(g), r = K.labContact(o); assert(g.ok(r, o), g.id + ' ' + JSON.stringify([r.out.result, r.top, r.side, r.rps, r.bounces, o])); } });
test('sidespin shots really add sidespin, both ways', () => { const f = (id, b) => play(b, id).sideOut; assert(f('hook', B.top) < -15 && f('fade', B.top) > 15); assert(f('banana', B.short) > 15 && f('strawberry', B.short) < -15); assert(Math.abs(f('sidepush', B.back)) > 12); });
// ---- movement ----
const against = { push: 'back', drop: 'short', sidepush: 'back', lift: 'back', flick: 'short', banana: 'short', strawberry: 'short', smash: 'high' };
const strokes = () => { const out = []; for (const s of D.shots) for (const w of s.wings) { const b = B[against[s.id] || 'top'], r = K.resolve(b, K.perfect(b, s.id, w, 1)); out.push([s.id + w, { p: r.real.slice(0, 3), n: r.pose.n, V: r.pose.V, spot: r.spot, wing: w, shot: s.id }, r.body]); } for (const s of D.serves) { const b = K.makeBall(K.makeSpec({ serve: [s.id], skill: 0.8 })), p = P.flip(b.s0).slice(0, 3); out.push([s.id + ' serve', { p, n: b.contact.n, V: b.contact.V, spot: b.contact.spot, wing: s.id === 'backhandserve' ? 'B' : 'F', serve: true, type: s.id }, M.serveRoot(s.id, p, 1)]); } return out; };
const built = strokes().map(([id, st, at]) => ({ id, st, at, m: M.build(st, at) })), touch = (q, t) => { const f = M.fk(q.m.at(t), M.gripAt(q.m.grip)).bat; return { R: f.R, c: M.app(f.R, q.m.meet[0], 0.0067 * q.m.side, q.m.meet[1], f.c) }; };
test('the racket is where the ball is at contact, at the right angle and speed, in every shot and serve', () => { for (const q of built) { const n = M.unit(q.st.n), h = touch(q, 0), want = [q.st.p[0] - n[0] * 0.02 - q.at.x, q.st.p[1] - n[1] * 0.02, q.st.p[2] - n[2] * 0.02 - q.at.z], e = 0.0005, v = M.sub(touch(q, e).c, touch(q, -e).c).map((x) => x / 2 / e); assert(M.len(M.sub(h.c, want)) < 0.005, q.id + ' gap'); assert(M.dot([h.R[1], h.R[4], h.R[7]], n) * q.m.side > 0.999, q.id + ' angle'); assert(M.len(M.sub(v, q.st.V)) < 0.6, q.id + ' speed'); } });
test('no joint goes past what a body can do', () => { for (const q of built) for (let t = -0.5; t < 0.5; t += 0.02) q.m.at(t).forEach((v, i) => { if (i > 2 && i < 14) assert(v > M.LIMIT[i][0] - 8 && v < M.LIMIT[i][1] + 8, `${q.id} joint ${i} ${v.toFixed(0)} at ${t.toFixed(2)}`); }); });
console.log(`\n${n} checks passed`);
