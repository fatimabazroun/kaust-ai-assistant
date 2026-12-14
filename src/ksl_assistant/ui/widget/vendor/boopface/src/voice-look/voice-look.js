// The colourful voice look (0.10), loaded on first use by boopface-voice-look.js.
// While the voice kit runs: listening / speaking = light rising from the bottom of the
// head (method after Jakub Antalik's voice-glow, MIT, rewritten), thinking = coloured
// dots with white flashes, and a flowing colour ring on the edge. Every value is the
// user's export of 2026-12-04; only the palette changes. Everything is drawn inside the
// avatar's own shadow root.
import { Ring, shapeFromPoints } from './liquid-ring.js';

const S = {
  size: 1.08, height: .6, inner: 2, bloom: 2, band: 1.9, bandW: .65, bandPos: 1.75, bandMid: .2, bandSide: 1, bandInset: .35,
  flow: .95, hueRange: 32, sat: 1.05, core: .75, stroke: .25, strokeW: 6, strokeOn: true,
  dotCount: 160, dotSize: 3.25, dotSpeed: .35, dotSpread: .84, dotTwinkle: .9, dotGlow: .5,
  sparkCount: 200, sparkSize: 1.95, sparkRate: 1.25, sparkSharp: 27, sparkGlint: 0, sparkHalo: 0, sparkHaloSize: 0, sparkBase: 0,
  ring: { width: 2, vary: .2, wobble: 0, gap: 0, hi: .8, glow: .2, spread: 1.05, dark: .7, spin: 1, stripe: 1.2, warm: .6, flow: 1, sat: 1.05 },
};

export const PALETTES = {"colorful":{"name":"彩虹","dark":["rgb(255, 70, 120)","rgb(60, 190, 255)","rgb(175, 70, 255)","rgb(60, 220, 130)","rgb(255, 150, 40)","rgb(90, 100, 255)","rgb(40, 200, 190)"],"light":["rgb(255, 201, 21)","rgb(126, 196, 255)","rgb(180, 40, 230)","rgb(235, 100, 160)","rgb(255, 176, 122)","rgb(154, 160, 255)","rgb(127, 217, 238)"]},"ocean":{"name":"海洋","dark":["rgb(80, 140, 255)","rgb(40, 200, 230)","rgb(120, 90, 255)","rgb(30, 170, 210)","rgb(160, 80, 240)","rgb(60, 110, 255)","rgb(40, 190, 180)"],"light":["rgb(40, 100, 240)","rgb(20, 160, 200)","rgb(90, 60, 230)","rgb(20, 130, 180)","rgb(130, 50, 220)","rgb(40, 80, 230)","rgb(20, 150, 150)"]},"sunset":{"name":"日落","dark":["rgb(255, 110, 60)","rgb(255, 180, 40)","rgb(255, 60, 90)","rgb(255, 210, 80)","rgb(240, 70, 140)","rgb(255, 140, 50)","rgb(230, 50, 110)"],"light":["rgb(235, 80, 30)","rgb(230, 150, 10)","rgb(230, 30, 70)","rgb(225, 175, 30)","rgb(215, 40, 110)","rgb(235, 110, 20)","rgb(205, 30, 90)"]},"forest":{"name":"森林","dark":["rgb(70, 220, 120)","rgb(40, 200, 180)","rgb(140, 230, 80)","rgb(30, 170, 140)","rgb(190, 235, 70)","rgb(50, 190, 110)","rgb(30, 150, 120)"],"light":["rgb(30, 170, 80)","rgb(20, 150, 130)","rgb(90, 180, 30)","rgb(20, 130, 100)","rgb(130, 180, 20)","rgb(30, 150, 80)","rgb(20, 120, 90)"]},"candy":{"name":"糖果","dark":["rgb(255, 90, 170)","rgb(255, 120, 220)","rgb(210, 80, 255)","rgb(255, 150, 190)","rgb(180, 110, 255)","rgb(255, 70, 140)","rgb(230, 100, 240)"],"light":["rgb(235, 40, 140)","rgb(230, 70, 190)","rgb(180, 40, 230)","rgb(235, 100, 160)","rgb(150, 70, 230)","rgb(230, 30, 110)","rgb(200, 60, 210)"]},"ice":{"name":"冰川","dark":["rgb(150, 230, 255)","rgb(90, 200, 255)","rgb(190, 240, 255)","rgb(120, 190, 255)","rgb(160, 220, 250)","rgb(80, 170, 255)","rgb(200, 235, 255)"],"light":["rgb(30, 160, 220)","rgb(20, 130, 210)","rgb(60, 180, 230)","rgb(40, 120, 220)","rgb(50, 160, 220)","rgb(20, 110, 220)","rgb(70, 170, 230)"]},"gold":{"name":"金色","dark":["rgb(255, 200, 70)","rgb(255, 170, 40)","rgb(255, 220, 110)","rgb(240, 150, 30)","rgb(255, 235, 140)","rgb(230, 160, 40)","rgb(250, 210, 90)"],"light":["rgb(200, 140, 10)","rgb(190, 120, 0)","rgb(210, 160, 30)","rgb(180, 110, 0)","rgb(205, 170, 40)","rgb(175, 115, 5)","rgb(195, 150, 20)"]},"mono":{"name":"黑白","dark":["rgb(215, 215, 215)","rgb(180, 180, 180)","rgb(190, 190, 190)","rgb(160, 160, 160)","rgb(170, 170, 170)","rgb(150, 150, 150)","rgb(155, 155, 155)"],"light":["rgb(60, 60, 60)","rgb(90, 90, 90)","rgb(85, 85, 85)","rgb(110, 110, 110)","rgb(105, 105, 105)","rgb(125, 125, 125)","rgb(120, 120, 120)"]}};
const LOBES = [ { x: 0, w: 74, h: 46, band: 0 }, { x: -36, w: 54, h: 40, band: 1 }, { x: 36, w: 54, h: 40, band: 1 },
  { x: -72, w: 48, h: 32, band: 2 }, { x: 72, w: 48, h: 32, band: 2 }, { x: -108, w: 42, h: 26, band: 1 }, { x: 108, w: 42, h: 26, band: 1 } ];
const THEME = { dark: { stroke: 1.16, inner: .47, bloom: .89, sat: 1.2, bright: 1.1, hueDur: 12 }, light: { stroke: 1.2, inner: .85, bloom: .5, sat: 1.6, bright: .95, hueDur: 8.5 } };
const MOB = { glowW: 1.15, glowH: 2.1, spacing: 1.35, rangeW: 1.25, rangeH: 1.2, fade: 77, reach: 3, spread: .45, flow: 60, bend: 70,
  bandWidth: 2.4, bandCurve: 1.55, bandSpread: .9, bandSkew: .12, bandPos: .35, aberration: .89 };
const BAND_COLORS = { dark: { core: '255, 255, 255', above: '255, 70, 80', mid: '90, 255, 150', below: '80, 140, 255' },
                      light: { core: '197, 139, 255', above: '255, 122, 182', mid: '126, 196, 255', below: '45, 255, 171' } };
const rgba = (c, a) => a >= 1 ? c : c.replace('rgb(', 'rgba(').replace(')', `, ${a})`);
const follow = (prev, target, dt, att, rel) => prev + (target - prev) * (1 - Math.exp(-dt / (target > prev ? att : rel)));
const wrapX = (x, span) => ((((x + span / 2) % span) + span) % span) - span / 2;
const edgeEnv = (x, span) => { const t = x / (span / 2 + 4); return Math.max(0, 1 - t * t); };
const pingPong = x => { const f = x % 2; return f < 1 ? f : 2 - f; };
function bell(t, p, sigma, skew) {
  const side = t < 0 ? 1 - skew : 1 + skew, s = Math.max(.05, sigma * side);
  const v = Math.exp(-Math.pow(Math.abs(t) / s, p)), tail = Math.exp(-Math.pow(1 / s, p));
  return Math.max(0, (v - tail) / (1 - tail));
}
function luminance(color) {
  const m = String(color || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return 0;
  const n = parseInt(m[1], 16); return (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255;
}

const STYLE = `
.vl-holder { position: absolute; pointer-events: none; z-index: 3; }
/* the aurora (listening / speaking) lies over the face, eyes included, blended as a whole */
.vl-holder.vl-blend { mix-blend-mode: screen; }
.vl-holder.vl-blend.light { mix-blend-mode: multiply; }
/* the light inside the head blends as a whole with the avatar under it (screen on a dark head, multiply on a white one) */
.vl-vg { position: absolute; left: 0; top: 0; transform-origin: 0 0; pointer-events: none; opacity: 0; transition: opacity .55s ease; mix-blend-mode: screen; isolation: isolate; }
.vl-vg.on { opacity: 1; }
.vl-vg > i, .vl-vg > canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.vl-vg[data-st="think"] > :not(.dots), .vl-vg:not([data-st="think"]) > .dots { display: none !important; }
.vl-ring { position: absolute; pointer-events: none; mix-blend-mode: screen; opacity: 0; transition: opacity .5s ease; }
.vl-ring.light { mix-blend-mode: normal; }
.vl-ring.on { opacity: 1; } .vl-ring.light.on { opacity: .55; }`;

export function attachVoiceLook(face, { getStage, isEnabled, getPalette }) {
  // An empty box inside the avatar: the overlays are placed from its position.
  const host = document.createElement('div');
  host.className = 'vl-host';
  host.style.cssText = 'position:absolute;width:0;height:0;overflow:visible;pointer-events:none';
  face.shadowRoot.append(host);
  // The light inside the head is put INTO the avatar's own drawing, just above the head and under the eyes:
  // flat view: a foreignObject right after #head in the SVG; 3D view: a layer right after the face plate.
  // So the eyes always cover it. The edge (ring / prism) stays in an overlay: it sits on the outline.
  const NS = 'http://www.w3.org/2000/svg';
  const vgWrap = document.createElement('div');
  vgWrap.innerHTML = '<div class="vl-vg"><i></i><i></i><canvas></canvas><canvas></canvas><i></i><canvas class="dots"></canvas></div>';
  const vg = vgWrap.firstElementChild;
  const flatG = document.createElementNS(NS, 'g'), flatFO = document.createElementNS(NS, 'foreignObject');
  flatG.setAttribute('pointer-events', 'none'); flatG.append(flatFO);
  const layer3d = document.createElement('div'); layer3d.className = 'layer vl-layer';
  const holder = document.createElement('div'); holder.className = 'vl-holder';
  holder.innerHTML = '<canvas class="vl-ring"></canvas>';
  const front = document.createElement('div'); front.className = 'vl-holder vl-blend';
  host.append(front, holder);
  const ringCanvas = holder.querySelector('.vl-ring');
  // the page's style does not reach inside the avatar's shadow roots: give each one its own copy
  const styled = new WeakSet();
  const ensureStyle = root => { if (!root || styled.has(root)) return; const st = document.createElement('style'); st.textContent = STYLE; root.append(st); styled.add(root); };
  ensureStyle(face.shadowRoot);
  // where the in-head light lives this frame; returns head units → its own px (unit scale) or null
  function placeInside(light) {
    const sr = face.shadowRoot, svg = sr?.querySelector('svg'), headUse = sr?.getElementById('head');
    const flat = svg && getComputedStyle(svg).visibility !== 'hidden';
    if (flat && headUse) {
      ensureStyle(sr);
      if (flatG.previousElementSibling !== headUse) headUse.after(flatG);
      flatG.setAttribute('transform', headUse.getAttribute('transform') || '');
      Object.entries({ x: box.x, y: box.y, width: box.w, height: box.h }).forEach(([k, v]) => flatFO.setAttribute(k, v));
      if (vg.parentNode !== flatFO) flatFO.append(vg);
      flatFO.style.mixBlendMode = light ? 'multiply' : 'screen';
      vg.style.transform = 'none'; vg.style.mixBlendMode = 'normal';
      const m = headUse.getScreenCTM?.();
      return m ? Math.hypot(m.a, m.b) : 1;
    }
    const root3 = sr?.querySelector('.view-3d')?.shadowRoot, plate = root3?.querySelector('.head > .layer.face');
    if (!plate) return null;
    ensureStyle(root3);
    if (plate.nextElementSibling !== layer3d) plate.after(layer3d);
    const size = plate.offsetWidth || face.getBoundingClientRect().width, u = size / 240;
    Object.assign(layer3d.style, { width: size + 'px', height: size + 'px', transform: plate.style.transform, overflow: 'visible' });
    if (vg.parentNode !== layer3d) layer3d.append(vg);
    vg.style.mixBlendMode = light ? 'multiply' : 'screen';
    vg.style.transform = `matrix(${.94 * u},0,0,${.94 * u},${7.2 * u},${7.2 * u}) translate(${box.x}px, ${box.y}px)`;
    return .94 * u;
  }
  const ring = new Ring(ringCanvas);
  let maskUrl = '', d0 = null, box = null, shape = null, bottom = null, styleKey = '';
  let level = 0, rawLevel = 0, lastLevelAt = 0, bands = [0, 0, 0], phase = 0;

  // the level the Voice Kit feeds the face
  const baseSet = face.setVoiceLevel.bind(face);
  face.setVoiceLevel = v => { rawLevel = Array.isArray(v) ? Math.max(...v) : +v || 0; lastLevelAt = performance.now(); return baseSet(v); };

  // dots + sparks (same random set for the life of the page)
  const rnd = Math.random;
  const mk = n => Array.from({ length: n }, (_, i) => ({ r: Math.sqrt(rnd()), ax: rnd() * Math.PI, az: rnd() * Math.PI * 2, ph: rnd() * Math.PI * 2,
    sp: (.25 + rnd() * .7) * (rnd() < .5 ? -1 : 1), size: .55 + rnd() * .9, col: i % 7, tw: rnd() * 6.28, twf: 1 + rnd() * 3, fph: rnd() * 6.28, ff: .35 + rnd() * .9 }));
  const parts = mk(S.dotCount), sparks = mk(S.sparkCount);

  const lobes = (colors, alpha, sw, sh, y, fade) => LOBES.map((L, i) => `radial-gradient(ellipse calc(${(L.w * sw * S.size).toFixed(1)}px * var(--vw)) calc(${(L.h * sh * S.size).toFixed(1)}px * var(--vh) * var(--l${i})) at calc(50% + var(--x${i}) * var(--vw)) calc(100% + ${(y * S.size).toFixed(1)}px), ${rgba(colors[i % colors.length], alpha)} 0%, transparent ${fade}%)`).join(', ');
  const range = (w, h, mid, tail = 0) => `radial-gradient(ellipse calc(${(w * MOB.rangeW * S.size).toFixed(1)}px * var(--vw)) calc(${(h * MOB.rangeH * S.size).toFixed(1)}px * var(--vh) + var(--bh)) at 50% 100%, white 0%, rgba(255,255,255,.5) ${mid}%${tail ? `, rgba(255,255,255,${tail}) 85%` : ''}, transparent 100%)`;
  function restyle(colors, light) {
    const th = THEME[light ? 'light' : 'dark'], k = S.size;
    const [inner, bloom, halo, band, stroke, dots] = vg.children;
    const filt = `hue-rotate(var(--hue)) brightness(${th.bright}) saturate(${(th.sat * S.sat).toFixed(2)})`;
    const mask2 = (el, r) => { el.style.webkitMaskImage = el.style.maskImage = `${r}, ${maskUrl}`; el.style.maskComposite = 'intersect'; el.style.webkitMaskComposite = 'source-in'; el.style.maskSize = el.style.webkitMaskSize = '100% 100%, 100% 100%'; };
    inner.style.background = lobes(colors, .46, MOB.glowW * .9, MOB.glowH * .9, 0, MOB.fade); mask2(inner, range(170, 64, 45, .3));
    inner.style.opacity = `calc(var(--glow) * ${(th.inner * S.inner).toFixed(2)})`; inner.style.filter = filt;
    bloom.style.background = lobes(colors, light ? .7 : .9, MOB.glowW * 1.15, MOB.glowH * 1.5, 0, MOB.fade + 2); mask2(bloom, range(200, 130, 35));
    bloom.style.opacity = `calc(var(--glow) * ${(th.bloom * S.bloom).toFixed(2)})`; bloom.style.filter = `blur(${(10 * k).toFixed(1)}px) ${filt}`;
    const bb = 3.5 * MOB.bandWidth / 2 * k;
    for (const [el, b] of [[band, bb], [halo, bb * 3]]) { el.style.filter = `blur(${b.toFixed(2)}px) ${filt}`; el.style.webkitMaskImage = el.style.maskImage = maskUrl; el.style.maskSize = el.style.webkitMaskSize = '100% 100%'; }
    dots.style.webkitMaskImage = dots.style.maskImage = maskUrl; dots.style.maskSize = dots.style.webkitMaskSize = '100% 100%';
    const core = light
      ? `radial-gradient(ellipse calc(${40 * k * S.core}px * var(--vw)) calc(${30 * k * S.core}px * var(--vh)) at 50% calc(100% + ${2 * k}px), rgba(0,0,0,.55) 0%, rgba(0,0,0,.22) 35%, transparent 70%)`
      : `radial-gradient(ellipse calc(${30 * k * S.core}px * var(--vw)) calc(${30 * k * S.core}px * var(--vh)) at 50% calc(100% + ${2 * k}px), rgba(255,255,255,.45) 0%, rgba(255,255,255,.14) 30%, transparent 65%)`;
    stroke.style.display = S.strokeOn ? '' : 'none';
    stroke.style.background = `${core}, ${lobes(colors, 1, MOB.glowW, MOB.glowH, 2, MOB.fade)}`;
    stroke.style.webkitMaskImage = stroke.style.maskImage = `${range(170, 64, 45)}, ${maskUrl}, ${maskUrl}`;
    stroke.style.maskSize = stroke.style.webkitMaskSize = `100% 100%, calc(100% - ${2 * S.strokeW}px) calc(100% - ${2 * S.strokeW}px), 100% 100%`;
    stroke.style.maskPosition = stroke.style.webkitMaskPosition = 'center, center, center';
    stroke.style.maskRepeat = stroke.style.webkitMaskRepeat = 'no-repeat';
    stroke.style.maskComposite = 'intersect, exclude'; stroke.style.webkitMaskComposite = 'source-in, xor';
    stroke.style.opacity = `calc(var(--glow) * ${(th.stroke * S.stroke).toFixed(2)})`; stroke.style.filter = filt;
  }
  function drawBand(cw, ch, h, w, lift, lvl, res, light) {
    const [, , haloC, bandC] = vg.children, cols = BAND_COLORS[light ? 'light' : 'dark'];
    for (const c of [haloC, bandC]) { const W = Math.round(cw * res), H = Math.round(ch * res); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'); g.setTransform(res, 0, 0, res, 0, 0); g.clearRect(0, 0, cw, ch); }
    if (!bottom) return;
    const k = S.size, centre = cw / 2, half = 170 * MOB.rangeW * k * w;
    const apex = Math.min(ch * .82, (64 * MOB.rangeH * k * h + lift) * MOB.bandPos * S.bandPos);
    const inset = 7 * k * S.bandInset, ceiling = ch * (1 - .55 * S.bandSide * (.6 + .4 * Math.min(1, h / 2)));
    const pts = [];
    for (const [x, yb] of bottom) {
      if (!isFinite(yb) || yb - inset < ceiling) continue;
      const t = Math.max(-1, Math.min(1, (x - centre) / Math.max(1, half)));
      const edge = Math.pow(Math.min(1, Math.abs(x - centre) / (cw / 2)), 1.5);
      pts.push([x, yb - inset - apex * bell(t, MOB.bandCurve, MOB.bandSpread, MOB.bandSkew) * S.bandMid * (1 - edge)]);
    }
    const strength = Math.min(1, lift / Math.max(1e-3, MOB.bend * k)), alpha = Math.min(1, .6 * 1.8 * S.band * strength);
    if (alpha < .005 || pts.length < 2) return;
    const bw = MOB.bandWidth * S.bandW * (1 + .35 * lvl), split = MOB.aberration * (.35 + .65 * lvl), dy = (4 + 12 * split) * k, dx = 4 * split * k;
    const base = (light ? .4 : .42) * alpha, thickness = 14 * bw * k * .5, x0 = pts[0][0], x1 = pts[pts.length - 1][0];
    const faded = (g, rgb, a) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(.1, `rgba(${rgb},${a.toFixed(3)})`); gr.addColorStop(.9, `rgba(${rgb},${a.toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`); return gr; };
    const trace = (g, ox, oy) => { g.beginPath(); g.moveTo(pts[0][0] + ox, pts[0][1] + oy); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + ox, pts[i][1] + oy); };
    const hg = haloC.getContext('2d'); hg.lineCap = hg.lineJoin = 'round'; hg.strokeStyle = faded(hg, cols.core, base * .3); hg.lineWidth = thickness * 2.2; trace(hg, 0, 0); hg.stroke();
    const bg = bandC.getContext('2d'); bg.lineCap = bg.lineJoin = 'round';
    for (const r of [{ rgb: cols.above, a: 1, ox: dx, oy: -dy }, { rgb: cols.mid, a: .55, ox: dx * .35, oy: -dy * .35 }, { rgb: cols.below, a: 1, ox: -dx, oy: dy }, { rgb: cols.core, a: .9, ox: 0, oy: 0 }])
      for (const [wm, am] of [[1, .16], [.72, .2], [.46, .26], [.22, .34]]) { bg.strokeStyle = faded(bg, r.rgb, base * r.a * am); bg.lineWidth = Math.max(.6, thickness * wm); trace(bg, r.ox, r.oy); bg.stroke(); }
  }
  function drawDots(cw, ch, t, res, light, colors) {
    const c = vg.children[5], W = Math.round(cw * res), H = Math.round(ch * res);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d'); g.setTransform(res, 0, 0, res, 0, 0); g.clearRect(0, 0, cw, ch);
    const R = cw / 2 * S.dotSpread, cx = cw / 2, cy = ch / 2 + ch * .04, k = cw / 200;
    g.globalCompositeOperation = light ? 'source-over' : 'lighter';
    const place = p => {
      const th = p.ph + p.sp * t * S.dotSpeed, px = p.r * Math.cos(th), py0 = p.r * Math.sin(th);
      const py = py0 * Math.cos(p.ax), pz = py0 * Math.sin(p.ax);
      return [px * Math.cos(p.az) - py * Math.sin(p.az), px * Math.sin(p.az) + py * Math.cos(p.az), (pz / Math.max(p.r, .05) + 1) / 2];
    };
    for (const p of parts) {
      const [x, y, depth] = place(p), a = (.25 + .75 * depth) * (1 - S.dotTwinkle * (.5 - .5 * Math.sin(t * p.twf + p.tw)));
      const rad = Math.max(.35, p.size * S.dotSize * (.45 + .75 * depth) * k), col = colors[p.col], X = cx + x * R, Y = cy + y * R;
      const gr = g.createRadialGradient(X, Y, 0, X, Y, rad * 4); gr.addColorStop(0, rgba(col, .35 * a * S.dotGlow)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(X, Y, rad * 4, 0, 6.2832); g.fill();
      g.fillStyle = rgba(col, a); g.beginPath(); g.arc(X, Y, rad, 0, 6.2832); g.fill();
    }
    for (const p of sparks) {
      const [x, y, depth] = place(p), flash = Math.pow(.5 + .5 * Math.sin(t * p.ff * S.sparkRate * 2.2 + p.fph), S.sparkSharp);
      const a = Math.min(1, (S.sparkBase + (1 - S.sparkBase) * flash) * (.5 + .5 * depth)); if (a < .01) continue;
      const rad = Math.max(.35, p.size * .8 * S.sparkSize * (.6 + .5 * depth) * k * (1 + .6 * flash));
      g.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`; g.beginPath(); g.arc(cx + x * R, cy + y * R, rad, 0, 6.2832); g.fill();
    }
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let last = performance.now(); const t0 = last;
  let raf = 0;
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(now) {
    // Runs while the look is showing, and until it has faded out; the avatar
    // wakes it again at the next voice step.
    raf = (isEnabled() && getStage()) || +getComputedStyle(vg).opacity > .01 || +getComputedStyle(ringCanvas).opacity > .01 ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(.1, (now - last) / 1000); last = now; const t = (now - t0) / 1000;
    const stage = isEnabled() ? getStage() : null;           // 'listening' | 'thinking' | 'speaking' | null
    const on = !!stage, st = stage === 'thinking' ? 'think' : stage === 'speaking' ? 'answer' : 'listen';
    const skin = face.getSkin?.(), skinned = skin != null && skin !== 'none' && skin !== '' && skin !== 0;
    const light = !skinned && luminance(face.getAttribute('color')) > .5;
    const colors = PALETTES[getPalette()]?.[light ? 'light' : 'dark'] || PALETTES.colorful.dark;
    if (!on && +getComputedStyle(vg).opacity < .01 && +getComputedStyle(ringCanvas).opacity < .01 ) return;

    // place the holder over the avatar's box
    const hostR = host.getBoundingClientRect(), fr = face.getBoundingClientRect();
    for (const el of [holder, front]) Object.assign(el.style, { left: fr.left - hostR.left + 'px', top: fr.top - hostR.top + 'px', width: fr.width + 'px', height: fr.height + 'px' });
    const hr = holder.getBoundingClientRect();
    const sr = face.shadowRoot, d = sr?.getElementById('headShape')?.getAttribute('d');
    if (d && d !== d0) {
      d0 = d;
      const n = d.match(/-?[\d.]+/g).map(Number), xs = n.filter((_, i) => !(i % 2)), ys = n.filter((_, i) => i % 2), pp = [];
      for (let i = 0; i + 1 < n.length; i += 2) pp.push([n[i], n[i + 1]]);
      box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      maskUrl = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box.x} ${box.y} ${box.w} ${box.h}' preserveAspectRatio='none'><path d='${d}'/></svg>`)}")`;
      shape = shapeFromPoints(pp); ring.setShape(shape);
      const N = 64; bottom = [];
      for (let i = 0; i <= N; i++) { const x = box.x + .5 + (box.w - 1) * i / N; let yMax = -Infinity;
        for (let j = 0; j < pp.length; j++) { const [x1, y1] = pp[j], [x2, y2] = pp[(j + 1) % pp.length]; if ((x1 - x) * (x2 - x) > 0 || x1 === x2) continue; const y = y1 + (y2 - y1) * (x - x1) / (x2 - x1); if (y > yMax) yMax = y; }
        bottom.push([x - box.x, yMax - box.y]); }
      styleKey = '';
    }
    if (!box) return;
    const key = maskUrl.length + '|' + colors.join() + '|' + light;
    if (key !== styleKey) { restyle(colors, light); styleKey = key; vg.classList.toggle('light', light); front.classList.toggle('light', light); ringCanvas.classList.toggle('light', light); }

    // voice level → envelope, bands, flow (after voice-glow's driver)
    const raw = on && st !== 'think' ? (now - lastLevelAt < 300 ? rawLevel : 0) : 0;
    level = follow(level, raw, dt, .06, .35);
    bands = bands.map((b, i) => follow(b, raw * [.75 + .25 * Math.sin(t * 7.1), .7 + .3 * Math.sin(t * 9.3 + 1), .6 + .4 * Math.sin(t * 13.7 + 2)][i], dt, .04, .25));
    const eff = level + (1 - level) * .18 * (.5 + .5 * Math.sin(2 * Math.PI * t / 5)), k = S.size;
    const h = .5 + MOB.reach * S.height * eff, w = .85 + MOB.spread * eff, lift = MOB.bend * k * S.height * eff;
    const span = 36 * MOB.spacing * LOBES.length * k;
    phase = (((phase + MOB.flow * k * S.flow * (st === 'answer' ? 1.3 : 1) * eff * dt) % span) + span) % span;
    const v = vg.style;
    v.setProperty('--glow', (.15 + .85 * eff).toFixed(3)); v.setProperty('--vh', h.toFixed(3)); v.setProperty('--vw', w.toFixed(3)); v.setProperty('--bh', lift.toFixed(1) + 'px');
    LOBES.forEach((L, i) => { const x = wrapX(L.x * MOB.spacing * k + phase, span); v.setProperty(`--x${i}`, x.toFixed(1) + 'px'); v.setProperty(`--l${i}`, ((.6 + .7 * bands[L.band]) * edgeEnv(x, span)).toFixed(3)); });
    const hrng = light ? S.hueRange * 2 : S.hueRange;
    v.setProperty('--hue', (-hrng + 2 * hrng * pingPong(t / THEME[light ? 'light' : 'dark'].hueDur)).toFixed(2) + 'deg');

    // head units → holder px
    let m = face.view !== '3d' ? sr?.getElementById('head')?.getScreenCTM?.() : null;
    if (!m || !m.a) { const u = fr.width / 240; m = { a: u * .94, b: 0, c: 0, d: u * .94, e: fr.left + u * 7.2, f: fr.top + u * 7.2 }; }
    const M = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e - hr.left, f: m.f - hr.top }, scale = Math.hypot(m.a, m.b);
    vg.style.width = box.w + 'px'; vg.style.height = box.h + 'px';
    // the aurora (listening / speaking) goes over the face, eyes included; the starlight (thinking) behind the eyes
    if (on) vg.dataset.st = st;
    let inScale = scale;
    if (vg.dataset.st === 'think') inScale = placeInside(light) ?? scale;
    else {
      if (vg.parentNode !== front) front.append(vg);
      vg.style.mixBlendMode = 'normal';
      vg.style.transform = `matrix(${M.a},${M.b},${M.c},${M.d},${M.e},${M.f}) translate(${box.x}px, ${box.y}px)`;
    }
    const inside = on;                                          // skins get the light too (it adds onto the skin, screen)
    vg.classList.toggle('on', inside);
    if (inside || +getComputedStyle(vg).opacity > .01) {
      if (vg.dataset.st === 'think') drawDots(box.w, box.h, t, Math.max(1, inScale * dpr), light, colors);
      else drawBand(box.w, box.h, h, w, lift, level, Math.max(1, inScale * dpr), light);
    }

    // the edge: the colour ring (the user's choice, 2026-12-04)
    const showRing = on;
    ringCanvas.classList.toggle('on', showRing);
    if (showRing || +getComputedStyle(ringCanvas).opacity > .01) {
      const X = M.a * shape.cx + M.c * shape.cy + M.e, Y = M.b * shape.cx + M.d * shape.cy + M.f, r0 = shape.r0 * scale, half = r0 * 1.7;
      Object.assign(ringCanvas.style, { left: X - half + 'px', top: Y - half + 'px', width: half * 2 + 'px', height: half * 2 + 'px' });
      const W = Math.round(half * 2 * dpr); if (ringCanvas.width !== W) { ringCanvas.width = ringCanvas.height = W; }
      ring.draw(t, { cx: half, cy: half, r0, rot: Math.atan2(m.b, m.a) }, { ...S.ring, width: Math.max(1, S.ring.width * r0 / 100), lvl: level }, dpr);
    }
  }
  wake();
  return { wake };
}
