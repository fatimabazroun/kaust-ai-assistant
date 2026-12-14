// 0.10 expression sneeze, loaded on first use by boopface-more-expressions.js.
// One player per face (create). The motion is the approved prototype's
// (final 2026-12-09: one up-down sneeze), unchanged.
// ctx.busy(): is any other player of the same face still moving.
export function create(ctx) {
  let raf = 0;
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const TAU = Math.PI * 2;
  const ease = t => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const ramp = (ms, a, b) => ease((ms - a) / (b - a)); // 0 before a, 1 after b

  // ---------------------------------------------------------------- expressions
  // Each: zh name, note, sliders [key, label, min, max, step, default, note],
  // spring (body), pullAt ('front' | 'back': where the head is pulled out),
  // total(P) ms, and targets(ms, P) → channel targets (all along the direction:
  // + = toward the chosen side).
  //   lead: head moves sideways   rise: head moves up (−) / down (+)
  //   pull: drag pull (0..25)     stretch: along the axis (−.035...055)
  //   turn: 3D yaw toward the side (°)   pitch: 3D nod (+ looks up)
  //   gaze: 3D eyes toward the side (−1..1)
  //   eyeX / eyeY: both eyes moved   gap: eyes apart (+) / together (−)
  //   size: eye size factor − 1      open / openB: upper / lower lid openness (0..1)
  //   slant: lid angle (°, + = lower toward the side)   shake: wind / effort tremble (0..1+)
  //   antA / antU: antenna along / up   scale: head size factor − 1
  const EXPR = {
    sneeze: {
      zh: '打喷嚏', note: '眯眼往上仰（只上下动）、憋两下，猛地往前一冲、闭眼全身抖，再弹回原位',
      spring: [300, 15], pullAt: 'back',
      sliders: [
        ['windup', '憋气', 0, 150, 5, 150, '往后仰、吸气的幅度（%）'],
        ['burst', '冲劲', 0, 150, 5, 130, '打出去那一下的幅度（%）'],
        ['stretch', '拉长', 0, 100, 1, 74, '打出去时头被甩长的程度'],
        ['lidTop', '憋气上眼皮', 0, 100, 1, 56, '憋气时上眼皮张开多少，100 = 全开'],
        ['lidBot', '憋气下眼皮', 0, 100, 1, 30, '同上，下眼皮'],
        ['shake', '抖动', 0, 200, 5, 100, '打出去时抖的幅度（%）'],
        ['aah', '憋气时间', 300, 1500, 50, 1300, '两下吸气一共多久（毫秒）'],
      ],
      total: P => P.aah + 150 + 120 + 900,
      targets(ms, P) {
        const W = P.windup / 100, B = P.burst / 100, L = P.stretch / 100, A = P.aah;
        const t1 = A * .6, t2 = A, t3 = A + 150, t4 = t3 + 120; // aah, hitch, hold, choo
        // Breathing in: two steps (the second a short hitch), held, then out.
        const inhale = ms < t3 ? .75 * ramp(ms, 0, t1) + .25 * ramp(ms, t1 + 40, t2) : 0;
        const choo = ms >= t3 && ms < t4 + 140 ? 1 : 0;        // the burst (springs carry it on)
        const after = ms >= t4 + 140;
        const shut = ms >= t3 - 60 && ms < t4 + 420;           // eyes shut through the sneeze (2026-12-06: from just before the burst)
        const reopen = ramp(ms, t4 + 420, t4 + 620);
        const iw = inhale * W;
        // Eyes shut = the component's own closed eye (its sleep pose), both the same.
        const open = after ? 1 : lerp(1, P.lidTop / 100, iw > 0 ? inhale : 0);
        const openB = after ? 1 : lerp(1, P.lidBot / 100, iw > 0 ? inhale : 0);
        const holdShake = ms > t2 && ms < t3 ? .35 : 0;
        if (runDir === 0) return {
          // 喷嚏 (2026-12-09, no side): the same as the side sneeze without the side.
          // Breathing in exactly as there; the sneeze drops the head and squashes it
          // evenly to both sides (the chin stays where it is), a nod in 3D.
          lead: 0, rise: -5 * iw + 4 * B * choo, scale: .045 * iw - .03 * B * choo,
          pull: 0, stretch: .055 * L * B * choo - .02 * iw,
          turn: 0, pitch: 9 * iw - 7 * B * choo, shut: shut && !after ? 1 : shut ? 1 - reopen : 0,
          gaze: 0, eyeX: 0, eyeY: -7 * iw + 4 * B * choo, gap: 0, size: 0, open, openB,
          antA: 0, antU: 2 * iw, shake: holdShake + (choo ? 1.6 : 0) * P.shake / 100,
        };
        return {
          // Breathing in: straight up (no sideways move); the sneeze goes out to the side.
          lead: 16 * B * choo, rise: -5 * iw + 4 * B * choo, scale: .045 * iw - .03 * B * choo,
          pull: 25 * L * B * choo, stretch: .055 * L * B * choo - .02 * iw,
          turn: 0, pitch: 9 * iw - 7 * B * choo, shut: shut && !after ? 1 : shut ? 1 - reopen : 0,
          gaze: 0, eyeX: 0, eyeY: -7 * iw + 4 * B * choo, gap: 0, size: 0, open, openB,
          antA: -9 * B * choo, antU: 2 * iw, shake: holdShake + (choo ? 1.6 : 0) * P.shake / 100,
        };
      },
    },
  };
  const CHANNELS = ['shut', 'lead', 'rise', 'scale', 'pull', 'stretch', 'turn', 'pitch', 'gaze', 'eyeX', 'eyeY', 'gap', 'size', 'open', 'openB', 'slant', 'antA', 'antU', 'shake'];
  const BODY = new Set(['lead', 'rise', 'scale', 'pull', 'stretch', 'turn', 'pitch']);
  const REST = { open: 1, openB: 1 };

  // ---------------------------------------------------------------- settings
  const defaults = () => Object.fromEntries(Object.entries(EXPR).map(([n, e]) => [n, Object.fromEntries(e.sliders.map(s => [s[0], s[5]]))]));
  // Slider defaults = the user's final settings (2026-12-01).
  const S = { expr: 'sneeze', dir: 1, show: 'both', speed: 1, sets: defaults() };
  const save = () => {};

  const faces = [];
  const IDLE = { w: 54, h: 58, rx: 27, topY: -36, bottomY: 36, topAL: 0, topAR: 0, bottomAL: 0, bottomAR: 0, scale: 1 };
  const SLEEP = { ...IDLE, w: 58, h: 56, rx: 28, topY: 7, bottomY: 14 }; // the component's POSES.sleep

  // ---------------------------------------------------------------- engine
  const ch = Object.fromEntries(CHANNELS.map(c => [c, { v: REST[c] ?? 0, vel: 0 }]));
  const val = c => ch[c].v;
  let clock = 0, last = performance.now(), run = null, pending = null, resetUntil = 0, loopOn = false, nextLoopAt = 0;
  let tugK = 0, tugV = 0, nextTug = 0, runDir = S.dir;
  const RESET_MS = 260, PAUSE_MS = 260; // switching rule: ease back, pause, then start

  function lockFaces(on) {
    for (const { el } of faces) {
      if (on) { el.noteActivity?.(); el._boredRoutine = null; el._look.x = el._look.y = 0; if (el._wanderTarget) el._wanderTarget.x = el._wanderTarget.y = 0; el._expressionLock = true; el._nextBlinkAt = Infinity; el._blinkAnim = null; el._blink = 1; }
      else { el._expressionLock = false; el._releaseExpressionLock?.(); el._nextBlinkAt = performance.now() + 900; }
    }
  }
  const busy = () => run || CHANNELS.some(c => Math.abs(ch[c].v - (REST[c] ?? 0)) > .01);
  function start() {
    lockFaces(true);
    if (busy()) { run = null; resetUntil = clock + RESET_MS; pending = { at: clock + RESET_MS + PAUSE_MS }; }
    else begin();
  }
  function begin() { run = { name: S.expr, start: clock }; runDir = S.dir; pending = null; tugK = tugV = 0; nextTug = clock + 900; lockFaces(true); }
  function stop() { run = null; pending = null; loopOn = false; }

  function step(dt) {
    clock += dt;
    if (pending && clock >= pending.at) begin();
    if (!run && !pending && loopOn && nextLoopAt && clock >= nextLoopAt) { nextLoopAt = 0; start(); }
    const s = dt / 1000;
    let T = null;
    if (run) {
      const E = EXPR[run.name], P = S.sets[run.name], ms = clock - run.start;
      if (E.tugs) {
        // Dragged: a spring toward 1 (the pull swells a little), with tugs back
        // (the eyes yank) and yanks forward (the puller wins again).
        const target = ms < 250 + P.dur ? 1 + .06 * Math.sin(ms / 1000 * TAU * .8) : 0;
        tugV += (-(tugK - target) * 170 - tugV * 12.5) * s; tugK += tugV * s;
        if (ms > 500 && ms < P.dur && clock >= nextTug) { tugV -= 3.2; nextTug = clock + 700 + Math.random() * 500; }
      }
      if (ms >= E.total(P)) { run = null; if (loopOn) nextLoopAt = clock + 700; else setTimeout(() => { if (!run && !pending && !ctx.busy()) lockFaces(false); }, 700); }
      else T = E.targets(ms, P, tugK);
    }
    const resetting = clock < resetUntil, spr = run ? EXPR[run.name].spring : [170, 16];
    for (const c of CHANNELS) {
      const target = T ? (T[c] ?? REST[c] ?? 0) : (REST[c] ?? 0), x = ch[c];
      const [k, d] = resetting ? [420, 41] : BODY.has(c) ? spr : c === 'shut' ? [3000, 110] : c === 'shake' || c === 'antA' || c === 'antU' ? [260, 30] : [520, 46]; // shut snaps (user, 2026-12-06: eyes closed a beat late)
      x.vel += (-(x.v - target) * k - x.vel * d) * s; x.v += x.vel * s;
    }
  }

  // 3D pose (yaw toward the side = runDir · turn).
  function pose3d() {
    if (!active()) return null;
    // Closed eyes stay a matching pair: less 3D wobble while they are shut.
    const t = clock / 1000, sh = val('shake') * (1 - .85 * clamp(val('shut'), 0, 1));
    return { yaw: clamp(runDir * val('turn') + sh * 1.8 * Math.sin(TAU * 5.3 * t + .6), -22, 22), pitch: clamp(val('pitch') + sh * 1.4 * Math.sin(TAU * 6.7 * t + 2.2), -15, 15), gazeX: runDir * clamp(val('gaze'), -1, 1), gazeY: 0 };
  }
  const active = () => !!(run || pending || busy());
  function hook3d(f) {
    const av = f.el._view3dState?.avatar; if (!av || av.__x) return;
    const orig = av.pose.bind(av);
    av.pose = p => {
      const mine = pose3d(); if (!mine) return orig(p);
      const el = f.el, lock = el._expressionLock, hc = el._headCenteringUntil; el._expressionLock = false; el._headCenteringUntil = 0;
      // Bend the outline without the "being touched → face the viewer" check
      // seeing a drag (as in the fly prototype; a component flag later).
      const real = el._dragJelly, idle = { active: false, returning: false }, bendJ = { ...real, active: false, returning: true };
      let reads = 0; Object.defineProperty(el, '_dragJelly', { configurable: true, get: () => (reads++ < 2 ? idle : bendJ) });
      try { return orig(mine); } finally { delete el._dragJelly; el._dragJelly = real; el._expressionLock = lock; el._headCenteringUntil = hc; }
    };
    av.__x = true;
  }
  // Antenna offset, added as the antenna module writes its spot (both views).
  function hookAntenna(f) {
    const dot = f.el._antennaDot; if (!dot || dot.__x) return;
    const set = dot.setAttribute.bind(dot);
    dot.setAttribute = (n, v) => {
      if (f.driving && (n === 'cx' || n === 'cy')) { const t = clock / 1000, sh = val('shake'); v = (+v + (n === 'cx' ? runDir * val('antA') + sh * 1.6 * Math.sin(TAU * 10.7 * t + .4) : -val('antU') + sh * 1.2 * Math.sin(TAU * 9.4 * t + 1.9))).toFixed(2); }
      return set(n, v);
    };
    dot.__x = true;
  }

  function eyePose(f) {
    const size = 1 + val('size'), o = clamp(val('open'), 0, 1.2), ob = clamp(val('openB'), 0, 1.2), a = runDir * val('slant');
    let w = 54 * size, h = 58 * size;
    // 3D: the turn and the stretch make the eyes look wider than flat ones.
    if (f.is3d) { const turn = Math.min(1, Math.abs(val('turn')) / 8); w *= 1 - .1 * turn - .045 * clamp(val('stretch') / .055, 0, 1); }
    const p = { ...IDLE, w, h, rx: w / 2, topY: -36 * o * size, bottomY: 36 * ob * size, topAL: a, topAR: a };
    // Shut: blend into the component's closed eye (sleep pose), the same for both eyes.
    const k = clamp(val('shut'), 0, 1);
    return k ? Object.fromEntries(Object.entries(p).map(([key, v]) => [key, lerp(v, SLEEP[key] ?? v, k)])) : p;
  }

  function apply() {
    const t = clock / 1000, on = active(), sh = val('shake'), dir = runDir;
    const jx = sh * 1.3 * (Math.sin(TAU * 7.3 * t) + .6 * Math.sin(TAU * 11.7 * t + .7)), jy = sh * 1.7 * (Math.sin(TAU * 8.6 * t + 1) + .5 * Math.sin(TAU * 13.4 * t + 2.1));
    const pullAt = EXPR[run?.name || S.expr].pullAt;
    for (const f of faces) {
      if (f.is3d) hook3d(f); hookAntenna(f);
      const el = f.el, j = el._dragJelly, m = el._eyeMicro;
      if (j.active) continue; // a real drag by the user wins
      if (!on) { if (f.driving) { f.driving = false; el._headMotion.style.transform = ''; el._finishDragReturn(null); m.lX = m.rX = m.lY = m.rY = 0; el._startMorph(IDLE, 200, x => x); f.poseKey = ''; } continue; }
      f.driving = true; j.returning = false;
      // Drag jelly: pulled out at the front (toward the side) or the back.
      const sideSign = pullAt === 'front' ? 1 : -1, pull = val('pull') + sh * 1.4 * Math.sin(TAU * 9 * t);
      if (dir === 0) {
        // No side: the same horizontal axis as the side sneeze, held in the middle.
        j.hotX = 120; j.hotY = 122;
        j.pullX = 0; j.pullY = sh * 1.8 * Math.sin(TAU * 10.3 * t + .8);
        j.angle = 0; j.anchorX = 50; j.anchorY = 50;
      } else {
        j.hotX = 120 + dir * sideSign * (f.is3d ? 80 : 72); j.hotY = 122;
        j.pullX = dir * sideSign * pull; j.pullY = sh * 1.8 * Math.sin(TAU * 10.3 * t + .8);
        j.angle = dir > 0 ? 0 : Math.PI; j.anchorX = 50 - dir * sideSign * 31; j.anchorY = 50;
      }
      j.stretch = clamp(val('stretch'), -.035, .055); j.shear = 0; j.x = j.y = 0;
      // Head move / size, level (no lean).
      const hm = el._headMotion; hm.style.transformBox = 'view-box'; hm.style.transformOrigin = '120px 128px';
      const sc = 1 + val('scale'), jel = sh * .004 * Math.sin(TAU * 11 * t);
      hm.style.transform = `translate(${(dir * val('lead') + jx).toFixed(2)}px, ${(val('rise') + jy).toFixed(2)}px) scale(${(sc + jel).toFixed(4)}, ${(sc - jel).toFixed(4)})`;
      // Eyes: moved together, spread, and (turned) the eye on the near rim handled
      // per view: flat slides toward the turn; 3D brings the rim eye in so the
      // gap between the eyes shrinks as in a real turn.
      const yawS = dir * val('turn'), a = Math.abs(yawS) / 19, s = Math.sign(yawS) || 1, front = s > 0 ? 'r' : 'l', back = s > 0 ? 'l' : 'r';
      const ex = dir * val('eyeX'), g = val('gap') / 2, ey = val('eyeY');
      m.lX = ex - g; m.rX = ex + g; m.lY = m.rY = ey;
      if (f.is3d) m[front + 'X'] += -s * 11 * a;
      else { m[front + 'X'] += s * 25 * a; m[back + 'X'] += s * 35 * a; }
      // Eye tremble: each eye its own while open; shut, they move as one.
      const open = 1 - clamp(val('shut'), 0, 1), te = .8 * sh * Math.sin(TAU * 12.5 * t), tf = .9 * sh * Math.sin(TAU * 14.1 * t + .5);
      m.lX += te; m.rX += lerp(te, .8 * sh * Math.sin(TAU * 12.5 * t + 1.7), open);
      m.lY += tf; m.rY += lerp(tf, .9 * sh * Math.sin(TAU * 14.1 * t + 2.2), open);
      // Eye pose through the component's morph (only when it changed).
      const p = eyePose(f), key = [p.w, p.h, p.rx, p.topY, p.bottomY, p.topAL].map(v => v.toFixed(1)).join();
      if (key !== f.poseKey) { f.poseKey = key; el._startMorph(p, 30, x => x); }
      el._resumeFrames?.();
    }
  }

  // Flat only, after its draw: the eye on the near rim narrower (a faked turn),
  // lids trembling with the effort.
  function installDraw(f) {
    const R = f.R, base = f.el._draw.bind(f.el);
    const scaleRx = (side, k) => { const b = R.getElementById(side + 'Base'); if (b) b.setAttribute('rx', (+b.getAttribute('rx') * k).toFixed(2)); };
    const lid = (side, dy) => { const top = R.getElementById(side + 'Top'); if (!top) return; const y = +top.getAttribute('y') + 90 + dy, a = /rotate\(([-\d.]+)/.exec(top.getAttribute('transform') || '')?.[1] || 0; top.setAttribute('y', (y - 90).toFixed(2)); top.setAttribute('transform', `rotate(${a} 0 ${y.toFixed(2)})`); };
    f.el._draw = now => {
      base(now); if (!f.driving || f.is3d) return;
      const yawS = runDir * val('turn'), a = Math.min(1, Math.abs(yawS) / 19), s = Math.sign(yawS) || 1, t = clock / 1000, sh = val('shake');
      scaleRx(s > 0 ? 'right' : 'left', 1 - .22 * a); scaleRx(s > 0 ? 'left' : 'right', 1 - .08 * a);
      if (sh > .01 && val('shut') < .3) { lid('left', sh * 1.4 * Math.sin(TAU * 13 * t)); lid('right', sh * 1.4 * Math.sin(TAU * 13 * t + 2)); }
    };
  }

  function frame(now) {
    const dt = Math.min(40, now - last) * S.speed; last = now;
    let left = dt; while (left > 0) { const s = Math.min(8, left); step(s); left -= s; }
    for (let k = faces.length - 1; k >= 0; k--) if (!faces[k].el.isConnected) faces.splice(k, 1);
    apply();
    raf = running() || active() ? requestAnimationFrame(frame) : 0;
  }

  function attach(el) {
    if (el.__sneezeFace) return;
    const f = { el, get is3d() { return String(el.getAttribute('view') || el._viewWanted || '2d').trim().toLowerCase() === '3d'; } /* setView('3d') sets no attribute (Studio) */, R: el.shadowRoot, driving: false, poseKey: '' };
    el.__sneezeFace = f; faces.push(f); installDraw(f);
  }
  // dir: 'left' | 'right' | anything else = straight (up and down, no side)
  function play(dir) { wake(); S.dir = dir === 'left' ? -1 : dir === 'right' ? 1 : 0; start(); }

  // Still moving? and hand the face back at once (see fly.js).
  function release() {
    run = null; pending = null; loopOn = false; resetUntil = 0;
    for (const c of CHANNELS) { ch[c].v = REST[c] ?? 0; ch[c].vel = 0; }
    apply();   // not active any more: every face it drove is reset here
  }

  const running = () => !!(run || pending);
  return { attach, play, stop: (...a) => { wake(); return stop(...a); }, active, release, running };
}
