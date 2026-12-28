/* Ball physics: flight (gravity, drag, Magnus), table bounce, net, racket contact, and the
   solvers that find a launch or racket pose for a wanted landing spot.
   Units: metres, seconds, radians. x = right, y = up, z = towards the player.
   The player stands at +z and hits towards -z; the computer is at -z. */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {});
  const C = {
    G: 9.81, R: 0.02, M: 0.0027, H: 0.76, HL: 1.37, HW: 0.7625, NET: 0.1525, NETOUT: 0.1525,
    DRAG: 0.2793, LIFT: 0.01489, RPS: Math.PI * 2, TABLE_MU: 0.25, RACKET_MU: 1.3,
    // DRAG = air density x ball area / (2 x mass); LIFT = air density x ball volume / mass.
  };
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const len = (a) => Math.hypot(a[0], a[1], a[2]);

  /* Drag and Magnus coefficients measured in professional play (Conti et al. 2026, arXiv 2606.28805,
     Tables I to III). Both depend on speed and spin, so a ball does not simply curve more the more it spins. */
  const DV = [2.5, 7.5, 12.5, 17.5];
  const DS = [[0, 0.3, 0.7, 0.95, 1.5, 2], [0, 0.4, 0.75, 1.1, 1.3, 2], [0, 0.4, 0.62, 0.95, 1.3, 2], [0, 0.4, 0.5, 0.84, 1.2, 2]];
  const DC = [[0.55, 0.55, 0.55, 0.55, 0.55, 0.55], [0.49, 0.49, 0.55, 0.48, 0.53, 0.53], [0.47, 0.47, 0.53, 0.41, 0.48, 0.48], [0.47, 0.47, 0.51, 0.37, 0.45, 0.45]];
  const MV = [2, 3.5, 7.5, 10.5, 13.5, 17];
  const MC = [[0, 0.08, 150, -1.852e-7, -1.296e-4, 0.0983], [-1.1e-3, 0.31, 200, -1.667e-7, -3.333e-5, 0.1], [-8e-4, 0.37, 350, -2e-7, 1.7e-4, 0.0587], [-6.58e-4, 0.375, 440, -2.604e-7, 3.646e-4, -0.0225], [-5.6e-4, 0.383, 550, -3.571e-7, 5.357e-4, -0.0893], [-4.48e-4, 0.371, 650, -1e-7, 2.3e-4, -0.0375]];
  function dragRow(k, sp) { const S = DS[k], D = DC[k]; if (sp >= 2) return D[5]; let i = 1; while (S[i] < sp) i++; return D[i - 1] + ((D[i] - D[i - 1]) * (sp - S[i - 1])) / (S[i] - S[i - 1]); }
  function magRow(k, w) { const m = MC[k]; return Math.max(0, w <= m[2] ? m[0] * w + m[1] : m[3] * w * w + m[4] * w + m[5]); }
  function lerpRow(V, f, v, x) { if (v <= V[0]) return f(0, x); const n = V.length - 1; if (v >= V[n]) return f(n, x); let i = 1; while (V[i] < v) i++; const a = f(i - 1, x); return a + ((f(i, x) - a) * (v - V[i - 1])) / (V[i] - V[i - 1]); }
  const dragC = (v, w) => lerpRow(DV, dragRow, v, (C.R * w) / v), magC = (v, w) => lerpRow(MV, magRow, v, w);

  // One integration step. s = [px,py,pz, vx,vy,vz, wx,wy,wz]
  function step(s, dt) {
    const vx = s[3], vy = s[4], vz = s[5], wx = s[6], wy = s[7], wz = s[8];
    const v = Math.hypot(vx, vy, vz) || 1e-6, w = Math.hypot(wx, wy, wz);
    const d0 = C.DRAG * dragC(v, w) * v, k = w > 1 ? C.LIFT * magC(v, w) : 0;
    const ax = -d0 * vx + k * (wy * vz - wz * vy), ay = -C.G - d0 * vy + k * (wz * vx - wx * vz), az = -d0 * vz + k * (wx * vy - wy * vx);
    s[0] += vx * dt + 0.5 * ax * dt * dt; s[1] += vy * dt + 0.5 * ay * dt * dt; s[2] += vz * dt + 0.5 * az * dt * dt;
    s[3] += ax * dt; s[4] += ay * dt; s[5] += az * dt;
    const d = 1 - 0.12 * dt; s[6] *= d; s[7] *= d; s[8] *= d;
  }

  // Bounce on the table: a harder landing loses more height (0.98 - 0.02 v, same paper), plus
  // friction at the contact point, which either slides or grips and rolls.
  function bounce(s) {
    const vn = -s[4], e = clamp(0.98 - 0.02 * vn, 0.7, 0.98), ux = s[3] + s[8] * C.R, uz = s[5] - s[6] * C.R; // slip = v + w x (0,-R,0)
    const u = Math.hypot(ux, uz);
    s[4] = vn * e;
    if (u > 1e-6) {
      const j = Math.min(C.TABLE_MU * (1 + e) * vn, 0.4 * u);
      const jx = (-ux / u) * j, jz = (-uz / u) * j;
      s[3] += jx; s[5] += jz;
      s[6] += (-1.5 / C.R) * jz; s[8] += (1.5 / C.R) * jx;
    }
  }

  /* Racket contact. n = unit normal of the hitting face, V = racket velocity, e = liveliness at a medium hit.
     Inverted rubber returns less of a hard hit (0.021 per m/s, Gossard et al. 2026, arXiv 2604.11349) and grips and springs back sideways. */
  function hit(s, n, V, e) {
    const r = [-C.R * n[0], -C.R * n[1], -C.R * n[2]], w = [s[6], s[7], s[8]];
    const u = [
      s[3] - V[0] + w[1] * r[2] - w[2] * r[1],
      s[4] - V[1] + w[2] * r[0] - w[0] * r[2],
      s[5] - V[2] + w[0] * r[1] - w[1] * r[0]];
    const un = u[0] * n[0] + u[1] * n[1] + u[2] * n[2];
    const o = s.slice();
    if (un >= 0) return o;                     // racket moving away: no contact
    e = clamp(e - 0.021 * (-un - 6), 0.2, 0.9); const jn = -(1 + e) * un;
    const t = [u[0] - un * n[0], u[1] - un * n[1], u[2] - un * n[2]], tl = len(t);
    const jt = Math.min(C.RACKET_MU * jn, 0.4 * (1 + clamp(0.72 - 0.012 * tl, 0.4, 0.72)) * tl);
    const J = [0, 1, 2].map((i) => jn * n[i] - (tl > 1e-9 ? (t[i] / tl) * jt : 0));
    for (let i = 0; i < 3; i++) o[3 + i] += J[i];
    const k = 1.5 / (C.R * C.R);
    o[6] += k * (r[1] * J[2] - r[2] * J[1]); o[7] += k * (r[2] * J[0] - r[0] * J[2]); o[8] += k * (r[0] * J[1] - r[1] * J[0]);
    return o;
  }

  /* Where on the blade the ball is met. The blade swings round the wrist, so the tip moves faster than the middle and the part by
     the handle moves slower: the reason one motion can give a heavy serve and a dead one. along: +1 tip, 0 middle, -1 by the handle.
     whip = share of the racket speed that comes from the wrist (about 0.9 in a spin serve, 0.35 in a full stroke). */
  const WRIST = 0.172, BLADE = 0.0785;
  const spotSpeed = (along, whip) => 1 + (whip == null ? 0.9 : whip) * ((along * BLADE) / WRIST);
  const spotLive = (e, along, across) => e * (1 - 0.16 * Math.pow(Math.hypot(along, across || 0), 2)); // livelier in the middle than at the edge

  /* The contact in reverse: which face angle and racket velocity turn a ball moving at vin (no spin) into one moving at vout with spin w?
     One brush can only add so much spin for a given change of speed (rubber friction), so the spin that really results is returned too. */
  function contactFor(vin, vout, w, e) {
    const D = [0, 1, 2].map((i) => vout[i] - vin[i]), L = len(D) || 1e-6, d = D.map((c) => c / L), wd = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
    const b = w.map((c, i) => -((c - wd * d[i]) * C.R) / 1.5), need = len(b), top = L * Math.sin(Math.atan(C.RACKET_MU * 0.97)), m = Math.min(need, top), k = need > 1e-6 ? m / need : 0;
    const q = need > 1e-6 ? b.map((c) => c / need) : [0, 0, 0], sn = m / L, cs = Math.sqrt(1 - sn * sn), x = [q[1] * d[2] - q[2] * d[1], q[2] * d[0] - q[0] * d[2], q[0] * d[1] - q[1] * d[0]]; // q x d
    const n = d.map((c, i) => c * cs - x[i] * sn), jn = L * cs, T = D.map((c, i) => c - n[i] * jn), tl0 = len(T);
    let un = jn / 1.6; for (let i = 0; i < 30; i++) un = jn / (1 + clamp(e - 0.021 * (un - 6), 0.2, 0.9));
    let slip = tl0 / 0.68; for (let i = 0; i < 30; i++) slip = tl0 / (0.4 * (1 + clamp(0.72 - 0.012 * slip, 0.4, 0.72)));
    const V = vin.map((c, i) => c + n[i] * un + (tl0 > 1e-6 ? (T[i] / tl0) * slip : 0));
    return { n, V, w: b.map((c) => (-c * 1.5 * k) / C.R), capped: need > top * 1.001 };
  }

  const onTable = (s) => Math.abs(s[0]) <= C.HW + C.R * 0.5 && Math.abs(s[2]) <= C.HL + C.R * 0.5;

  /* Full simulation. Returns frames every 4 ms and the events along the way. */
  function simulate(s0, opt) {
    opt = opt || {};
    const s = s0.slice(), dt = 0.002, frames = [], events = [], maxT = opt.maxT || 3;
    let t = 0, i = 0, tables = 0, floors = 0;
    frames.push({ t: 0, s: s.slice() });
    while (t < maxT) {
      const y0 = s[1], z0 = s[2];
      step(s, dt); t += dt; i++;
      if ((z0 > 0) !== (s[2] > 0) && Math.abs(s[0]) < C.HW + C.NETOUT) {
        const top = C.H + C.NET, gap = s[1] - C.R - top;
        if (s[1] > C.H - 0.02 && gap < 0) {
          const cord = gap > -0.016;
          events.push({ type: 'net', cord, t, s: s.slice() });
          if (cord) { s[3] *= 0.8; s[5] *= 0.45; s[4] = Math.abs(s[4]) * 0.3 + 0.7; for (let q = 6; q < 9; q++) s[q] *= 0.5; }
          else { s[2] = z0 > 0 ? C.R : -C.R; s[5] *= -0.08; s[3] *= 0.2; s[4] *= 0.3; for (let q = 6; q < 9; q++) s[q] *= 0.2; }
        } else if (s[1] <= C.H - 0.02) { events.push({ type: 'under', t, s: s.slice() }); }
        else events.push({ type: 'cross', t, s: s.slice() });
      }
      if (s[4] < 0 && y0 >= C.H + C.R && s[1] < C.H + C.R && onTable(s)) {
        s[1] = C.H + C.R; const pre = s.slice(); bounce(s); tables++;
        events.push({ type: 'table', side: s[2] > 0 ? 1 : -1, t, s: s.slice(), pre });
        if (opt.maxTables && tables >= opt.maxTables) { frames.push({ t, s: s.slice() }); break; }
      }
      if (s[1] < C.R && s[4] < 0) {
        s[1] = C.R; floors++;
        events.push({ type: 'floor', t, s: s.slice() });
        s[4] *= -0.65; s[3] *= 0.8; s[5] *= 0.8;
        if (floors >= (opt.floors || 1)) { frames.push({ t, s: s.slice() }); break; }
      }
      if (i % 2 === 0) frames.push({ t, s: s.slice() });
    }
    return { frames, events, end: t };
  }

  // Interpolated ball state at time t within a frame list.
  function at(frames, t) {
    const n = frames.length;
    if (t <= frames[0].t) return frames[0].s;
    if (t >= frames[n - 1].t) return frames[n - 1].s;
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (frames[m].t <= t) a = m; else b = m; }
    const k = (t - frames[a].t) / (frames[b].t - frames[a].t || 1);
    return frames[a].s.map((v, i) => v + (frames[b].s[i] - v) * k);
  }

  // Quick flight to table height, ignoring table edges: where would it land, and how high over the net?
  function flight(s0) {
    const s = s0.slice(), y = C.H + C.R; let clear = null, t = 0;
    for (let i = 0; i < 700; i++) {
      const y0 = s[1], z0 = s[2]; step(s, 0.004); t += 0.004;
      if ((z0 > 0) !== (s[2] > 0) && clear === null) clear = s[1] - C.R - C.H - C.NET;
      if (s[4] < 0 && y0 >= y && s[1] < y) return { x: s[0], z: s[2], clear: clear === null ? -1 : clear, t, s, ok: true };
      if (s[1] < -0.3) break;
    }
    return { x: s[0], z: s[2] < 0 ? 1 : s[2], clear: clear === null ? -1 : clear, t, s, ok: false };
  }

  /* Racket pose. tilt: 0 = vertical, + = open (faces up), - = closed. yaw: + = towards the right.
     elev = direction of the swing above horizontal; side = sideways brush. */
  function pose(shot, tilt, yaw, speed) {
    const ct = Math.cos(tilt), e = shot.elev * DEG, sb = shot.side || 0;
    const n = [Math.sin(yaw) * ct, Math.sin(tilt), -Math.cos(yaw) * ct];
    const f = Math.cos(e), k = 1 / Math.hypot(1, sb);
    const V = [speed * k * (f * Math.sin(yaw) + sb * Math.cos(yaw)), speed * k * Math.sin(e), speed * k * (-f * Math.cos(yaw) + sb * Math.sin(yaw))];
    return { n, V, tilt, yaw, speed };
  }

  /* Find the racket angle, direction and speed that put this ball on the target. */
  function solveStroke(ball, shot, target, power) {
    const base = shot.speed * (power || 1), maxClear = shot.maxClear || 0.32;
    const cap = (shot.maxTilt || 62) * DEG;
    const run = (tl, yw, f) => flight(hit(ball, ...((p) => [p.n, p.V, shot.e])(pose(shot, tl, yw, base * f))));
    const cost = (r, f) => (r.ok ? 0 : 3) + Math.abs(r.z - target.z) + Math.max(0, 0.05 - r.clear) * 9 + Math.max(0, r.clear - maxClear) * 1.5 + Math.abs(f - 1) * 0.12;
    let yaw = Math.atan2(target.x - ball[0], ball[2] - target.z), best = null;
    for (let it = 0; it < 2; it++) {
      best = null;
      const tilts = []; for (let d = -60; d <= (shot.maxTilt || 62); d += 5) tilts.push(d * DEG);
      for (const f of [1, 0.88, 1.12, 0.76]) for (const tl of tilts) {
        const r = run(tl, yaw, f), c = cost(r, f);
        if (!best || c < best.c) best = { c, tl, f, r };
      }
      for (let h = 2.5 * DEG; h > 0.05 * DEG; h /= 2) for (const d of best.tl + h > cap ? [-h] : [-h, h]) {
        const r = run(best.tl + d, yaw, best.f), c = cost(r, best.f);
        if (c < best.c) best = { c, tl: best.tl + d, f: best.f, r };
      }
      for (let q = 0; q < 4; q++) {
        const r = run(best.tl, yaw, best.f), r2 = run(best.tl, yaw + 0.01, best.f), g = (r2.x - r.x) / 0.01;
        if (Math.abs(g) < 0.05) break;
        yaw = clamp(yaw + clamp((target.x - r.x) / g, -0.35, 0.35), -1.3, 1.3);
      }
    }
    const p = pose(shot, best.tl, yaw, base * best.f), r = run(best.tl, yaw, best.f);
    return Object.assign(p, { land: r, factor: best.f });
  }

  // Spin vector for a ball flying towards -z (hitter's view). top>0 topspin, side>0 curves to the RECEIVER's right.
  const spinVec = (top, side, cork) => [-top * C.RPS, side * C.RPS, (cork || 0) * C.RPS];
  // Turn a state half-way round the table so both players can share the same maths.
  const flip = (s) => [-s[0], s[1], -s[2], -s[3], s[4], -s[5], -s[6], s[7], -s[8]];

  // Launch from p so the ball lands on the target with this speed and spin (hitter's view, towards -z).
  function solveLaunch(p, speed, w, target, arc) {
    let yaw = Math.atan2(target.x - p[0], p[2] - target.z), best = null;
    const mk = (el, sp) => [p[0], p[1], p[2], sp * Math.cos(el) * Math.sin(yaw), sp * Math.sin(el), -sp * Math.cos(el) * Math.cos(yaw), w[0], w[1], w[2]];
    for (let it = 0; it < 3; it++) {
      best = null;
      const cost = (r, el, f) => (r.ok ? 0 : 3) + Math.abs(r.z - target.z) + Math.max(0, (arc || 0.03) - r.clear) * 9 + Math.abs(f - 1) * 0.25 + Math.max(0, el) * 0.05;
      for (const f of [1.3, 1.15, 1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.5, 0.42]) for (let d = -30; d <= 62; d += 2) {
        const el = d * DEG, r = flight(mk(el, speed * f)), c = cost(r, el, f);
        if (!best || c < best.c) best = { c, el, f, r };
      }
      for (let h = DEG; h > 0.02 * DEG; h /= 2) for (const d of [-h, h]) {
        const r = flight(mk(best.el + d, speed * best.f)), c = cost(r, best.el + d, best.f);
        if (c < best.c) best = { c, el: best.el + d, f: best.f, r };
      }
      for (let q = 0; q < 4; q++) {
        const x = flight(mk(best.el, speed * best.f)).x, y0 = yaw; yaw += 0.01;
        const g = (flight(mk(best.el, speed * best.f)).x - x) / 0.01; yaw = clamp(y0 + (Math.abs(g) > 0.05 ? clamp((target.x - x) / g, -0.35, 0.35) : 0), -1.3, 1.3);
      }
    }
    return { s: mk(best.el, speed * best.f), speed: speed * best.f, land: best.r };
  }

  // Legal serve: own side first, over the net, then the target (hitter's view).
  function solveServe(p, speed, w, target) {
    let yaw = Math.atan2(target.x - p[0], p[2] - target.z), best = null;
    const mk = (el, sp) => [p[0], p[1], p[2], sp * Math.cos(el) * Math.sin(yaw), sp * Math.sin(el), -sp * Math.cos(el) * Math.cos(yaw), w[0], w[1], w[2]];
    const two = (el, sp) => {
      const a = flight(mk(el, sp)); if (!a.ok) return { bad: 6 };
      if (a.z < 0.12 || a.z > C.HL - 0.03) return { bad: 4 + Math.abs(a.z - 0.7) };
      const s = a.s.slice(); s[1] = C.H + C.R; bounce(s); const b = flight(s);
      return { a, b, bad: b.ok ? 0 : 3 };
    };
    const cost = (r, sp) => r.bad + (r.b ? Math.abs(r.b.z - target.z) + Math.max(0, 0.025 - r.b.clear) * 12 + Math.max(0, r.b.clear - 0.12) * 2 : 0) + Math.abs(sp - speed) * 0.05;
    for (let it = 0; it < 3; it++) {
      best = null;
      const go = (el, sp) => { const r = two(el, sp), c = cost(r, sp); if (!best || c < best.c) best = { c, el, sp, r }; };
      for (let sp = 2; sp <= 11; sp += 0.5) for (let d = -45; d <= 10; d += 2.5) go(d * DEG, sp);
      for (let h = 1; h > 0.03; h /= 1.8) { const b = best; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) go(b.el + i * h * 1.5 * DEG, b.sp + j * h * 0.3); }
      for (let q = 0; q < 4; q++) {
        const r = two(best.el, best.sp); if (!r.b) break; const y0 = yaw; yaw += 0.01;
        const r2 = two(best.el, best.sp), g = r2.b ? (r2.b.x - r.b.x) / 0.01 : 0; yaw = clamp(y0 + (Math.abs(g) > 0.05 ? clamp((target.x - r.b.x) / g, -0.3, 0.3) : 0), -1.2, 1.2);
      }
    }
    return { s: mk(best.el, best.sp), speed: best.sp, land: two(best.el, best.sp).b, ok: best.c < 0.6 };
  }

  /* A serve made by a real contact: the ball drops from the toss and one brush of the racket gives it both its speed and its spin.
     Asking for more spin than the rubber can give returns the most it can. */
  const DROP = -2.9; // speed of the ball as it falls to contact after a 43 cm toss
  function solveContactServe(p, speed, w, target, e) {
    let W = w, sol, c, live = e || 0.62;
    for (let i = 0; i < 3; i++) { sol = solveServe(p, speed, W, target); c = contactFor([0, DROP, 0], sol.s.slice(3, 6), W, live); W = c.w; if (i && !c.capped) break; }
    const s = hit([p[0], p[1], p[2], 0, DROP, 0, 0, 0, 0], c.n, c.V, live);
    return Object.assign(sol, { s, speed: Math.hypot(s[3], s[4], s[5]), n: c.n, V: c.V, spin: s.slice(6) });
  }

  // What happened to a ball struck by side `by` (+1 player, -1 computer)?
  function outcome(sim, by, serve) {
    let need = serve ? 1 : 0, net = false;
    for (const e of sim.events) {
      if (e.type === 'net') { net = true; if (!e.cord) return { result: 'net', e }; }
      if (e.type === 'under') return { result: 'net', e };
      if (e.type === 'table') {
        if (e.side === by) { if (need) { need = 0; continue; } return { result: net ? 'net' : 'own', e }; }
        return { result: need ? 'own' : 'in', e, cord: net };
      }
      if (e.type === 'floor') {
        const z = e.s[2] * by; if (z > 0) return { result: net ? 'net' : 'own', e };
        const k = clamp((sim.events.find((q) => q.type === 'cross') || e).s[0], -9, 9);
        return { result: Math.abs(k) > C.HW * 1.25 || (Math.abs(e.s[0]) > C.HW + 0.35 && Math.abs(e.s[0]) - C.HW > (-z - C.HL) * 0.5) ? 'wide' : 'long', e };
      }
    }
    return { result: 'long', e: null };
  }

  TT.phys = { C, DEG, clamp, len, step, bounce, hit, simulate, at, flight, pose, solveStroke, solveLaunch, solveServe, solveContactServe, contactFor, spotSpeed, spotLive, DROP, BLADE, spinVec, flip, outcome };
})(typeof window !== 'undefined' ? window : globalThis);
