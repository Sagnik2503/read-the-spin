/* Game flow. One ball goes through: watch, then one question at a time (G.step), then play, then result.
   A "clip" stores flights, strokes and moves on one time line; the scene draws it at time T. */
(function () {
  'use strict';
  const TT = window.TT, P = TT.phys, K = TT.coach, D = TT.data, S3 = TT.scene, { clamp } = P, PACE = [1, 0.25, 0.5, 1], KEY = 'read-the-spin-v1';
  const load = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const save = Object.assign({ stars: {}, areas: {}, skills: {}, hand: 1, sound: true }, load), persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private browsing */ } };
  const G = TT.game = { save, persist, mode: 'learn', phase: 'home', T: 0, clip: null, b: null, plan: null, playing: true, speed: 1, pace: 0, asks: ['read', 'shot'], hint: true, level: null, rally: null, keys: {},
    lab: { kind: 'stroke', top: 50, side: 0, cork: 0, speed: 8, z: 1.12, x: 0.2, arc: 0.03, disguise: '', serve: 'pendulum' }, serve: { type: 'pendulum', ver: 'back', power: 0.7, depth: 0.42, x: -0.3, high: 0.93 }, match: { skill: 0.5, first: 'you', live: false }, move: { tab: 'shots', shots: 'loop', serves: 'pendulum', footwork: 'shuffle', wing: 'F' } };
  const h = () => save.hand, ui = () => TT.ui.render(); S3.setHand(save.hand);

  // ---- sound ----
  let ac = null; function knock(f, v) { if (!save.sound || !ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.05); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.08); }
  addEventListener('pointerdown', () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }, { once: true });
  function sounds(a, b) { if (!G.clip || G.clip.explain || b <= a || b - a > 0.2) return; const S = G.clip.segs; for (const s of S) { if (s.t0 > a && s.t0 <= b) knock(620, 0.25); for (const e of s.sim.events) { const t = s.t0 + e.t; if (t > a && t <= b && !S.some((q) => q.t0 > s.t0 && q.t0 < t)) knock(e.type === 'table' ? 1150 : 260, e.type === 'cross' ? 0.0011 : 0.14); } } }

  // ---- clips ----
  // The computer's visible swing. Direction at contact always comes from the real spin.
  function cpuStroke(b) {
    const s = P.flip(b.s0), sp = b.spec; if (b.serve) return { t: b.t0, p: s.slice(0, 3), serve: true, type: sp.serve, w: s.slice(6), wing: sp.serve === 'backhandserve' ? 'B' : 'F', fake: sp.disguise, n: b.contact.n, V: b.contact.V, spot: b.contact.spot };
    const k = b.contact, st = { t: b.t0, p: s.slice(0, 3), n: k.n, V: k.V, spot: k.spot, wing: 'F' }; if (sp.disguise) st.fakeV = [Math.sign(k.V[0]) * 0.4, sp.disguise === 'back' ? -1 : 1, -0.6]; return st;
  }
  function clipFor(b, from) { b.t0 = 0; const st = cpuStroke(b), c = { serve: b.serve, segs: [{ t0: 0, sim: b.sim }], P: [], ps: [], A: [], as: [st], start: b.serve ? -1.15 : -0.6, end: b.sim.end }; c.A.start = b.serve ? S3.serveRoot(st.type, st.p, 1) : K.idealStance(st.p, st.wing, 1); c.P.start = from || K.home(h()); if (b.serve) c.A.push(back(c.A.start, 0.25)); return c; }
  const back = (a, t) => { const m = K.home(1); return { t0: t, t1: t + 0.45, x0: a.x, z0: a.z, x1: m.x, z1: m.z, foot: 'shuffle' }; };
  const crossT = (b) => { const e = b.sim.events.find((q) => q.type === 'cross'); return e ? e.t : b.tb * 0.7; };
  function ballFrom(make) { for (let i = 0; i < 30; i++) { const b = K.makeBall(make()); if (b.out.result === 'in' && !b.out.cord && b.tLow - b.tb > 0.12) return b; } return null; }
  const here = () => S3.place(G.clip.P, G.T), wingOf = () => (G.plan.shot ? K.wingFor(D.shot(G.plan.shot), G.plan.wing) : G.plan.wing);

  function begin(b, opt) { opt = opt || {}; G.b = b; G.clip = clipFor(b, opt.from); G.T = G.clip.start; G.again = !!opt.again; G.review = null; G.servePlan = null; prepare(b); ui(); }
  function prepare(b) {
    const s = P.at(b.sim.frames, K.timeAt(b, 1)), t = K.truth(b); G.phase = 'watch'; G.playing = true; G.step = null; G.queue = G.pace ? [] : G.asks.slice(); G.swing = null; G.wind = null; G.timed = false; G.recap = null; S3.setPaths(null); clearMarks();
    G.plan = { read: { main: t.main, dir: t.dir, heavy: t.heavy }, shot: null, wing: K.autoWing(s[0], h()), u: 1, target: { x: 0, z: -1.05 }, power: 1, tilt: null, hand: h(), live: true, foot: 'stay' };
    { const x = P.at(b.sim.frames, K.timeAt(b, 1)), f = G.plan.wing === 'F'; G.clip.prep = { prep: true, live: !!G.pace, t: b.t0 + K.timeAt(b, 1), p: x.slice(0, 3), n: [-0.1 * h() * (f ? 1 : -1), t.main === 'back' ? 0 : -0.3, -0.95], V: G.pace ? [0, 3, -4.6] : [0, 1.8, -3], wing: G.plan.wing, spot: 0 }; } // racket back while the ball is coming, whatever the shot will be
    const p = here(), feet = G.asks.includes('feet') && !G.pace; b.tf = feet ? crossT(b) + 0.03 : b.tb + 0.05; // stop after the bounce, because the bounce is a clue
    if (!feet) { const i = K.idealStance(s, G.plan.wing, h()); G.clip.P.push({ t0: b.t0 + crossT(b) * 0.3, t1: b.t0 + b.tb + 0.05, x0: p.x, z0: p.z, x1: i.x, z1: i.z, foot: K.bestFoot(p, i, G.plan.wing, h()) }); }
    warm = { b, i: 0, w: G.plan.wing, v: [] }; S3.setView(G.pace || G.rally && b.t0 ? 'play' : 'watch');
  }
  let warm = null; // the coach rates every shot while the ball is in the air, a little per frame
  function warmUp() { const w = warm; if (!w || w.b !== G.b || w.b._opt) return; w.v.push(K.rateShot(w.b, D.shots[w.i++].id, w.w, h())); if (w.i === D.shots.length) w.b._opt = { k: w.w + h(), v: w.v.sort((a, c) => c.fit - a.fit) }; }

  // ---- questions ----
  function ask() {
    G.phase = 'ask'; G.playing = false; G.step = G.queue.shift(); S3.setView('play'); if (!G.step) return windBack();
    if (G.step === 'shot') G.cards = K.choices(G.b, G.plan.wing, h(), G.level && G.level.def.ch === 'Spin' && G.hint ? 3 : 4, G.plan.moved ? (q) => K.wingFor(q.shot, G.plan.wing) === G.plan.wing && (G.plan.foot !== 'stepback' || q.shot.u >= 0.8) : null);
    if (G.step === 'feet') { const from = here(), sB = P.at(G.b.sim.frames, K.timeAt(G.b, 1)); if (G.level && G.level.def.id === 'feet2' && G.b.launch < 7.5 && K.bestFoot(from, K.idealStance(sB, 'F', h()), 'F', h()) === 'pivot') G.plan.wing = 'F'; const to = K.idealStance(P.at(G.b.sim.frames, K.timeAt(G.b, 1)), G.plan.wing, h()); G.plan.from = { x: from.x, z: from.z }; const best = K.bestFoot(from, to, G.plan.wing, h()); G.footTo = to; const alt = ['stay', 'onestep', 'shuffle', 'crossover', 'stepin', 'stepback', 'pivot'].filter((f) => f !== best && !K.footOK(f, from, to, G.plan.wing, h())), near = { stepin: ['stay', 'stepback', 'shuffle'], stepback: ['stay', 'stepin', 'shuffle'], pivot: ['stay', 'stepin', 'stepback'], stay: ['stepback', 'crossover', 'stepin'], onestep: ['stay', 'crossover', 'stepback'], shuffle: ['stay', 'stepin', 'crossover'], crossover: ['stay', 'onestep', 'stepback'] }[best].filter((f) => alt.includes(f)); G.cards = D.footwork.map((f) => f.id).filter((f) => f === best || near.concat(alt).slice(0, 3).includes(f)); }
    if (G.step === 'touch') G.cards = touchCards(K.truth(G.b));
    if (G.step === 'time') { G.phase = 'time'; G.playing = true; G.timeSpeed = 0.13; }
    ui();
  }
  // Four brush pictures: the true one, its mirror images, and one more.
  function touchCards(t) { const flipM = { top: 'back', back: 'top', none: 'none' }, flipD = { left: 'right', right: 'left', none: 'none' }, a = [[t.main, t.dir], [flipM[t.main], t.dir], [t.main, flipD[t.dir]], [flipM[t.main], flipD[t.dir]], ['none', 'none'], ['back', 'none'], ['top', 'none'], ['none', 'left'], ['none', 'right'], ['back', 'left'], ['top', 'right']], out = []; for (const q of a) { const k = q.join('|'); if (!out.includes(k) && out.length < 4) out.push(k); } return out.sort(() => Math.random() - 0.5); }
  G.answer = (v) => {
    if (G.phase !== 'ask') return; const p = G.plan, s = G.step; G.rewatch = false;
    if (s === 'read') { p.read.main = v; if (v !== K.truth(G.b).main) p.read.heavy = G.b.launch > 9.5; } if (s === 'side') p.read.dir = v; if (s === 'touch') { const t = K.truth(G.b), q = v.split('|'); p.read.main = q[0]; p.read.dir = q[1]; if (q[0] !== t.main) p.read.heavy = G.b.launch > 9.5; } if (s === 'shot') p.shot = v;
    if (s === 'feet') { p.foot = v; p.stand = K.footSpot(v, p.from, G.footTo); p.moved = true; const t = G.b.t0 + G.b.tb + 0.16; G.clip.P.push({ t0: G.T, t1: Math.max(t, G.T + 0.15), x0: p.from.x, z0: p.from.z, x1: p.stand.x, z1: p.stand.z, foot: v }); S3.mark('spot', null); } G.T = G.b.t0 + G.b.tf; ask();
  };
  G.hoverFoot = (v) => { if (G.step !== 'feet' || !v) return S3.mark('spot', null); const s = K.footSpot(v, G.plan.from, G.footTo); S3.mark('spot', { x: s.x, y: 0.01, z: s.z }); };
  G.watchAgain = () => { if (G.phase !== 'ask') return; G.T = G.b.t0 - (G.b.serve ? 0.6 : 0.45); G.rewatch = true; G.playing = true; S3.setView(G.b.t0 && !G.b.serve ? 'play' : 'watch'); ui(); };

  // ---- the shot ----
  function strikePlan() { const p = Object.assign({}, G.plan), sh = D.shot(p.shot); p.wing = K.wingFor(sh, p.wing); if (!p.aimed) p.target = { x: p.target.x, z: sh.z }; if (p.t == null) p.u = sh.u; const s = P.at(G.b.sim.frames, p.t == null ? K.timeAt(G.b, p.u) : p.t); if (!p.moved || K.footOK(p.foot, p.from, G.footTo, p.wing, h())) p.stand = K.idealStance(s, p.wing, h()); return p; }
  // The film stopped just before contact. Wind it back, so that the whole stroke that was chosen can be seen: step, backswing, hit.
  function windBack() { const b = G.b, p = strikePlan(), t = p.t == null ? K.timeAt(b, p.u) : p.t; G.wind = Math.min(G.T, Math.max(b.t0 + 0.08, b.t0 + t - 0.55)); G.phase = 'watch'; G.step = null; G.playing = true; ui(); }
  function commit() { strike(K.resolve(G.b, strikePlan())); }
  G.hit = () => { if (G.phase !== 'time' || G.swing != null) return; const b = G.b; G.plan.t = clamp(G.T - b.t0 + 0.01, b.tb + 0.03, b.tEnd); G.timed = true; commit(); };
  // Live play: one key is both your read and your swing. The forward swing takes about an eighth of a second, so the racket meets the ball that long after the key.
  const LEAD = (G.LEAD = 0.12);
  G.liveShot = (id) => { if (G.phase !== 'watch' || !G.pace || G.swing != null) return; const b = G.b, rel = G.T - b.t0 + LEAD; if (rel < b.tb - 0.08) return; const p = G.plan, t = K.truth(b); if (id === 'drive' && b.bounce.s[2] < 0.75) id = 'flick'; const sh = D.shot(id); p.shot = id; if (sh.vs !== 'any' && sh.vs !== t.main && !(sh.vs === 'none' && !t.heavy && t.main === 'top')) p.read.main = sh.vs; G.swing = clamp(rel, b.tb + 0.03, b.tEnd); p.t = G.swing; G.timed = true; ui(); };
  function strike(r) {
    const c = G.clip, b = G.b, t = b.t0 + r.t, p = r.plan, now = here(); G.r = r; G.last = { b, plan: p, r };
    c.P = Object.assign(c.P.filter((m) => m.t0 <= G.T), { start: c.P.start }); { const m = c.P[c.P.length - 1], go = m && m.t1 > G.T; if (!go || Math.hypot(m.x1 - r.body.x, m.z1 - r.body.z) > 0.01 || m.t1 > t - 0.01) c.P.push({ t0: G.T, t1: Math.max(G.T + 0.04, t - 0.02), x0: now.x, z0: now.z, x1: r.body.x, z1: r.body.z, foot: p.moved ? p.foot : G.pace || t - G.T < 0.3 ? 'onestep' : K.bestFoot(now, r.body, r.wing, h()) }); }
    const reach = r.whiff ? [r.body.x + (r.wing === 'F' ? 0.6 : -0.2) * h(), clamp(r.real[1], 0.7, 1.2), r.body.z - 0.45] : r.real.slice(0, 3); c.prep = null; c.ps.push({ t, p: reach, n: r.pose.n, V: r.pose.V, spot: r.spot, wing: r.wing, shot: r.shot.id });
    const o = K.home(h()), e = p.moved ? p.stand : r.body; c.P.push({ t0: t + 0.2, t1: t + 0.62, x0: e.x, z0: e.z, x1: o.x, z1: o.z, foot: K.bestFoot(e, o, 'B', h()) }); if (!r.whiff) c.segs.push({ t0: t, sim: r.sim });
    c.end = r.whiff ? b.t0 + Math.min(b.sim.end, r.t + 0.7) : t + (r.out.e ? r.out.e.t : 0.8) + 0.35; G.phase = 'play'; G.playing = true; G.step = null;
    if (G.rally) { tally(b, p, r); if (r.out.result === 'in') answer(r); else G.rally.win = 'cpu'; } ui();
  }
  function tally(b, p, r) { const t = K.truth(b), ok = p.read.main === t.main && p.read.dir === t.dir; G.toast = { ok: r.out.result === 'in', text: r.out.result === 'in' ? 'In' + (ok ? '' : ', but it was ' + K.spinName(t)) : K.RESULT[r.out.result](r) }; if (!G.again) stat(b, ok, r.out.result === 'in'); }

  // The computer's step, stroke and ball in answer to r, added to clip c.
  function cpuReply(c, r, t, skill, shots) {
    const rep = K.reply(r, skill == null ? 0.95 : skill, shots || 0); G.rep = rep; if (!rep || !rep.r || rep.r.whiff) return null;
    const a = rep.r, ta = t + a.t, now = S3.place(c.A, t); c.A = Object.assign(c.A.filter((m) => m.t0 <= t + 0.05), { start: c.A.start }); c.A.push({ t0: t + 0.06, t1: ta - 0.03, x0: now.x, z0: now.z, x1: a.body.x, z1: a.body.z, foot: K.bestFoot(now, a.body, a.wing, 1) }, back(a.body, ta + 0.2)); c.as.push({ t: ta, p: a.real.slice(0, 3), n: a.pose.n, V: a.pose.V, spot: a.spot, wing: a.wing, shot: a.shot.id });
    const nb = K.fromState(P.flip(a.s1), { kind: 'stroke', shot: a.shot.id }, false); nb.t0 = ta; c.segs.push({ t0: ta, sim: nb.sim }); return nb;
  }
  // The computer answers the player's ball.
  function answer(r) {
    const c = G.clip, t = c.segs[c.segs.length - 1].t0, nb = cpuReply(c, r, t, G.rally ? G.rally.skill : 0.6, G.rally ? G.rally.shots : 0); if (!nb) { if (G.rally) G.rally.win = 'you'; c.end = t + r.out.e.t + 0.6; return; }
    const ta = nb.t0; G.replyBall = nb; const e = nb.out.e ? nb.out.e.t : 0.8;
    if (!G.rally) { c.end = ta + e + 0.35; return; } if (nb.out.result !== 'in' || nb.tLow - nb.tb < 0.05) { G.rally.win = 'you'; c.end = ta + e + 0.4; return; }
    G.rally.shots++; G.b = nb; c.end = ta + nb.sim.end; prepare(nb);
  }

  // ---- results ----
  function stat(b, ok, good) { for (const a of K.areasOf(b)) { const s = (save.areas[a] = save.areas[a] || { n: 0, read: 0, land: 0 }), d = s.n >= 20 ? 0.95 : 1; s.n = s.n * d + 1; s.read = s.read * d + (ok ? 1 : 0); s.land = s.land * d + (good ? 1 : 0); } persist(); }
  function skill(k, v) { const s = (save.skills[k] = save.skills[k] || { n: 0, v: 0 }), d = s.n >= 20 ? 0.95 : 1; s.n = s.n * d + 1; s.v = s.v * d + v / 2; }
  function finish() {
    G.phase = 'result'; const l = G.last; let v; if (G.servePlan && !(l && l.plan)) { G.review = v = serveReview(); if (!G.rally) { recap(); return ui(); } }
    if (l && l.plan) {
      v = K.review(l.b, l.plan, l.r); v.asked = G.pace ? ['read', 'shot', 'time'] : G.asks; v.ball = l.b; v.shot = l.r.shot; if (!l.r.whiff) v.contact = K.contactOf(l.r.pose.n, l.r.pose.V, l.r.spot); const has = (k) => v.asked.includes(k); G.review = v;
      const right = v.good && !v.popped && v.shotOK === 2 ? null : v.shotOK < 2 ? v.top.id : l.plan.shot; v.fixId = right; if (has('feet') && v.posOK < 2) v.items[2].text += ` ${D.foot(K.bestFoot(l.plan.from, l.r.ideal, l.r.wing, h())).name} would have got you there.`; if (right) { const f = K.resolve(l.b, K.perfect(l.b, right, l.plan.wing, h())); if (f.out.result === 'in') v.fix = { r: f, name: f.shot.name, contact: K.contactOf(f.pose.n, f.pose.V, f.spot) }; else v.fixId = null; }
      if (!G.again) { if (!G.rally) stat(l.b, v.readOK, v.good); if (has('read') || has('side') || has('touch')) skill('read', v.items[0].ok); skill('shot', v.shotOK); if (has('feet')) skill('feet', v.posOK); if (has('time')) skill('time', v.timeOK); persist(); }
    } else if (l && !l.plan) { G.review = v = { good: false, title: 'You let it go', main: 'Press the key just after the ball bounces on your side.', items: [], cues: K.cues(l.b), truth: K.truth(l.b), score: 0, ball: l.b, asked: ['time'] }; if (!G.again) stat(l.b, false, false); }
    if (G.rally) scorePoint(); else if (G.level && !G.again) { G.level.scores.push(v.score); G.level.marks.push(v.good ? (v.popped || !v.shotOK ? 1 : 2) : 0); if (G.level.scores.length >= G.level.def.balls) endLevel(); } recap(); ui();
  }
  // Loop the last shot from the side, with the better ball drawn next to it.
  function recap() {
    const l = G.last, v = G.review, c = G.clip, lastS = c.ps[c.ps.length - 1]; S3.setView('result'); clearMarks(); if (!l || !l.r || !lastS || !l.plan) { G.recap = [Math.max(c.start, c.end - 1.4), c.end]; G.speed = 0.4; G.T = G.recap[0]; G.playing = true; S3.setView(l && !l.plan ? 'play' : 'side'); return; }
    const t0 = l.b.t0 + l.r.t; let end = t0 + (l.r.whiff ? 0.5 : (l.r.out.e ? l.r.out.e.t : 0.7) + 0.25); const e = l.r.out.e; if (e) S3.mark('land', { x: e.s[0], y: Math.max(0.01, e.s[1] - 0.015), z: e.s[2] });
    if (v.fix && !v.good) { const q = v.fix.r.out.e; S3.mark('good', { x: q.s[0], z: q.s[2] }); S3.setPaths([{ sim: v.fix.r.sim, end: q.t, color: '#7dffb0' }]); end = Math.max(end, t0 + q.t); } G.recap = [Math.max(c.start, t0 - 0.45), end]; G.speed = 0.35; G.T = G.recap[0]; G.playing = true;
  }
  function endLevel() { const L = G.level, avg = L.scores.reduce((a, c) => a + c, 0) / L.scores.length; L.avg = Math.round(avg); L.stars = avg >= 85 ? 3 : avg >= 70 ? 2 : avg >= 45 ? 1 : 0; L.over = true; if (L.def.id !== 'weak') save.stars[L.def.id] = Math.max(save.stars[L.def.id] || 0, L.stars); persist(); }
  function scorePoint() { const R = G.rally; if (R.counted) return; R.counted = true; R[R.win]++; R.log = R.win; R.n++; R.best = Math.max(R.best, R.shots); if (R[R.win] >= 5) { R.over = true; if (G.level) { const m = R.you - R.cpu; G.level.over = true; G.level.stars = m >= 3 ? 3 : m > 0 ? 2 : R.you >= 3 ? 1 : 0; save.stars[G.level.def.id] = Math.max(save.stars[G.level.def.id] || 0, G.level.stars); persist(); } } }

  // ---- serving ----
  G.serveSpec = () => { const o = G.serve, sv = D.serve(o.type), k = 0.45 + o.power * 0.75, base = Math.max(35, Math.abs(sv.top)), flat = ['shovel', 'dead', 'fast'].includes(o.type); return { top: o.ver === 'back' ? -base * k : o.ver === 'top' ? base * k : o.ver === 'side' ? -6 : 0, side: o.ver === 'none' ? 0 : flat && o.ver !== 'side' ? sv.side : (o.ver === 'side' ? Math.sign(sv.side || -1) * Math.max(48, Math.abs(sv.side)) : sv.side) * k * h(), cork: o.ver === 'none' ? 0 : (sv.cork || 0) * h() }; };
  function serveClip() {
    const o = G.serve, s = G.serveSpec(), p = [-0.45 * h(), o.high, 1.5], sol = P.solveContactServe(p, o.depth > 1 ? 8 : 5, P.spinVec(s.top, s.side, s.cork), { x: o.x * h(), z: -o.depth }), real = { top: -sol.spin[0] / P.C.RPS, side: sol.spin[1] / P.C.RPS }, sim = P.simulate(sol.s, { maxT: 2.6 }), out = P.outcome(sim, 1, true), type = o.type === 'shovel' && o.ver === 'none' ? 'dead' : o.type;
    const st = { t: 0, p, serve: true, type, w: sol.s.slice(6), wing: type === 'backhandserve' ? 'B' : 'F', n: sol.n, V: sol.V, spot: K.serveSpot(sol.s), fake: o.ver === 'none' && type !== 'fast' ? 'back' : '' }, c = { serve: true, segs: [{ t0: 0, sim }], P: [], ps: [st], A: [], as: [], start: -1.3, end: (out.e ? out.e.t : 1) + 0.5 }, a = S3.serveRoot(type, p, h()), m = K.home(h()); c.P.start = a; c.A.start = { x: -0.22, z: 1.95 }; c.P.push({ t0: 0.2, t1: 0.65, x0: a.x, z0: a.z, x1: m.x, z1: m.z, foot: 'shuffle' });
    const x = sim.events.find((e) => e.type === 'cross'); return { c, plan: { o: { ...o }, s: real, contact: K.contactOf(sol.n, sol.V, st.spot), sol, sim, out, clear: x ? x.s[1] - P.C.R - P.C.H - P.C.NET : -1, bounces: sim.events.filter((e) => e.type === 'table' && e.side === -1).length } };
  }
  G.doServe = () => { const { c, plan } = serveClip(); G.servePlan = plan; G.rep = G.replyBall = null; G.clip = c; G.T = c.start; G.phase = 'play'; G.playing = true; G.last = null; G.review = null; G.again = false; clearMarks(); S3.setPaths(null); S3.setView('play'); G.toast = null; if (plan.out.result === 'in') answer({ s1: plan.sol.s, serve: true, speedOut: plan.sol.speed, out: plan.out }); else if (G.rally) G.rally.win = 'cpu'; if (G.phase === 'watch') { G.servePlan = null; } ui(); };
  function serveReview() {
    const q = G.servePlan, good = q.out.result === 'in', rep = G.rep, rb = G.replyBall, t = q.s, cm = Math.round(q.clear * 100), short = q.bounces > 1, spin = K.spinName({ main: t.top > 8 ? 'top' : t.top < -8 ? 'back' : 'none', dir: Math.abs(t.side) > 12 ? (t.side > 0 ? 'right' : 'left') : 'none', heavy: Math.max(Math.abs(t.top), Math.abs(t.side)) > 38 });
    const items = [{ k: 'Height', ok: q.clear < 0.1 ? 2 : q.clear < 0.18 ? 1 : 0, text: good ? `${cm} cm over the net.` : 'It did not cross the net legally.' }, { k: 'Length', ok: good ? 2 : 0, text: short ? 'Short: it would bounce twice, so they cannot loop it.' : 'Long: it pushes them back but lets them swing.' }, { k: 'Spin', ok: 2, text: `${Math.round(Math.hypot(t.top, t.side))} turns/s: ${spin}, as the receiver sees it.` }];
    let main = 'Try a shorter or softer serve.', won = false; if (good) { if (!rep || !rep.r || (rb && rb.out.result !== 'in')) { main = 'They could not return it.'; won = true; } else { const o = K.options(rb, K.autoWing(P.at(rb.sim.frames, rb.tPeak)[0], h()), h())[0]; main = `They answered with ${rep.r.shot.id === 'lift' ? 'an' : 'a'} ${rep.r.shot.name.toLowerCase()}. ${K.spinName(K.truth(rb)).replace(/^./, (x) => x.toUpperCase())} is coming back, so your next shot would be: ${o.shot.name.toLowerCase()}.`; } }
    return { serve: true, good, won, title: good ? (won ? 'Winning serve!' : 'Good serve') : 'Fault', main, items, cues: [], score: 0, asked: [], contact: q.contact };
  }

  // ---- starting things ----
  function clearMarks() { ['aim', 'land', 'good', 'spot'].forEach((m) => S3.mark(m, null)); }
  function reset() { G.level = G.rally = G.servePlan = G.review = G.plan = G.last = G.toast = G.demo = G.recap = G.step = null; G.pace = 0; clearMarks(); S3.setPaths(null); }
  G.setMode = (m) => { reset(); G.mode = m; if (m === 'moves') return G.showMove(); G.phase = m === 'learn' ? 'home' : 'setup'; attract(); ui(); };
  G.setupTab = (t) => { G.tab = t; G.setMode('practice'); };
  G.openLevel = (id) => {
    reset(); G.mode = 'learn'; let def = D.levels.find((l) => l.id === id); if (id === 'weak') { const w = G.weakest(); def = { id: 'weak', ch: 'For you', name: 'Your weak spots', goal: '', balls: 6, pace: 0, asks: ['read', 'side', 'shot'], gen: w.flatMap((a) => K.AREAS[a].gen), learn: ['Balls you miss most often:', ...w.map((a) => K.AREAS[a].name)] }; }
    G.level = { def, scores: [], marks: [], over: false }; G.asks = def.asks || ['read', 'shot']; G.hint = !!def.hint; G.pace = def.pace || 0; if (def.explain) return G.explain(0); G.phase = 'brief'; sample(def); ui();
  };
  // Behind the lesson card: the coach plays one of the balls it is about.
  function sample(def) { const b = ballFrom(() => K.makeSpec(def.gen ? def.gen[0] : { top: [40, 50], side: 0, speed: [7, 8], depth: 'long' }, h())); demoBall(b, K.options(b, K.autoWing(P.at(b.sim.frames, b.tPeak)[0], h()), h())[0].id); S3.setView('side'); }
  G.startLevel = () => { const d = G.level.def; if (d.rally) { G.rally = { skill: d.rally, you: 0, cpu: 0, first: 'cpu', n: 0, shots: 0, best: 0 }; return G.nextPoint(); } G.nextBall(); };
  G.startMatch = () => { const m = G.match; reset(); G.mode = 'match'; G.asks = m.skill > 0.6 ? ['read', 'side', 'shot'] : ['read', 'shot']; G.hint = m.skill < 0.3; G.pace = m.live ? 2 : 0; G.rally = { skill: m.skill, you: 0, cpu: 0, first: m.first, n: 0, shots: 0, best: 0 }; G.nextPoint(); };
  G.server = () => { const R = G.rally; return Math.floor(R.n / 2) % 2 === 0 ? R.first : R.first === 'you' ? 'cpu' : 'you'; };
  G.nextPoint = () => { const R = G.rally; Object.assign(R, { win: null, shots: 0, counted: false }); G.last = G.servePlan = G.review = G.toast = G.recap = null; if (G.server() === 'you') { G.phase = 'serve'; standServe(); return ui(); } begin(ballFrom(() => K.makeSpec({ serve: R.skill > 0.6 ? ['pendulum', 'reverse', 'hook', 'tomahawk', 'backhandserve', 'shovel', 'dead', 'fast'] : ['pendulum', 'backhandserve', 'fast', 'shovel'], fake: R.skill > 0.6, skill: R.skill }, h()))); };
  function standServe() { const { c, plan } = serveClip(); G.serveNow = plan; G.clip = c; G.T = c.start; G.playing = false; S3.setPaths(null); clearMarks(); S3.setView('play'); }
  G.previewServe = () => { if (G.phase === 'serve' || (G.phase === 'setup' && G.mode === 'practice' && G.tab === 'serve')) standServe(); };
  G.nextBall = () => { if (G.rally) return G.nextPoint(); if (!G.level) { G.phase = 'setup'; G.review = G.last = G.recap = null; attract(); return ui(); } const L = G.level; if (!L.bag || !L.bag.length) L.bag = L.def.gen.concat(L.def.gen).sort(() => Math.random() - 0.5); const g = L.bag.pop(); begin(ballFrom(() => K.makeSpec(g, h()))); };
  G.retry = () => { const b = G.last && G.last.b; if (!b || b.t0 || !b.spec || b.spec.shot) return; begin(K.makeBall(b.spec), { again: true }); };
  G.canRetry = () => { const b = G.last && G.last.b; return !!(b && !b.t0 && b.spec && !b.spec.shot && !G.rally); };
  G.labSpec = () => { const l = G.lab; return { kind: l.kind, serve: l.serve, top: +l.top, side: +l.side, cork: +l.cork, speed: +l.speed, x: +l.x, z: +l.z, arc: +l.arc, disguise: l.disguise, fromX: l.kind === 'serve' ? 0.45 : 0 }; };
  G.playLab = (watch) => { const b = K.makeBall(G.labSpec()); if (b.out.result !== 'in' || b.tLow - b.tb < 0.05) { G.note = 'That ball cannot land on the table. Try less speed, more topspin, or deeper.'; return ui(); } G.note = ''; G.last = null; if (watch) { G.b = b; G.clip = clipFor(b); G.clip.end = b.tEnd + 0.15; G.phase = 'demo'; G.demo = { title: 'Incoming: ' + K.spinName(K.truth(b)), sub: K.cues(b)[1] || K.cues(b)[0], back: 'setup' }; loop(0.35, 'side'); return ui(); } G.asks = ['read', 'side', 'shot']; G.hint = !!G.labHint; begin(b); };
  G.surprise = () => { G.last = null; G.asks = ['read', 'side', 'shot']; G.hint = !!G.labHint; const all = D.levels.filter((l) => l.gen).flatMap((l) => l.gen); begin(ballFrom(() => K.makeSpec(K.pick(all), h()))); };
  function loop(speed, view) { G.T = G.clip.start; G.recap = [G.clip.start, G.clip.end]; G.playing = true; G.speed = speed; clearMarks(); S3.setPaths(null); if (view) S3.setView(view); }

  // The coach plays the ball, correctly or with a chosen misread.
  function demoBall(b, id, readAs, foot, from, side) {
    from = from || K.home(h()); const wing = side || K.autoWing(P.at(b.sim.frames, K.timeAt(b, D.shot(id).u))[0], h()), plan = K.perfect(b, id, foot ? 'F' : wing, h(), from); if (readAs) plan.read = readAs; if (foot) plan.foot = foot; const r = K.resolve(b, plan), base = b.t0; let c; { const d = Math.hypot(from.x - r.body.x, from.z - r.body.z); if (d > 0.7 && !foot) from = { x: r.body.x + ((from.x - r.body.x) * 0.7) / d, z: r.body.z + ((from.z - r.body.z) * 0.7) / d }; } if (b.spec.top == null) c = Object.assign({ segs: [{ t0: 0, sim: b.sim }], P: [], ps: [], A: [], as: [], start: 0 }); else c = clipFor(b, from); b.t0 = base; c.P.start = from; c.A.start = c.A.start || K.home(1);
    c.P.push({ t0: Math.max((b.t0 || 0) - 0.1, Math.min(crossT(b) * 0.5, r.t - 0.55)), t1: r.t - 0.05, x0: from.x, z0: from.z, x1: r.body.x, z1: r.body.z, foot: plan.foot }); c.ps.push({ t: r.t, p: r.real.slice(0, 3), n: r.pose.n, V: r.pose.V, spot: r.spot, wing: r.wing, shot: r.shot.id }); const m = K.home(h()); c.P.push({ t0: r.t + 0.22, t1: r.t + 0.7, x0: r.body.x, z0: r.body.z, x1: m.x, z1: m.z, foot: K.bestFoot(r.body, m, 'B', h()) }); if (r.sim) c.segs.push({ t0: r.t, sim: r.sim }); c.end = r.t + Math.max(0.75, r.out.e ? r.out.e.t + 0.3 : 0.9); G.clip = c; loop(0.35); return r;
  }
  G.show = (id, readAs) => { const b = G.review && G.review.ball || G.b; if (!b || b.tb == null) return; if (!G.stash) G.stash = { clip: G.clip }; const r = demoBall(b, id, readAs); S3.setView('result'); G.phase = 'demo'; G.demo = { title: readAs ? K.RESULT[r.out.result](r).replace(/^./, (x) => x.toUpperCase()) : `${r.shot.name}: ${r.shot.does.toLowerCase()}`, sub: readAs ? 'This is what the wrong read does to the same shot.' : r.shot.why, back: 'result' }; ui(); };
  G.closeDemo = () => { const bk = G.demo.back; G.demo = null; G.phase = bk; if (bk === 'result') { G.clip = G.stash.clip; G.stash = null; recap(); } else attract(); ui(); };
  G.replay = (v) => { G.speed = v; G.playing = true; TT.ui.bar(); };

  // Spin in five pictures
  const EX = [
    { t: 'Same speed, different spin', s: 'Topspin dips early. Backspin floats further. Only the spin is different.', b: [[60, 0, 'top'], [0, 0, 'none'], [-60, 0, 'back']], v: 'explain' },
    { t: 'Sidespin bends the ball', s: 'It curves left or right through the air.', b: [[5, 65, 'side'], [0, 0, 'none'], [5, -65, 'side']], v: 'top', mid: 1 },
    { t: 'Topspin climbs off your racket', s: 'Hold the racket still and upright: the ball shoots up. So tilt the racket down.', b: [[60, 0, 'top']], bat: 0, v: 'racket' },
    { t: 'Backspin drops off your racket', s: 'Same still racket: the ball dives into the net. So tilt the racket up.', b: [[-60, 0, 'back']], bat: 0, v: 'racket' },
    { t: 'The right angle cancels the spin', s: 'Tilted down for topspin, tilted up for backspin. That is the whole secret.', b: [[60, 0, 'top'], [-60, 0, 'back']], bat: 1, v: 'racket' },
  ];
  G.explainN = EX.length; G.explain = (i) => { const e = EX[i]; G.phase = 'explain'; G.ex = { i, t: e.t, s: e.s, alt: 0 }; build(); S3.setView(e.v); ui(); };
  function build() {
    const e = EX[G.ex.i]; let list, bat = null; if (e.bat == null) list = e.b.map((q, j) => ({ sim: P.simulate([e.mid ? 0 : (j - 1) * 0.4, 1.02, -1.45, 0, 1.8, 6, q[0] * P.C.RPS, q[1] * P.C.RPS, 0]), color: S3.SPIN[q[2]] })).map((q) => ({ ...q, end: (q.sim.events.find((x) => x.type === 'floor') || { t: 1.2 }).t }));
    else { const q = e.b[G.ex.alt % e.b.length], tilt = e.bat ? (q[0] > 0 ? -0.42 : 0.6) : 0, n = [0, Math.sin(tilt), -Math.cos(tilt)], p = [0, 1.02, 0.95], a = [0, 1.0, -0.55, 0, 1.65, 4.6, q[0] * P.C.RPS, 0, 0], s1 = P.simulate(a, { maxT: 0.32 }), at = s1.frames[s1.frames.length - 1].s, out = P.simulate(P.hit(at, n, [0, 0, -1.6], 0.62), { maxT: 0.9 }), fr = s1.frames.concat(out.frames.slice(1).map((f) => ({ t: f.t + s1.end, s: f.s }))); p[1] = at[1]; p[2] = at[2] + 0.03; list = [{ sim: { frames: fr, events: [], end: s1.end + out.end }, end: s1.end + out.end, color: S3.SPIN[q[2]] }]; bat = { p, n }; }
    G.clip = { explain: list, bat, segs: [], start: 0, end: Math.max(...list.map((q) => q.end)) + 0.5 }; G.T = 0; G.recap = [0, G.clip.end]; G.speed = 0.4; G.playing = true;
  }

  // Moves library
  const DEMO = { push: [-42, 5.2, 0.6], drop: [-40, 3.9, 0.42], block: [70, 9.5, 1.14], punch: [10, 7, 1.1], chopblock: [70, 9, 1.1], drive: [10, 7, 1.12], loop: [30, 7.5, 1.14], lift: [-45, 5.2, 1.12], counterloop: [90, 11, 1.14], hook: [30, 7.5, 1.14, 0.55], fade: [30, 7.5, 1.14, 0.1], strawberry: [-20, 3.9, 0.42, -0.2], sidepush: [-42, 5.2, 0.6], sideblock: [70, 9.5, 1.14], flick: [0, 3.9, 0.42], banana: [-35, 3.9, 0.42, -0.2], smash: [0, 5, 0.95, 0.3, 0.9], chop: [60, 10, 1.15], fish: [50, 11, 1.15], lob: [20, 12, 1.12] };
  G.showMove = () => {
    const m = G.move, id = m[m.tab]; let r = null; G.level = G.rally = G.review = null; G.phase = 'moves'; S3.setPaths(null); clearMarks();
    if (m.tab === 'serves') { const sv = D.serve(id), o = G.serve; G.serve = { type: id, ver: id === 'dead' ? 'none' : sv.top > 0 ? 'top' : 'back', power: 0.7, depth: id === 'fast' ? 1.18 : 0.42, x: -0.2, high: 0.93 }; const q = serveClip(); G.serve = o; G.clip = q.c; G.clip.end = 1.1; G.servePlan = null; loop(0.35, G.viewSet || 'front'); }
    else if (m.tab === 'footwork') { const fast = id === 'stepback', near = id === 'stepin', x = { stay: 0.28, onestep: 0.35, shuffle: 0.5, crossover: 0.62, stepin: 0.3, stepback: 0.25, pivot: -0.5 }[id] * h(), sh = near ? 'flick' : fast ? 'fish' : 'loop', b = K.makeBall({ kind: 'stroke', top: fast ? 60 : near ? 0 : 30, side: 0, speed: fast ? 10 : near ? 3.9 : 6.5, x, z: near ? 0.42 : 1.12, fromX: 0 }), to = K.idealStance(P.at(b.sim.frames, K.timeAt(b, D.shot(sh).u)), 'F', h()), d = { stay: [0, 0], onestep: [-0.38, 0], shuffle: [-0.85, 0], crossover: [-1.55, 0], stepin: [-0.1, 0.65], stepback: [0, -0.75], pivot: [0.8, -0.05] }[id]; G.b = b; r = demoBall(b, sh, null, id, { x: to.x + d[0] * h(), z: Math.max(1.58, to.z + d[1]) }); S3.setView(G.viewSet || 'feet'); }
    else { const s = D.shot(id), d = DEMO[id], w = K.wingFor(s, m.wing), b = K.makeBall({ kind: 'stroke', top: d[0], side: 0, speed: d[1], z: d[2], x: (d[3] != null ? d[3] : w === 'F' ? 0.3 : -0.35) * h(), arc: d[4], fromX: 0 }), home = K.home(h()); G.b = b; r = demoBall(b, id, null, null, home); if (r.wing !== w) { const plan = K.perfect(b, id, w, h(), home), q = K.resolve(b, plan), c = clipFor(b, home); c.P.push({ t0: crossT(b) * 0.7, t1: q.t - 0.05, x0: home.x, z0: home.z, x1: q.body.x, z1: q.body.z, foot: plan.foot }); c.ps.push({ t: q.t, p: q.real.slice(0, 3), n: q.pose.n, V: q.pose.V, spot: q.spot, wing: w }); if (q.sim) c.segs.push({ t0: q.t, sim: q.sim }); c.end = q.t + 0.9; G.clip = c; loop(0.35); r = q; } S3.setView(G.viewSet || 'body'); }
    G.moveTilt = r && r.pose ? r.pose.tilt / P.DEG : null; ui();
  };
  G.moveSteps = () => { const m = G.move, id = m[m.tab], t = G.clip.ps.length ? G.clip.ps[G.clip.ps.length - 1].t : 0; if (m.tab === 'serves') return D.serve(id).steps.map((s) => ({ t: s[0], text: s[1] })); if (m.tab === 'footwork') { const f = D.foot(id); return [{ t: G.clip.P[0].t0, text: f.how }, { t, text: 'Hit once your feet have landed.' }, { t: t + 0.6, text: 'Push back towards the middle straight away.' }]; } const s = D.shot(id); return [{ t: t - 0.45, text: s.stance }, { t: t - 0.26, text: 'Racket back. Face: ' + s.angle.charAt(0).toLowerCase() + s.angle.slice(1) }, { t, text: `${s.contact} ${s.timing}` }, { t: t + 0.15, text: s.follow }, { t: t + 0.6, text: s.recover }]; };

  G.moveContact = () => { const q = G.clip && G.clip.ps[G.clip.ps.length - 1]; return q ? K.contactOf(q.n, q.V, q.spot) : null; };

  // ---- contact lab ----
  G.touch = { x: 0, y: -0.35, dir: -90, speed: 6, solid: 0.35, spot: 0, ball: 'serve', goal: 'back' };
  G.touchRun = () => {
    const o = G.touch, r = (G.touchR = K.labContact(o)), miss = r.out.result === 'miss', e = r.out.e; let c;
    if (r.serve) { const type = Math.abs(r.side) < 14 ? (r.top < -14 ? 'shovel' : 'pendulum') : r.side < 0 ? 'pendulum' : 'reverse', a = S3.serveRoot(type, r.s, 1), m = K.home(1); c = { serve: true, segs: miss ? [{ t0: 0, sim: P.simulate(r.s, { maxT: 0.6 }) }] : [{ t0: 0, sim: r.sim }], P: [{ t0: 0.2, t1: 0.65, x0: a.x, z0: a.z, x1: m.x, z1: m.z, foot: 'shuffle' }], A: [], as: [], ps: [{ t: 0, p: r.s.slice(0, 3), serve: true, type, w: r.s1.slice(6), wing: 'F', n: r.n, V: r.V, spot: o.spot, fake: '' }], start: -1.3 }; c.P.start = a; c.A.start = K.home(1); r.at0 = 0; }
    else { const from = K.home(1), i = K.idealStance(r.s, 'F', 1); c = clipFor(r.b, from); c.P.push({ t0: r.t * 0.3, t1: r.t - 0.08, x0: from.x, z0: from.z, x1: i.x, z1: i.z, foot: K.bestFoot(from, i, 'F', 1) }, { t0: r.t + 0.25, t1: r.t + 0.7, x0: i.x, z0: i.z, x1: from.x, z1: from.z, foot: 'shuffle' }); c.ps.push({ t: r.t, p: r.s.slice(0, 3), wing: 'F', n: r.n, V: r.V, spot: o.spot }); if (!miss) c.segs.push({ t0: r.t, sim: r.sim }); r.at0 = r.t; }
    c.end = r.at0 + (e ? e.t : 0.7) + 0.45; G.clip = c; clearMarks(); S3.setPaths(miss ? null : [{ sim: r.sim, end: e ? e.t : 1, color: r.out.result === 'in' ? '#7dffb0' : '#ff6b5e' }]); if (e && !miss) S3.mark(r.out.result === 'in' ? 'good' : 'land', { x: e.s[0], y: Math.max(0.01, e.s[1] - 0.015), z: e.s[2] });
    const g = K.GOALS.find((q) => q.id === o.goal); G.touchOK = !!g && g.ball === o.ball && g.ok(r, o); if (G.touchOK && !G.touchShown) { save.goals = save.goals || {}; if (!save.goals[g.id]) { save.goals[g.id] = 1; persist(); G.touchNew = true; } }
    G.recap = null; G.T = r.at0; G.playing = false; S3.setView('contact');
  };
  G.touchPlay = () => { G.recap = [Math.max(G.clip.start, G.touchR.at0 - 0.6), G.clip.end]; G.T = G.recap[0]; G.speed = 0.35; G.playing = true; S3.setView('result'); };
  G.touchGoal = (id) => { const g = K.GOALS.find((q) => q.id === id), n = g.ball === 'serve'; G.touchShown = false; Object.assign(G.touch, n ? { x: 0, y: -0.35, dir: -90, speed: 6, solid: 0.35, spot: 0 } : { x: 0, y: 0, dir: 90, speed: 4, solid: 0.6, spot: 0 }, { ball: g.ball, goal: id }); G.touchRun(); };
  G.touchSolve = () => { const g = K.GOALS.find((q) => q.id === G.touch.goal); G.touchShown = true; Object.assign(G.touch, K.labSolve(g)); G.touchRun(); };

  function attract() { if (G.mode === 'practice' && G.tab === 'touch') return G.touchRun(); if (G.mode === 'practice' && G.tab === 'serve') return standServe(); const b = K.makeBall({ kind: 'stroke', top: 45, side: -25, speed: 8, x: 0.3 * h(), z: 1.12, fromX: 0.1 }); G.b = b; demoBall(b, 'loop'); S3.setView('hero'); }
  G.weakest = () => Object.keys(K.AREAS).map((a) => { const s = save.areas[a]; return { a, v: s && s.n >= 1 ? (s.read + s.land + 1) / (2 * s.n + 2) : 0.62 }; }).sort((x, y) => x.v - y.v).slice(0, 3).map((o) => o.a);
  G.setHand = (v) => { save.hand = v; persist(); S3.setHand(v); G.setMode(G.mode); };

  G.kit = { demoBall, serveClip, clipFor, ballFrom, cpuReply };

  // ---- main loop ----
  // In pause mode the film slows down around the opponent's contact, which is the moment to look at.
  function film() { const b = G.b, r = G.T - b.t0; if (G.pace) return PACE[G.pace]; if (G.rally && b.t0 && !G.rewatch) return r < -0.15 ? 0.8 : r < 0.1 ? 0.3 : 0.45; if (r < -0.3) return b.serve ? 0.75 : 0.8; if (r < -0.1) return 0.35; if (r < 0.06) return 0.09; return 0.4; }
  let prev = performance.now(), lastSp = 0.5, lastT = -99;
  G.tick = (now) => {
    const real = clamp((now - prev) / 1000, 0, 0.05); prev = now; const c = G.clip; if (!c) return; const old = G.T, ph = G.phase, b = G.b;
    if (G.playing) {
      let sp = G.speed; if (sp < 1 && G.recap && !c.explain && ph !== 'review') { let w = 0; for (const q of c.ps) w = Math.max(w, Math.exp(-(((G.T - q.t) / 0.1) ** 2))); sp *= 1 - 0.68 * w; } /* ease into the contact and out again */ if (ph === 'watch' || G.rewatch) sp = film(); else if (ph === 'time') sp = G.timeSpeed; else if (ph === 'play') sp = G.pace ? PACE[G.pace] : G.servePlan ? (G.T < -0.25 ? 0.8 : G.T < 0.12 ? 0.25 : 0.6) : 0.5; if (!G.pace && ['watch', 'play'].includes(ph) && !G.servePlan) { const q = c.ps[c.ps.length - 1]; if (q) sp = Math.min(sp, 0.5) * (1 - 0.6 * Math.exp(-(((G.T - q.t) / 0.13) ** 2))) + Math.max(0, sp - 0.5) * (1 - Math.exp(-(((G.T - q.t) / 0.3) ** 2))); } /* your own contact is worth seeing too */ if (!G.pace && ph !== 'time' && Math.abs(G.T - lastT) < 0.05) sp = lastSp + (sp - lastSp) * (1 - Math.exp(-real * 14)); /* no sudden changes of film speed */ lastSp = sp; G.T += real * sp; lastT = G.T;
      if (G.wind != null) { G.T = Math.max(G.wind, old - real * 1.1); if (G.T <= G.wind) { G.wind = null; commit(); } }
      else if (ph === 'watch') { const rel = G.T - b.t0; if (!G.rewatch && rel > 0.1 && S3.view === 'watch') S3.setView('play'); if (!G.pace) { if (rel >= b.tf) { G.T = b.t0 + b.tf; ask(); } } else if (G.swing != null && rel >= G.swing - LEAD) commit(); else if (rel > b.tEnd + 0.1) { G.last = { b, plan: null }; c.end = b.t0 + b.sim.end; G.phase = 'play'; if (G.rally) G.rally.win = 'cpu'; ui(); } }
      else if (ph === 'ask' && G.rewatch) { if (G.T > b.t0 + 0.12) S3.setView('play'); if (G.T >= b.t0 + b.tf) { G.T = b.t0 + b.tf; G.rewatch = false; G.playing = false; ui(); } }
      else if (ph === 'time') { const rel = G.T - b.t0; if (rel >= Math.min(b.tLow + 0.12, b.tEnd)) { G.plan.t = Math.min(b.tLow + 0.1, b.tEnd - 0.01); G.timed = true; commit(); } }
      else if (ph === 'play') { if (G.T >= c.end) { G.T = c.end; finish(); } }
      else if (G.recap && G.T >= G.recap[1]) { if (ph === 'explain') { G.ex.alt++; build(); } else if (ph === 'review') TT.review.end(); else G.T = G.recap[0]; }
      if (!['home', 'setup', 'brief', 'explain', 'result', 'moves'].includes(ph)) sounds(old, G.T);
    }
    warmUp(); const asking = ['watch', 'ask', 'time', 'play'].includes(ph); G.reveal = !asking || G.hint || (ph === 'play' && !G.rally);
    const lab = ph === 'setup' && G.mode === 'practice' && G.tab === 'touch'; S3.draw(G.clip, G.T, { streak: ph !== 'review', dots: ph !== 'review' || S3.view === 'play', reveal: ph === 'review' ? S3.view === 'play' : lab ? G.playing : G.reveal, arrows: ph === 'result' || ph === 'demo' || ph === 'moves' || ph === 'brief' || lab || (asking && G.hint), trail: ph === 'result' && G.review && !G.review.serve ? (G.review.good ? '#7dffb0' : '#ff6b5e') : null }); S3.render(real); TT.ui.frame();
  };
})();
