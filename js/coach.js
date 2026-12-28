/* The coach: builds incoming balls, works out what a stroke does, and explains the result.
   Diagnosis is done by re-simulating the shot with one mistake fixed at a time. */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {}), P = TT.phys, D = TT.data, C = P.C, { clamp, DEG } = P;
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const val = (v) => (Array.isArray(v) ? rnd(v[0], v[1]) : v || 0);
  const DEPTH = { short: 0.42, half: 0.88, long: 1.14 };

  // ---- incoming balls ----
  /* spec: {kind:'stroke'|'serve', top, side, cork, speed, x, z, disguise, serve, fromX} (player's view, z>0). */
  function makeSpec(g, hand) {
    if (g.serve) {
      const sv = D.serve(pick(g.serve)), h = 1; // the computer is right-handed
      const q = 0.62 + 0.4 * (g.skill == null ? 0.75 : g.skill); let top = sv.top * q * rnd(0.85, 1.15), side = sv.side * q * h * rnd(0.85, 1.15), fake = ''; // better servers put more on the ball
      if (g.fake && sv.fake) {
        if (sv.id === 'dead') fake = 'back';
        else if (Math.random() < 0.55) { fake = top < 0 ? 'back' : 'top'; if (sv.id === 'shovel') top = rnd(-3, 3); else if (Math.random() < 0.25) { top = rnd(-3, 3); side *= 0.12; } else top = -top * 0.7; }
      }
      const long = sv.id === 'fast' || Math.random() < 0.35;
      return { kind: 'serve', serve: sv.id, top, side, cork: sv.cork || 0, speed: sv.id === 'fast' ? 8 : 5, x: rnd(-0.5, 0.5), z: long ? 1.15 : rnd(0.4, 0.65), disguise: fake, fromX: 0.45 };
    }
    const x = g.wide ? g.wide * (hand || 1) * rnd(0.5, 0.64) : rnd(-0.55, 0.55);
    return { kind: 'stroke', top: val(g.top), side: val(g.side), cork: val(g.cork), speed: val(g.speed), x, z: DEPTH[g.depth] + rnd(-0.06, 0.06), disguise: g.disguise || '', fromX: rnd(-0.35, 0.35) };
  }

  /* Turn a spec into a flying ball. origin = where the computer strikes it (player's view). */
  function makeBall(spec) {
    const w = P.spinVec(spec.top, spec.side, -(spec.cork || 0)), target = { x: -spec.x, z: -spec.z };
    const back = spec.kind === 'serve' ? 1.55 : spec.depthFrom || (spec.top > 60 ? 1.95 : Math.abs(spec.z) < 0.7 ? 1.3 : 1.65);
    const y = spec.kind === 'serve' ? 0.93 : spec.top > 60 ? 0.86 : 0.98;
    const p = [-(spec.fromX || 0), y, back];
    const L = spec.kind === 'serve' ? P.solveContactServe(p, spec.speed, w, target) : P.solveLaunch(p, spec.speed, w, target, spec.arc);
    // The racket that made this ball. For a rally ball, assume a medium ball was coming at them.
    const c = L.n ? L : P.contactFor([0, -0.5, 4.5], L.s.slice(3, 6), w, 0.62), b = fromState(P.flip(L.s), spec, spec.kind === 'serve');
    b.contact = { n: c.n, V: c.V, spot: spec.kind === 'serve' ? serveSpot(L.s) : 0.3 }; return b;
  }
  // Which part of the blade a server uses for this spin: tip for backspin, further up for side-topspin, by the handle for a dead ball.
  function serveSpot(s) { const top = -s[6] / C.RPS, side = Math.abs(s[7]) / C.RPS; if (Math.hypot(top, side) < 14) return -0.75; return top < -15 ? 0.75 : top > 15 ? 0 : 0.4; }

  /* Contact in words and as a point on two dials, from behind the player who hits it.
     x, y: where the racket touches the ball (-1 to 1, right and up). dx, dy: where the brush goes. */
  function contactOf(n, V, spot) {
    const vn = V[0] * n[0] + V[1] * n[1] + V[2] * n[2], t = V.map((c, i) => c - vn * n[i]), sp = P.len(V) || 1, thin = P.len(t) / sp, x = -n[0], y = -n[1];
    // On the ball's own surface: 'up' runs over the top, 'down' runs under it.
    const B = faceAxes(n), a = t[0] * B.r[0] + t[1] * B.r[1] + t[2] * B.r[2], b = t[0] * B.u[0] + t[1] * B.u[1] + t[2] * B.u[2], l = Math.hypot(a, b) || 1;
    const part = y > 0.8 ? 'Top' : y > 0.25 ? 'Upper back' : y > -0.25 ? 'Back' : y > -0.75 ? 'Lower back' : 'Underneath', sd = x > 0.28 ? ', right side' : x < -0.28 ? ', left side' : '';
    const way = [b > l * 0.38 ? 'up' : b < -l * 0.38 ? 'down' : '', a > l * 0.38 ? 'to the right' : a < -l * 0.38 ? 'to the left' : ''].filter(Boolean).join(' and ');
    return { x, y, dx: a / l, dy: b / l, thin, spot: spot || 0, speed: sp, where: part + sd, brush: thin < 0.45 ? 'Mostly a solid hit' : `${thin > 0.85 ? 'Thin brush' : 'Brush'} ${way}`, blade: spot > 0.55 ? 'Near the tip' : spot > 0.2 ? 'Tip half' : spot > -0.25 ? 'Middle' : 'Near the handle' };
  }
  function faceAxes(n) { const un = (v) => { const l = P.len(v) || 1; return v.map((c) => c / l); }, r = un([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]), u = [n[2] * r[1] - n[1] * r[2], n[0] * r[2] - n[2] * r[0], n[1] * r[0] - n[0] * r[1]]; return { r, u: u[1] < 0 ? u.map((c) => -c) : u }; }

  // ---- contact lab: you set the contact, the physics decides what comes out ----
  /* o: {x, y (point on the ball), dir (brush angle, degrees, 0 = right, 90 = up), speed (racket middle, m/s), solid (0.05 thin to 1 flat), spot, ball} */
  const LABBALL = { top: { top: 55, speed: 8 }, back: { top: -42, speed: 5 }, none: { speed: 6 } }, cache = {};
  function labIn(kind) { return cache[kind] || (cache[kind] = makeBall(Object.assign({ kind: 'stroke', top: 0, side: 0, x: 0.25, z: 1.12, fromX: 0 }, LABBALL[kind]))); }
  function labContact(o) {
    const l = Math.max(1, Math.hypot(o.x, o.y) / 0.97), n = [-o.x / l, -o.y / l, 0]; n[2] = -Math.sqrt(Math.max(0, 1 - n[0] * n[0] - n[1] * n[1]));
    const B = faceAxes(n), a = o.dir * DEG, serve = o.ball === 'serve', whip = serve ? 0.9 : 0.35, sp = o.speed * P.spotSpeed(o.spot, whip), k = Math.sqrt(1 - o.solid * o.solid);
    const V = [0, 1, 2].map((i) => sp * (k * (Math.cos(a) * B.r[i] + Math.sin(a) * B.u[i]) + o.solid * n[i])), b = serve ? null : labIn(o.ball), t = b && b.tPeak;
    const s = serve ? [-0.45, 0.93, 1.5, 0, P.DROP, 0, 0, 0, 0] : P.at(b.sim.frames, t).slice(), s1 = P.hit(s, n, V, P.spotLive(serve ? 0.62 : 0.6, o.spot)), miss = s1[3] === s[3] && s1[5] === s[5];
    const sim = P.simulate(s1, { maxT: 2.6 }), out = miss ? { result: 'miss' } : P.outcome(sim, 1, serve), x = sim.events.find((e) => e.type === 'cross'), top = -s1[6] / C.RPS, side = s1[7] / C.RPS;
    return { n, V, s, s1, b, t, sim, out, serve, top, side, rps: Math.hypot(s1[6], s1[7], s1[8]) / C.RPS, speed: P.len(s1.slice(3, 6)), at: sp, clear: x ? x.s[1] - C.R - C.H - C.NET : -1, bounces: sim.events.filter((e) => e.type === 'table' && e.side === -1).length };
  }
  function labFrom(n, V, spot, ball) { const c = contactOf(n, V, spot), q = V[0] * n[0] + V[1] * n[1] + V[2] * n[2]; return { x: c.x, y: c.y, dir: Math.atan2(c.dy, c.dx) / DEG, speed: c.speed / P.spotSpeed(spot, ball === 'serve' ? 0.9 : 0.35), solid: clamp(q / c.speed, 0.03, 1), spot, ball }; }
  const legal = (r) => r.out.result === 'in';
  const GOALS = [
    { id: 'back', ball: 'serve', name: 'Heavy short backspin', want: 'A legal serve with 35 turns/s of backspin that bounces twice on their side.', tip: 'Touch the ball low, brush down and under it, thin contact, near the tip.', ok: (r) => legal(r) && r.top < -35 && Math.abs(r.side) < 15 && r.bounces > 1, make: [-46, 0, 0.75, 4.4], z: -0.32 },
    { id: 'pend', ball: 'serve', name: 'Pendulum side-backspin', want: 'At least 20 of backspin and 25 of sidespin bending to the receiver\'s left.', tip: 'Touch the lower left of the ball and brush down past it.', ok: (r) => legal(r) && r.top < -20 && r.side < -25, make: [-36, -40, 0.75, 5] },
    { id: 'rev', ball: 'serve', name: 'Reverse pendulum', want: 'The same serve with the sidespin turned round: 25 bending to the receiver\'s right.', tip: 'Mirror it: touch the lower right of the ball.', ok: (r) => legal(r) && r.top < -15 && r.side > 25, make: [-32, 42, 0.75, 5] },
    { id: 'stop', ball: 'serve', name: 'Side-topspin', want: 'At least 12 of topspin with 25 of sidespin, either way.', tip: 'Touch the side of the ball above its middle, further up the blade.', ok: (r) => legal(r) && r.top > 12 && Math.abs(r.side) > 25, make: [28, -40, 0, 5.5], z: -0.8 },
    { id: 'dead', ball: 'serve', name: 'The fake', want: 'Swing at 7 m/s or more, but give the ball less than 8 turns/s.', tip: 'Meet it near the handle, more solid, and touch the back of the ball.', ok: (r, o) => legal(r) && r.rps < 8 && o.speed >= 7, make: [0, 0, -1, 5.5] },
    { id: 'block', ball: 'top', name: 'Tame a topspin ball', want: 'Land it back on their side.', tip: 'Topspin climbs off the racket. Touch above the middle, with hardly any swing.', ok: legal, shot: 'block' },
    { id: 'open', ball: 'back', name: 'Open up on backspin', want: 'Land it with at least 35 turns/s of topspin.', tip: 'Brush steeply up the back of the ball, thin and fast.', ok: (r) => legal(r) && r.top > 35, shot: 'lift' },
    { id: 'hook', ball: 'top', name: 'Bend a loop', want: 'Land a topspin ball with 25 turns/s of sidespin, either way.', tip: 'Touch the side of the ball and brush up and round it.', ok: (r) => legal(r) && Math.abs(r.side) > 25, shot: 'hook' },
  ];
  function labSolve(g) {
    if (g.make) { const m = g.make, q = P.solveContactServe([-0.45, 0.93, 1.5], m[3], P.spinVec(m[0], m[1], 0), { x: 0, z: g.z || -0.45 }, P.spotLive(0.62, m[2])); return labFrom(q.n, q.V, m[2], 'serve'); }
    const b = labIn(g.ball), s = P.at(b.sim.frames, b.tPeak), sh = D.shot(g.shot), q = P.solveStroke(s, Object.assign({}, sh, { e: P.spotLive(0.6, sh.spot) }), { x: 0, z: sh.z }, 1); return labFrom(q.n, q.V, sh.spot, g.ball);
  }

  function fromState(s0, spec, serve) {
    const sim = P.simulate(s0, { maxT: 2.6 }), out = P.outcome(sim, -1, serve);
    const b = { s0, spec, sim, serve: !!serve, out, launch: Math.hypot(s0[3], s0[4], s0[5]) };
    if (out.result === 'in') Object.assign(b, windowOf(sim));
    return b;
  }

  // The time window in which the player may hit: after the bounce, before a second bounce or the floor.
  function windowOf(sim) {
    const ev = sim.events, i = ev.findIndex((e) => e.type === 'table' && e.side === 1), tb = ev[i].t;
    const next = ev.slice(i + 1).find((e) => e.type === 'table' || e.type === 'floor' || e.type === 'net');
    const tEnd = (next ? next.t : sim.end) - 0.01; let tPeak = tb, top = -9, tLow = tEnd;
    for (const f of sim.frames) if (f.t >= tb && f.t <= tEnd) {
      if (f.s[1] > top) { top = f.s[1]; tPeak = f.t; }
      if (f.t > tPeak && f.s[1] < C.H - 0.28 && f.t < tLow) tLow = f.t;
    }
    const second = !!next && next.type === 'table';
    return { tb, tPeak, tLow, tEnd, peak: top - C.H, bounce: ev[i], double: second };
  }
  const timeAt = (b, u) => (u <= 1 ? b.tb + 0.025 + (b.tPeak - b.tb - 0.025) * clamp(u, 0, 1) : b.tPeak + (b.tLow - b.tPeak) * (clamp(u, 1, 2) - 1));
  const phaseAt = (b, t) => (t <= b.tPeak ? clamp((t - b.tb - 0.025) / Math.max(0.01, b.tPeak - b.tb - 0.025), 0, 1) : 1 + (t - b.tPeak) / Math.max(0.01, b.tLow - b.tPeak));

  // ---- reading spin ----
  const truth = (b) => {
    const w = b.preSpin || [b.s0[6], b.s0[7], b.s0[8]], top = w[0] / C.RPS, side = w[1] / C.RPS, m = Math.max(Math.abs(top), Math.abs(side));
    return { top, side, main: top > 8 ? 'top' : top < -8 ? 'back' : 'none', dir: side > 12 ? 'right' : side < -12 ? 'left' : 'none', heavy: m > 38, rps: Math.hypot(top, side) };
  };
  const MAIN = { top: 'topspin', back: 'backspin', none: 'no topspin or backspin' };
  function spinName(r) {
    const s = r.dir === 'none' ? '' : `sidespin curving ${r.dir}`;
    if (r.main === 'none' && !s) return 'no-spin';
    const h = r.heavy ? 'heavy ' : 'light ';
    return r.main === 'none' ? h + s : h + MAIN[r.main] + (s ? ' with ' + s : '');
  }

  // The ball the player THINKS is there: the real flight, but with the spin they read.
  function believed(b, read, t) {
    const real = P.at(b.sim.frames, t), tr = truth(b);
    const mag = (ok, v, sign, lo, hi) => (sign === 0 ? 0 : ok && read.heavy === tr.heavy ? v : sign * (read.heavy ? hi : lo));
    const ok1 = read.main === tr.main, ok2 = read.dir === tr.dir;
    if (ok1 && ok2 && (read.heavy === tr.heavy || (tr.main === 'none' && tr.dir === 'none'))) return real.slice();
    const top = read.main === 'none' ? (ok1 ? tr.top : 0) : mag(ok1, tr.top, read.main === 'top' ? 1 : -1, 25, 75);
    const side = read.dir === 'none' ? (ok2 ? tr.side : 0) : mag(ok2, tr.side, read.dir === 'right' ? 1 : -1, 25, 55);
    const pre = b.bounce.pre.slice(); pre[6] = top * C.RPS; pre[7] = side * C.RPS; pre[8] = b.bounce.pre[8]; P.bounce(pre);
    const s = real.slice(); s[6] = pre[6]; s[7] = pre[7]; s[8] = pre[8]; return s;
  }

  // ---- body position ----
  const wingFor = (shot, wing) => (shot.wings === 'F' ? 'F' : shot.wings === 'B' ? 'B' : wing);
  // Where the feet should be to meet a ball at p on this wing. h = +1 right-hander, -1 left-hander.
  function idealStance(p, wing, h) {
    return { x: p[0] + (wing === 'F' ? -0.5 : 0.1) * h, z: Math.max(1.56, p[2] + (wing === 'F' ? 0.32 : 0.45)) };
  }
  const home = (h) => ({ x: -0.22 * h, z: 2.0 });
  function autoWing(x, h) { return x * h > -0.12 ? 'F' : 'B'; }

  function bestFoot(from, to, wing, h) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
    if (d < 0.16) return 'stay';
    if (wing === 'F' && dx * h < -0.3 && to.x * h < -0.45 && Math.abs(dz) < Math.abs(dx)) return 'pivot';
    if (Math.abs(dz) > Math.abs(dx) && d > 0.3) return dz < 0 ? 'stepin' : 'stepback';
    return d <= 0.5 ? 'onestep' : d <= 1.15 ? 'shuffle' : 'crossover';
  }
  function footOK(id, from, to, wing, h) {
    const f = D.foot(id), dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), best = bestFoot(from, to, wing, h);
    if (id === best) return true;
    if (d > f.max + 0.05) return false;
    if (id === 'crossover') return d > 0.9;
    if (id === 'shuffle') return d > 0.3 && Math.abs(dx) > Math.abs(dz) * 0.7;
    if (id === 'onestep') return d <= 0.5;
    if (id === 'stepin') return dz < -0.15 && Math.abs(dz) > Math.abs(dx) * 0.6;
    if (id === 'stepback') return dz > 0.15 && Math.abs(dz) > Math.abs(dx) * 0.6;
    return false;
  }
  // How far this footwork really gets you in the time you have.
  function travel(id, from, to, time) {
    const f = D.foot(id), dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
    const k = d < 1e-6 ? 1 : Math.min(1, f.max / d, (f.speed * Math.max(0.05, time)) / d);
    return { x: from.x + dx * k, z: from.z + dz * k, short: k < 0.98 };
  }

  // ---- the stroke ----
  /* plan: {read, shot, wing, u|t, target{x,z}, power, tilt (deg, null = set from read), foot, stand{x,z}, from{x,z}, live, moveTime}
     fix: names of mistakes to remove, used for the diagnosis. */
  function resolve(b, plan, fix) {
    fix = fix || {};
    const h = plan.hand || 1, shot = fix.shot ? D.shot(fix.shot) : D.shot(plan.shot), wing = wingFor(shot, fix.wing || plan.wing);
    let u = plan.t != null ? phaseAt(b, plan.t) : plan.u; if (fix.timing) u = shot.u;
    const t = fix.timing || plan.t == null ? timeAt(b, u) : clamp(plan.t, b.tb + 0.01, b.tEnd);
    const real = P.at(b.sim.frames, t), bel = (fix.read ? real : believed(b, plan.read, t)).slice();
    // Every shot carries its own habit: push, drop and lift expect backspin, so the racket stays too open for anything else.
    const main = fix.read ? truth(b).main : plan.read.main; if (['push', 'drop', 'lift'].includes(shot.id)) bel[6] -= (main === 'top' ? 40 : main === 'none' ? 16 : 0) * C.RPS;
    const my = h < 0 && shot.side ? Object.assign({}, shot, { side: -shot.side }) : shot;
    const sol = P.solveStroke(bel, my, plan.target, plan.power);
    const ideal = idealStance(real, wing, h), moveTime = plan.moveTime != null ? plan.moveTime : t * 0.75;
    const body = plan.live ? plan.stand : travel(plan.foot, plan.from, plan.stand, moveTime);
    const off = { x: ideal.x - body.x, z: ideal.z - body.z }, dist = fix.position ? 0 : Math.hypot(off.x, off.z);
    let tilt = plan.tilt == null || fix.angle ? sol.tilt : plan.tilt * DEG, yaw = sol.yaw, speed = sol.speed;
    const ex = clamp(dist - 0.24, 0, 0.6), whiff = dist > 0.78;
    // Out of position: the arm is stretched or cramped, so the racket is slower and turned off line.
    const reach = ((real[0] - body.x) * h) * (wing === 'F' ? 1 : -1), stretched = reach > (wing === 'F' ? 0.5 : -0.1) || body.z - real[2] > (wing === 'F' ? 0.32 : 0.45);
    if (ex > 0) { speed *= 1 - ex * 0.55; tilt += (stretched ? 1 : -1) * ex * 34 * DEG; yaw += Math.sign(off.x || 1) * ex * 0.35; }
    if (shot.id === 'smash') tilt -= clamp((0.6 - b.peak) * 30, 0, 12) * DEG; // a low ball leaves no straight line over the net
    const du = u - shot.u, tx = Math.sign(du) * Math.max(0, Math.abs(du) - 0.35);
    if (tx) { speed *= 1 - Math.min(0.3, Math.abs(tx) * 0.3); tilt += (tx < 0 ? 1 : -1) * Math.min(1, Math.abs(tx)) * 15 * DEG; }
    // Reaching meets the ball near the tip, being cramped meets it by the handle: both are deader than the middle.
    const off0 = clamp((stretched ? 1 : -1) * ex * 2.4, -1, 1), spot = clamp(shot.spot + off0, -1, 1);
    const pose = P.pose(my, tilt, yaw, speed), s1 = whiff ? null : P.hit(real, pose.n, pose.V, P.spotLive(shot.e, off0)); pose.spot = spot;
    const r = { b, plan, spot, shot, wing, t, u, real, sol, pose, body, ideal, dist, stretched, whiff, du, s1 };
    if (whiff) { r.out = { result: 'miss' }; return r; }
    r.sim = P.simulate(s1, { maxT: 2.6 }); r.out = P.outcome(r.sim, 1, false);
    const cross = r.sim.events.find((e) => e.type === 'cross');
    r.clear = cross ? cross.s[1] - C.R - C.H - C.NET : -1; r.speedOut = Math.hypot(s1[3], s1[4], s1[5]); r.topOut = -s1[6] / C.RPS;
    r.sideOut = s1[7] / C.RPS;
    return r;
  }

  /* No-spin: from a push that works, turn the swing until it runs along the line the racket faces plus just enough brush to stop the ball turning.
     Tries small changes of angle and speed and keeps the legal ball with the least spin. */
  function flatHit(s, pose, h) {
    let best = null; const yaw = Math.atan2(pose.n[0], -pose.n[2]);
    for (let tilt = 4; tilt <= 48; tilt += 4) for (let elev = -30; elev <= 36; elev += 6) for (let v = 1; v <= 5; v += 0.5) {
      const a = tilt * DEG, e = elev * DEG, n = [Math.sin(yaw) * Math.cos(a), Math.sin(a), -Math.cos(yaw) * Math.cos(a)], V = [Math.sin(yaw) * Math.cos(e) * v, Math.sin(e) * v, -Math.cos(yaw) * Math.cos(e) * v], s1 = P.hit(s, n, V, 0.62), spin = Math.hypot(s1[6], s1[7], s1[8]) / C.RPS; if (spin > (best ? best.spin : 9)) continue;
      const sim = P.simulate(s1, { maxT: 2.2 }), out = P.outcome(sim, 1, false), x = sim.events.find((q) => q.type === 'cross'); if (out.result !== 'in' || !x || x.s[1] - C.H - C.NET > 0.24) continue; best = { spin, n, V, sim, out };
    } return best || { spin: 99, n: pose.n, V: pose.V, sim: P.simulate(P.hit(s, pose.n, pose.V, 0.6), { maxT: 2.2 }) };
  }

  const DEF = (shot) => ({ x: 0, z: shot.z });
  // A plan that does everything right with a given shot.
  function perfect(b, shotId, wing, h, from, target) {
    const shot = D.shot(shotId), tr = truth(b); wing = wingFor(shot, wing);
    const s = P.at(b.sim.frames, timeAt(b, shot.u)), st = idealStance(s, wing, h);
    return { read: { main: tr.main, dir: tr.dir, heavy: tr.heavy }, shot: shotId, wing, u: shot.u, target: target || DEF(shot), power: 1, tilt: null, hand: h, from: from || st, stand: st, foot: bestFoot(from || st, st, wing, h), live: true };
  }

  // How well does a shot suit a ball? Combines coaching sense with the simulated margin for error.
  function suits(b, shot, at) {
    const tr = truth(b), sp = Math.hypot(at[3], at[4], at[5]), short = b.bounce.s[2] < 0.75, top = tr.top, high = b.peak;
    let k = 1; const no = (v) => { k *= v; };
    switch (shot.id) {
      case 'push': if (top > 8) no(0.15); else if (top > -8) no(0.6); if (high > 0.6) no(0.5); break;
      case 'drop': if (top > 8) no(0.15); if (!b.double) no(0.25); break;
      case 'block': if (top < 8) no(top < -8 ? 0.2 : 0.65); if (short) no(0.5); break;
      case 'punch': if (top < -8) no(0.35); if (top > 80) no(0.6); if (short) no(0.6); break;
      case 'chopblock': if (top < 25) no(0.2); else no(0.8); break;
      case 'drive': if (top < -25) no(0.5); if (short) no(0.3); if (top > 80) no(0.6); break;
      case 'loop': if (top < -20) no(0.65); if (short) no(0.15); break;
      case 'lift': if (top > 8) no(0.35); else if (top > -8) no(0.7); if (short) no(0.15); break;
      case 'counterloop': if (top < 45) no(0.35); if (short) no(0.2); break;
      case 'hook': if (short) no(0.15); if (Math.abs(at[0]) < 0.4) no(0.6); if (top < -20) no(0.6); no(0.9); break;
      case 'fade': if (short) no(0.15); if (top < -20) no(0.6); no(0.8); break;
      case 'strawberry': if (!short) no(0.35); no(0.75); break;
      case 'sidepush': if (top > 8) no(0.15); else if (top > -8) no(0.5); if (high > 0.6) no(0.5); no(0.85); break;
      case 'sideblock': if (top < 20) no(0.2); if (short) no(0.5); no(0.8); break;
      case 'flick': if (!short) no(0.35); if (top < -45) no(0.5); break;
      case 'banana': if (!short) no(0.35); break;
      case 'smash': if (high < 0.6) no(0.2); break;
      case 'chop': if (short || top < 20) no(0.15); else no(0.65); break;
      case 'fish': if (short || sp < 6) no(0.25); else no(0.7); break;
      case 'lob': if (short || sp < 8) no(0.12); else no(0.5); break;
    }
    return k;
  }
  function rateShot(b, shotId, wing, h, target) {
    const plan = perfect(b, shotId, wing, h, null, target), r = resolve(b, plan);
    let ok = 0; const tilts = [-6, -3, 3, 6];
    if (r.out.result === 'in') for (const d of tilts) if (resolve(b, Object.assign({}, plan, { tilt: r.pose.tilt / DEG + d })).out.result === 'in') ok++;
    const margin = r.out.result === 'in' ? 0.4 + 0.15 * ok : 0;
    const k = suits(b, r.shot, r.real), popup = r.clear > (r.shot.maxClear || 0.32) + 0.12 ? 0.7 : 1;
    return { id: shotId, shot: r.shot, wing: r.wing, r, plan, margin, fit: k * margin * popup, tilt: r.pose.tilt / DEG };
  }
  function options(b, wing, h) {
    if (b._opt && b._opt.k === wing + h) return b._opt.v;
    const v = D.shots.map((s) => rateShot(b, s.id, wing, h)).sort((a, c) => c.fit - a.fit);
    b._opt = { k: wing + h, v }; return v;
  }
  // What goes wrong with this shot if you misread the ball? Always simulated, never scripted.
  function misreads(b, shotId, wing, h) {
    const tr = truth(b), out = [], plan = perfect(b, shotId, wing, h);
    const alts = [{ main: 'top', dir: tr.dir }, { main: 'back', dir: tr.dir }, { main: 'none', dir: tr.dir }].filter((a) => a.main !== tr.main);
    if (tr.dir !== 'none') alts.push({ main: tr.main, dir: 'none' });
    for (const a of alts) {
      const read = { main: a.main, dir: a.dir, heavy: true }, r = resolve(b, Object.assign({}, plan, { read }));
      out.push({ read, r, label: a.dir !== tr.dir ? 'If you miss the sidespin' : `If you read ${a.main === 'none' ? 'no-spin' : MAIN[a.main]}`, text: RESULT[r.out.result](r) });
    }
    return out;
  }

  const RESULT = {
    in: (r) => (r.clear > (r.shot.maxClear || 0.32) + 0.1 ? 'it lands, but pops up high' : 'it still lands'),
    net: () => 'into the net', long: () => 'off the end of the table', wide: () => 'off the side of the table', own: () => 'short, before it reaches the net', miss: () => 'past your racket',
  };

  // ---- feedback ----
  function cues(b) {
    const t = truth(b), a = [];
    if (b.spec && b.spec.disguise) a.push(b.spec.disguise === 'back' ? 'The swing copied backspin, but the brush at contact was different. Freeze the replay at contact to see it.' : 'The follow-through was a decoy. Only the direction at contact counts.');
    if (t.main === 'top') a.push('The racket brushed up the back of the ball.', 'The ball dipped in flight and kicked forward off the table.');
    if (t.main === 'back') a.push('The racket sliced down and under the ball.', 'The ball floated, then slowed down and stayed low after the bounce.');
    if (t.main === 'none') a.push('There was little brushing at contact, and the mark on the ball hardly rolled forwards or backwards.');
    if (t.dir !== 'none') a.push(`The racket brushed across to your ${t.dir === 'right' ? 'left' : 'right'}, so the flight bent to your ${t.dir}. Off your racket it kicks ${t.dir === 'right' ? 'left' : 'right'}.`);
    return a;
  }

  function review(b, plan, r) {
    const tr = truth(b), h = plan.hand || 1, items = [], good = r.out.result === 'in';
    const q = { main: plan.read.main === tr.main, dir: plan.read.dir === tr.dir, heavy: (tr.main === 'none' && tr.dir === 'none') || plan.read.heavy === tr.heavy };
    const readOK = q.main && q.dir;
    items.push({ k: 'Spin read', ok: readOK ? (q.heavy ? 2 : 1) : 0, text: readOK ? (q.heavy ? `Correct: ${spinName(tr)}.` : `Right type, wrong amount. It was ${tr.heavy ? 'heavier' : 'lighter'} than you read.`) : `You read ${spinName(plan.read)}. It was ${spinName(tr)}.` });
    const opts = options(b, plan.wing, h), mine = opts.find((o) => o.id === plan.shot), top = opts[0];
    const shotOK = mine.fit >= Math.min(0.55, top.fit * 0.75) ? 2 : mine.fit >= 0.3 ? 1 : 0;
    items.push({ k: 'Shot choice', ok: shotOK, text: shotOK === 2 ? `${r.shot.name} suits this ball.` : shotOK ? `${r.shot.name} can work, but ${top.shot.name.toLowerCase()} has more margin.` : `${r.shot.name} is a poor match here. ${clash(r, b)}` });
    const posOK = r.dist < 0.26 ? 2 : r.dist < 0.45 ? 1 : 0; let ft, neat = true;
    if (plan.live) ft = posOK === 2 ? 'You were in the right place.' : `You were ${Math.round(r.dist * 100)} cm from the ideal spot: ${r.stretched ? 'reaching' : 'cramped'}.`;
    else {
      const right = neat = footOK(plan.foot, plan.from, r.ideal, r.wing, h), bf = D.foot(bestFoot(plan.from, r.ideal, r.wing, h));
      ft = posOK === 2 ? (right ? `${D.foot(plan.foot).name} got you there in balance.` : `You arrived, but ${bf.name.toLowerCase()} fits this move better.`)
        : `You ended ${Math.round(r.dist * 100)} cm from the ideal spot, ${r.stretched ? 'reaching for the ball' : 'cramped by it'}. ${bf.id === plan.foot ? 'Stand closer to the marked spot.' : 'Try ' + bf.name.toLowerCase() + '.'}`;
    }
    items.push({ k: 'Footwork', ok: neat ? posOK : Math.min(1, posOK), text: ft });
    const ad = Math.abs(r.du), timeOK = ad < 0.36 ? 2 : ad < 0.7 ? 1 : 0;
    items.push({ k: 'Timing', ok: timeOK, text: timeOK === 2 ? 'Clean contact at the right point of the bounce.' : `Contact was too ${r.du < 0 ? 'early' : 'late'} for a ${r.shot.name.toLowerCase()}. ${r.shot.timing}` });
    const need = (r.whiff ? r.sol : resolve(b, plan, { read: 1, position: 1, timing: 1, angle: 1 }).pose).tilt / DEG, had = r.pose.tilt / DEG, da = had - need;
    const angOK = Math.abs(da) < (good ? 5 : 2) ? 2 : Math.abs(da) < 11 ? 1 : 0, say = (d) => `${Math.abs(Math.round(d))}° ${d > 0 ? 'open' : 'closed'}`;
    items.push({ k: 'Racket angle', ok: angOK, text: angOK === 2 ? `${say(had)}, just right.` : `${say(had)}. It needed about ${say(need)}, so you were ${Math.round(Math.abs(da))}° too ${da > 0 ? 'open' : 'closed'}.` });

    // Which single fix would have saved it?
    let cause = null;
    if (!good) {
      const tries = [['read', !readOK || !q.heavy], ['angle', plan.tilt != null], ['position', posOK < 2], ['timing', timeOK < 2]].filter((t) => t[1]);
      if (r.whiff) cause = timeOK < 2 && !resolve(b, plan, { timing: 1 }).whiff ? 'timing' : 'position'; // out of reach is never a spin problem
      else for (const [k] of tries) if (resolve(b, plan, { [k]: 1 }).out.result === 'in') { cause = k; break; }
      if (!cause && tries.length > 1) { const all = {}; tries.forEach((t) => (all[t[0]] = 1)); if (resolve(b, plan, all).out.result === 'in') cause = tries[0][0]; }
      if (!cause) cause = shotOK < 2 ? 'shot' : tries.length ? tries[0][0] : 'target';
    }
    const where = RESULT[r.out.result](r);
    const popped = good && r.clear > (r.shot.maxClear || 0.32) + 0.12;
    const FIX = {
      read: () => `The misread cost you this one. ${tr.main !== plan.read.main ? { top: 'Topspin climbs off your racket, so close the face.', back: 'Backspin drops off your racket, so open the face or brush upwards.', none: 'A dead ball does nothing by itself, so use a near-vertical face and add your own spin.' }[tr.main] : tr.dir !== plan.read.dir ? (tr.dir === 'none' ? 'There was no sidespin to correct for, so aim straight.' : `The ball curved ${tr.dir}, so it kicks ${tr.dir === 'right' ? 'left' : 'right'} off the racket. Aim further ${tr.dir}.`) : `Same spin, but ${tr.heavy ? 'more of it: exaggerate the angle' : 'less of it: use a calmer angle'}.`}`,
      angle: () => `${items[4].text} Change the angle by that much and this shot lands.`,
      position: () => `Your position cost you this one. ${ft}`,
      timing: () => items[3].text,
      shot: () => `The shot was the problem. ${clash(r, b)} Try ${top.shot.name.toLowerCase()} instead: ${lower(top.shot.why)}`,
      target: () => 'You asked for a very difficult target. Aim deeper into the middle, or use less power.',
    };
    const title = good ? (popped ? 'It landed, but it sits up' : !shotOK ? 'In, but risky' : r.clear < 0.1 ? 'In, low and tight' : 'In!') : { net: 'Into the net', long: 'Long', wide: 'Wide', own: r.s1 && r.s1[4] > 2.6 ? 'Popped straight up' : 'Short of the net', miss: 'Missed it' }[r.out.result];
    let main;
    if (good) main = popped ? `It cleared the net by ${Math.round(r.clear * 100)} cm. Close the racket a little, or pick a shot with more topspin, so it cannot be smashed.` : !readOK ? 'You got away with it: the read was wrong but the shot had enough margin. Do not count on that every time.' : !shotOK ? `${clash(r, b)} ${top.shot.name} is much safer here.` : r.shot.why;
    else main = FIX[cause]();
    const score = Math.round((q.main ? 20 : 0) + (q.dir ? 10 : 0) + (q.heavy ? 5 : 0) + (good ? (popped ? 22 : 32) : 0) + shotOK * 6 + posOK * 5 + timeOK * 3 + (angOK ? 5 : 0));
    return { good, popped, title, where, main, cause, items, score: Math.min(good && !shotOK ? 60 : 100, score), readOK, posOK, timeOK, shotOK, angOK, cues: cues(b), truth: tr, top };
  }
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  /* Four choices for this ball: what works, plus the mistakes people really make. */
  const TEMPT = ['block', 'push', 'drive', 'lift', 'flick', 'loop', 'smash', 'drop'];
  function choices(b, wing, h, n, allow) {
    let o = options(b, wing, h); if (allow && o.some((q) => allow(q) && q.fit > 0.3)) o = o.filter(allow); const out = [o[0].id], add = (id) => { if (!out.includes(id) && out.length < n) out.push(id); };
    const second = o.slice(1, 5).find((q) => q.fit > 0.5 && q.shot.group !== o[0].shot.group && TEMPT.includes(q.id)); if (second) add(second.id);
    const bad = TEMPT.filter((id) => o.some((q) => q.id === id && q.fit < 0.32)), main = truth(b).main; // the classic trap comes first
    for (const id of main === 'back' ? ['block', 'drive', 'smash'] : main === 'top' ? ['push', 'lift', 'drop'] : ['push', 'smash', 'drop']) if (bad.includes(id)) add(id);
    bad.forEach(add); o.forEach((q) => add(q.id)); return D.shots.filter((q) => out.includes(q.id)).map((q) => q.id);
  }
  // Where a footwork pattern takes you when chasing a target spot.
  function footSpot(id, from, to) {
    const f = D.foot(id), dx = to.x - from.x, dz = to.z - from.z, lim = (v, m) => clamp(v, -m, m);
    if (id === 'stay') return { x: from.x, z: from.z }; if (id === 'stepin') return { x: from.x + lim(dx, 0.35), z: from.z + Math.min(dz, -0.12) }; if (id === 'stepback') return { x: from.x + lim(dx, 0.35), z: from.z + Math.max(0.35, Math.min(dz, f.max)) };
    if (id === 'onestep') { const d = Math.hypot(dx, dz), k = Math.min(1, 0.45 / (d || 1)); return { x: from.x + dx * k, z: from.z + dz * k }; }
    if (id === 'shuffle') return { x: from.x + (Math.sign(dx) || 1) * clamp(Math.abs(dx), 0.4, 1), z: from.z + lim(dz, 0.3) }; return { x: from.x + (Math.sign(dx) || 1) * clamp(Math.abs(dx), 0.9, f.max), z: from.z + lim(dz, 0.35) };
  }

  // Why this shot fails against the spin that was really on the ball.
  function clash(r, b) {
    const m = truth(b).main, n = r.shot.name.toLowerCase(), up = r.s1 && r.s1[4] > 2.6, low = !up && (r.out.result === 'net' || r.out.result === 'own');
    if (m === 'back') return low ? `Backspin drops off the racket, and a ${n} does not lift it enough.` : `A ${n} is hard to control against backspin.`;
    if (m === 'top') return low ? `This ${n} aims too low for a topspin ball.` : `Topspin climbs off the racket, and a ${n} does not hold it down.`;
    return low ? `This ball brings no spin or lift of its own, so a ${n} falls short.` : `With no spin to cancel, a ${n} floats up.`;
  }

  // ---- weak areas ----
  const AREAS = {
    top: { name: 'Topspin', gen: [{ top: [35, 90], side: 0, speed: [7, 10], depth: 'long' }] },
    back: { name: 'Backspin', gen: [{ top: [-60, -28], side: 0, speed: [4, 5.5], depth: 'long' }, { top: [-45, -28], side: 0, speed: [3.7, 4], depth: 'short' }] },
    none: { name: 'No-spin', gen: [{ top: [-3, 3], side: 0, speed: [5, 7], depth: 'long', disguise: 'back' }] },
    left: { name: 'Sidespin curving left', gen: [{ top: [10, 35], side: [-60, -35], speed: [6, 8], depth: 'long' }, { top: [-40, -25], side: [-55, -35], speed: [4.2, 5.5], depth: 'long' }] },
    right: { name: 'Sidespin curving right', gen: [{ top: [10, 35], side: [35, 60], speed: [6, 8], depth: 'long' }, { top: [-40, -25], side: [35, 55], speed: [4.2, 5.5], depth: 'long' }] },
    serve: { name: 'Serve return', gen: [{ serve: ['pendulum', 'reverse', 'hook', 'shovel', 'dead', 'tomahawk'], fake: true }] },
    short: { name: 'Short balls', gen: [{ top: [-45, 5], side: 0, speed: [3.7, 4], depth: 'short' }] },
    wide: { name: 'Wide balls', gen: [{ top: [30, 60], side: 0, speed: [6.5, 8], depth: 'long', wide: 1 }, { top: [30, 60], side: 0, speed: [6.5, 8], depth: 'long', wide: -1 }] },
    fast: { name: 'Fast balls', gen: [{ top: [50, 110], side: 0, speed: [10, 13], depth: 'long' }] },
  };
  function areasOf(b) {
    const t = truth(b), a = [t.main]; if (t.dir !== 'none') { a.push(t.dir); if (t.main === 'none') a.shift(); }
    if (b.serve) a.push('serve'); if (b.bounce.s[2] < 0.75) a.push('short'); if (Math.abs(b.bounce.s[0]) > 0.45) a.push('wide'); if (b.launch > 9.5) a.push('fast');
    return a;
  }

  /* The computer's reply: choose a sensible shot, play it with skill-based error. */
  function reply(r, skill, shots) {
    // Rotate the player's outgoing ball so the computer sees it as an incoming one.
    const s0 = P.flip(r.s1), inc = fromState(s0, null, r.serve); if (inc.out.result !== 'in') return null;
    const cp = P.at(inc.sim.frames, inc.tPeak), wing = autoWing(cp[0], 1), tr = truth(inc);
    const pool = D.shots.filter((s) => !['lob', 'fish'].concat(skill > 0.6 ? [] : ['hook', 'fade', 'strawberry', 'sidepush', 'sideblock']).includes(s.id)).map((s) => ({ s, k: suits(inc, s, P.at(inc.sim.frames, timeAt(inc, s.u))) })).filter((o) => o.k > 0.45).sort((a, b) => b.k * rnd(0.6, 1) - a.k * rnd(0.6, 1));
    const read = { main: tr.main, dir: tr.dir, heavy: tr.heavy };
    if (Math.random() > 0.72 + skill * 0.27) { read.heavy = !read.heavy; if (Math.random() < 0.3) read.dir = 'none'; }
    const wild = (1 - skill) * 7 + 1.2 + Math.max(0, r.speedOut - 9) * 0.5 + Math.abs(cp[0]) * 2 + (shots || 0) * 0.22; // long rallies bring mistakes
    const wide = 0.3 + skill * 0.36;
    for (const o of pool.slice(0, 4)) {
      const w = wingFor(o.s, wing), plan = perfect(inc, o.s.id, w, 1, null, { x: skill > 0.6 && Math.random() < 0.6 ? pick([-wide, wide]) : rnd(-wide, wide), z: o.s.z + rnd(-0.08, 0.1) });
      plan.read = read; plan.power = 0.78 + skill * 0.3; const clean = resolve(inc, plan); if (clean.out.result !== 'in' && read.heavy === tr.heavy) continue;
      plan.tilt = clean.pose.tilt / DEG + (Math.random() + Math.random() + Math.random() - 1.5) * wild;
      return { r: resolve(inc, plan), inc };
    }
    return { r: null, inc };
  }

  TT.coach = { flatHit, contactOf, labContact, labSolve, GOALS, serveSpot, choices, footSpot, rnd, pick, makeSpec, makeBall, fromState, timeAt, phaseAt, truth, spinName, believed, idealStance, home, autoWing, bestFoot, footOK, travel, resolve, perfect, rateShot, options, misreads, review, cues, areasOf, AREAS, reply, RESULT, wingFor, DEPTH };
})(typeof window !== 'undefined' ? window : globalThis);
