// Moved in from the website (site/assets/face-reflection.js) for
// series 23 镜光玻璃: the component draws it for those skins only. tune() may return
// null: then everything this layer added is taken away again.
// Reflector panels (two, set apart): each a soft, rounded light painted on the front of the face, as
// if a white panel stood in front of it. The panel stays put in the room, so
// when the head turns or nods its reflection slides the other way across the
// glossy face and leaves it at the edge. Clipped to the head's outline and
// drawn inside the head's own motion group, so it squashes and bends with it.
export const REFLECTION_DEFAULTS = Object.freeze({
  reflOpacity: 0,     // 0 = off
  reflColor: '#ffffff',
  reflX: 120,         // centre, in the face's 240 × 240 drawing
  reflY: 70,
  reflWidth: 130,
  reflHeight: 40,
  reflRound: .6,      // 0 = square corners, 1 = round ends (a circle when square)
  reflAngle: 0,
  reflFade: .7,       // > 0 fades toward the bottom, < 0 toward the top
  reflBlur: 4,
  reflFollow: 2.2,    // how far it slides per degree of turn (opposite way)
  reflBlend: 'normal', // how the panel mixes with the face under it (screen, overlay…)
  reflDisp: 0,        // its own dispersion: fringe width at the sides of the head (face units); 0 = off
  reflDispVertical: .15, // how much of it shows at the top and bottom (0 = only at the sides)
  reflDispMode: 'spectrum', // 'spectrum': a rainbow (violet inside to red outside) round the side edges; 'sides': red right, blue left; 'lens': red round the outside
  reflDispFollow: .08, // extra fringe width per degree the head turns
  // A second panel, set the same way (refl2…).
  refl2Opacity: 0, refl2Color: '#ffffff', refl2X: 120, refl2Y: 190, refl2Width: 110, refl2Height: 24,
  refl2Round: .6, refl2Angle: 0, refl2Fade: -.6, refl2Blur: 4, refl2Follow: 2.2,
  refl2Blend: 'normal', refl2Disp: 0, refl2DispVertical: .15, refl2DispFollow: .08, refl2DispMode: 'spectrum',
});
// Glass body: how solid the head itself is. Below 1 the background shows
// through the tinted body (front face and, in 3D, its side wall).
export const BODY_DEFAULTS = Object.freeze({
  bodyOpacity: 1,     // 1 = solid, 0 = clear (only highlights, lines and eyes left)
  wallOpacity: 1,     // the 3D side wall, as a share of the body's
  blendMode: 'normal', // how the whole face mixes with the page colour behind it
  glassBlur: 0,       // frosted glass: blurs what is behind the head (px at 240 px); 0 = off
  glassSaturate: 1.2, // colour of what shows through: 1 = as is
  glassBright: 1.05,  // brightness of what shows through: 1 = as is
});
// White glint lines. Line 1 is the skin's own (glint…): here it gets an
// adjustable fade at the ends of each stretch, and in 3D it follows the turn
// (the skin's own following only reaches the flat drawing). Line 2 is drawn
// here, set the same way, and can be twice as wide.
export const GLINT_DEFAULTS = Object.freeze({
  glintFade: .06,     // line 1: how long each stretch fades in and out (share of the line)
  glintScaleX: 1, glintScaleY: 1, // line 1: stretch its loop wider / taller (1 = the head's outline)
  glint2Opacity: 0,   // line 2: 0 = off
  glint2Color: '#ffffff',
  glint2Width: 6, glint2Inset: .95, glint2Blur: 1, glint2OffsetX: 0, glint2OffsetY: 0,
  glint2Angle: 135,   // the axis the three stretches are laid along
  glint2Upper: 1, glint2UpperStart: 0, glint2UpperEnd: .25,
  glint2Middle: 0, glint2MiddleStart: .45, glint2MiddleEnd: .55,
  glint2Lower: .8, glint2LowerStart: .75, glint2LowerEnd: 1,
  glint2Fade: .1,
  glint2Follow: 0,    // slides toward the light (the side the head turns to)
  glint2Dash: 0, glint2Gap: 14,
  glint2ScaleX: 1, glint2ScaleY: 1, // stretch its loop wider / taller
  glint2Clip: true,   // cut off where it leaves the head
});
// A reflector panel on the antenna ball: a soft rounded light on the ball,
// clipped to it. Position and size are in ball radii from its centre.
export const BALL_DEFAULTS = Object.freeze({
  ballReflOpacity: 0, // 0 = off
  ballReflColor: '#ffffff',
  ballReflX: 0, ballReflY: -.4,      // centre, in radii from the ball's centre
  ballReflWidth: 1.1, ballReflHeight: .55, // in radii
  ballReflRound: 1, ballReflAngle: 0,
  ballReflFade: .5,   // > 0 fades toward the bottom, < 0 toward the top
  ballReflBlur: 1,    // softness, in tenths of a radius
  ballReflFollow: .25, // slides away from the light (pointer), in radii
  ballReflBlend: 'normal',
  ballReflDisp: 0,    // dispersion: fringe width at the ball's edge, in % of its radius; 0 = off
  ballReflDispVertical: .15, // how much shows at the top and bottom (0 = only at the sides)
  ballReflDispMode: 'spectrum', // as for the face panels
});
// The two panels: their key prefixes.
const PANELS = ['refl', 'refl2'];
// Dispersion, as light through glass: the red and blue parts of bright things
// are pulled apart a little, leaving red and cyan fringes on their edges.
// The panels carry their own (refl…Disp); these are for the eyes.
export const DISPERSION_DEFAULTS = Object.freeze({
  dispAngle: 0,       // eye fringes: direction the red part moves: 0 = right, 90 = down
  dispFollow: .08,    // eye fringes: extra width per degree the head turns
  dispEyes: 0,        // fringes on the eyes: 0 = off, 1 = strong
  dispEyeWidth: 1.5,  // eye fringe width, in screen pixels at 240 px
});
const on = t => PANELS.some(k => t[k + 'Opacity'] > 0);

const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent?.append(n); return n; };

// Keeps one colour channel (0 red, 1 green, 2 blue) and the alpha.
const channel = (c, result, parent) => node('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', result,
  values: [0, 1, 2].map(row => [0, 1, 2, 3, 4].map(col => (row === c && col === c ? 1 : 0)).join(' ')).join(' ') + ' 0 0 0 1 0' }, parent);

function inject(svg) {
  const head = svg.querySelector('#head');
  if (!head) return null;
  let group = svg.querySelector('g.site-refl');
  // Rebuilt when it was made by an older version of this file (a page left open).
  if (group && group.parentNode === head.parentNode && group.dataset.v === '9') return group;
  group?.remove();
  const defs = svg.querySelector('defs') || node('defs', {}, svg);
  for (const n of defs.querySelectorAll('[id^="site-refl"]')) n.remove();
  const clip = node('clipPath', { id: 'site-refl-clip' }, defs);
  node('use', { href: '#headShape', transform: head.getAttribute('transform') || '' }, clip);
  // A plain group (no clip or filter of its own), so each panel's blend mode
  // reaches the face painted under it.
  group = node('g', { class: 'site-refl', 'pointer-events': 'none', 'data-v': '9' });
  PANELS.forEach((k, i) => {
    const grad = node('linearGradient', { id: `site-refl-grad${i}`, x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    node('stop', { offset: '0' }, grad); node('stop', { offset: '1' }, grad);
    // Each copy's filter does the softening first; its region is the whole
    // drawing and more, so a soft edge is never cut off.
    const region = { filterUnits: 'userSpaceOnUse', x: '-240', y: '-240', width: '720', height: '720', 'color-interpolation-filters': 'sRGB' };
    const plainF = node('filter', { id: `site-refl-f${i}`, ...region }, defs);
    node('feGaussianBlur', { stdDeviation: '0' }, plainF);
    [0, 1, 2].forEach(c => {
      const f = node('filter', { id: `site-refl-f${i}${c}`, ...region }, defs);
      node('feGaussianBlur', { stdDeviation: '0', result: 'soft' }, f);
      node('feColorMatrix', { in: 'soft', type: 'matrix', values: [0, 1, 2].map(row => [0, 1, 2, 3, 4].map(col => (row === c && col === c ? 1 : 0)).join(' ')).join(' ') + ' 0 0 0 1 0' }, f);
    });
    const wrap = node('g', { class: 'site-refl-wrap', 'clip-path': 'url(#site-refl-clip)' }, group);
    buildCopies(wrap, `site-refl-f${i}`, `url(#site-refl-grad${i})`, defs);
  });
  // Under the eyes (the flat drawing keeps them in the same group); in 3D the
  // eyes are plates of their own in front anyway.
  const eye = svg.querySelector('#leftEye');
  let below = eye; while (below && below.parentNode !== head.parentNode) below = below.parentNode;
  if (below) head.parentNode.insertBefore(group, below); else head.parentNode.append(group);
  group._last = '';
  return group;
}

const KEYS = ['Opacity', 'Color', 'X', 'Y', 'Width', 'Height', 'Round', 'Angle', 'Fade', 'Blur', 'Follow', 'Blend', 'Disp', 'DispVertical', 'DispFollow', 'DispMode'];
function paint(svg, group, t, yaw, pitch) {
  const key = PANELS.map(k => KEYS.map(n => t[k + n]).join()).join('|') + yaw.toFixed(2) + ',' + pitch.toFixed(2);
  if (group._last === key) return;
  group._last = key;
  PANELS.forEach((k, i) => {
    const v = n => t[k + n], wrap = group.children[i];
    const rects = [...wrap.querySelectorAll('rect'), svg.querySelector(`#site-refl-f${i}m rect.hole`)];
    wrap.style.display = v('Opacity') > 0 ? '' : 'none';
    if (!(v('Opacity') > 0)) return;
    const [top, bottom] = svg.querySelectorAll(`#site-refl-grad${i} stop`);
    top.setAttribute('stop-color', v('Color')); top.setAttribute('stop-opacity', String(1 - Math.max(0, -v('Fade'))));
    bottom.setAttribute('stop-color', v('Color')); bottom.setAttribute('stop-opacity', String(1 - Math.max(0, v('Fade'))));
    for (const blur of svg.querySelectorAll(`[id^="site-refl-f${i}"] feGaussianBlur`)) blur.setAttribute('stdDeviation', String(v('Blur')));
    wrap.setAttribute('opacity', String(v('Opacity')));
    const w = v('Width'), h = v('Height'), dx = -yaw * v('Follow'), dy = pitch * v('Follow');
    // Round corners stay true circles however the panel is stretched: at 1
    // the short sides become half circles (a capsule; a circle when square).
    const r = v('Round') * Math.min(w, h) / 2;
    for (const rect of rects) {
      rect.setAttribute('x', String(-w / 2)); rect.setAttribute('y', String(-h / 2));
      rect.setAttribute('width', String(w)); rect.setAttribute('height', String(h));
      rect.setAttribute('rx', String(r)); rect.setAttribute('ry', String(r));
      rect.parentNode.setAttribute('transform', `translate(${v('X') + dx} ${v('Y') + dy}) rotate(${v('Angle')})`);
    }
    // Dispersion: share of spread, a fringe of Disp units 100 units out.
    const spread = (v('Disp') > 0 ? v('Disp') + Math.abs(yaw) * v('DispFollow') : 0) / 100;
    disperse(wrap, `site-refl-f${i}`, v('DispMode'), spread, v('DispVertical'), 120, 120, 100);
    const blend = v('Blend') && v('Blend') !== 'normal' ? v('Blend') : '';
    if (wrap.style.mixBlendMode !== blend) wrap.style.mixBlendMode = blend;
  });
}

// A gradient axis through the middle of the head at the given angle (as the
// skin draws it), and up to three bright stretches along it.
const axis = degrees => {
  const a = degrees * Math.PI / 180, k = Math.SQRT1_2;
  return { x1: .5 - Math.cos(a) * k, y1: .5 - Math.sin(a) * k, x2: .5 + Math.cos(a) * k, y2: .5 + Math.sin(a) * k };
};
function glintStops(color, fade, stretches) {
  const f = Math.max(.001, fade), out = [[0, 0]];
  for (const [start, end, bright] of stretches) {
    if (!(bright > 0) || !(end > start)) continue;
    const half = (end - start) / 2, e = Math.min(f, half);
    out.push([start, 0], [start + e, bright], [end - e, bright * .9], [end, 0]);
  }
  out.push([1, 0]);
  return out.sort((a, b) => a[0] - b[0]).map(([o, a]) => `<stop offset="${Math.min(1, Math.max(0, o))}" stop-color="${color}" stop-opacity="${a}"/>`).join('');
}
// Where the light is: the pointer, as -1…1 across about one and a half head
// widths around the face (centre when the pointer has not moved yet).
let pointer = null;
addEventListener('pointermove', e => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
// The reflection follows the pointer fully near the head, then fades out
// where the eyes stop following too (from 1.2 to 2.2 head widths away).
// Past that it rests: a reflection still sliding after a far-away pointer,
// with the eyes still, looked like it had a mind of its own.
function lightOf(face) {
  if (!pointer) return [0, 0];
  const r = face.getBoundingClientRect(), w = Math.max(1, r.width), span = w * 1.5;
  const dx = pointer.x - r.left - r.width / 2, dy = pointer.y - r.top - r.height / 2;
  const t = Math.max(0, Math.min(1, (Math.hypot(dx, dy) / w - 1.2) / 1.0));
  const keep = 1 - t * t * (3 - 2 * t);
  const c = v => Math.max(-1, Math.min(1, v));
  return [c(dx / span) * keep, c(dy / span) * keep];
}

// Line 1: the skin's glint, with its fade and (in 3D) its following.
function tuneGlint1(svg, t, light, solid) {
  const grad = svg.querySelector('#skin-sheen-glint'), line = svg.querySelector('[stroke="url(#skin-sheen-glint)"]');
  if (!grad || !line) return;
  const key = [t.glintColor, t.glintFade, t.upperStart, t.upperEnd, t.glintUpper, t.middleStart, t.middleEnd, t.glintMiddle, t.lowerStart, t.lowerEnd, t.glintLower].join();
  if (grad._key !== key && t.glintFade !== undefined && t.glintColor) {
    grad._key = key;
    grad.innerHTML = glintStops(t.glintColor, t.glintFade, [[t.upperStart, t.upperEnd, t.glintUpper], [t.middleStart, t.middleEnd, t.glintMiddle], [t.lowerStart, t.lowerEnd, t.glintLower]]);
  }
  // The skin rewrites the line's transform when it repaints; what it wrote
  // then is the new base under our stretch and slide.
  const now = line.getAttribute('transform') || '';
  if (line._base === undefined || now !== line._set) { line._base = now; line._move = undefined; }
  const move = solid && t.glintFollow ? `translate(${(light[0] * t.glintFollow).toFixed(2)} ${(light[1] * t.glintFollow).toFixed(2)}) ` : '';
  const sx = t.glintScaleX ?? 1, sy = t.glintScaleY ?? 1;
  const stretch = sx !== 1 || sy !== 1 ? `translate(120 120) scale(${sx} ${sy}) translate(-120 -120) ` : '';
  const change = move + stretch;
  if (line._move !== change) { line._move = change; line._set = change + line._base; line.setAttribute('transform', line._set); }
}
// Line 2: drawn here along the head's outline, under the eyes.
function drawGlint2(svg, t, light) {
  const head = svg.querySelector('#head');
  let g = svg.querySelector('g.site-glint2');
  if (!(t.glint2Opacity > 0) || !head) { g?.remove(); return; }
  if (!g || g.parentNode !== head.parentNode || g.dataset.v !== '2') {
    g?.remove();
    const defs = svg.querySelector('defs') || node('defs', {}, svg);
    for (const n of defs.querySelectorAll('[id^="site-glint2"]')) n.remove();
    node('linearGradient', { id: 'site-glint2-grad' }, defs);
    const blur = node('filter', { id: 'site-glint2-blur', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    node('feGaussianBlur', { stdDeviation: '0' }, blur);
    // Kept inside the head when it slides toward the light.
    const clip = node('clipPath', { id: 'site-glint2-clip' }, defs);
    node('use', { href: '#headShape', transform: head.getAttribute('transform') || '' }, clip);
    g = node('g', { class: 'site-glint2', 'pointer-events': 'none', 'clip-path': 'url(#site-glint2-clip)', 'data-v': '2' });
    g = node('g', { filter: 'url(#site-glint2-blur)' }, g);
    node('use', { href: '#headShape', fill: 'none', stroke: 'url(#site-glint2-grad)', 'stroke-linecap': 'round' }, g);
    const eye = svg.querySelector('#leftEye');
    let below = eye; while (below && below.parentNode !== head.parentNode) below = below.parentNode;
    const outer = g.parentNode;
    if (below) head.parentNode.insertBefore(outer, below); else head.parentNode.append(outer);
    g._key = '';
  } else g = g.firstChild;
  const f = t.glint2Follow, dx = light[0] * f, dy = light[1] * f;
  const key = Object.keys(GLINT_DEFAULTS).filter(k => k.startsWith('glint2')).map(k => t[k]).join() + dx.toFixed(2) + dy.toFixed(2);
  if (g._key === key) return;
  g._key = key;
  const grad = svg.querySelector('#site-glint2-grad');
  for (const [k, v] of Object.entries(axis(t.glint2Angle))) grad.setAttribute(k, String(v));
  grad.innerHTML = glintStops(t.glint2Color, t.glint2Fade, [[t.glint2UpperStart, t.glint2UpperEnd, t.glint2Upper], [t.glint2MiddleStart, t.glint2MiddleEnd, t.glint2Middle], [t.glint2LowerStart, t.glint2LowerEnd, t.glint2Lower]]);
  svg.querySelector('#site-glint2-blur feGaussianBlur').setAttribute('stdDeviation', String(t.glint2Blur));
  const line = g.firstChild, k = t.glint2Inset;
  const sx = k * t.glint2ScaleX, sy = k * t.glint2ScaleY;
  line.setAttribute('transform', `translate(${t.glint2OffsetX + dx} ${t.glint2OffsetY + dy}) translate(120 120) scale(${sx} ${sy}) translate(-120 -120) ${head.getAttribute('transform') || ''}`);
  // Width kept in face units under the stretch (the average of the two).
  line.setAttribute('stroke-width', String(t.glint2Width / ((sx + sy) / 2)));
  if (t.glint2Clip === false) g.parentNode.removeAttribute('clip-path'); else g.parentNode.setAttribute('clip-path', 'url(#site-glint2-clip)');
  if (t.glint2Dash > 0) line.setAttribute('stroke-dasharray', `${t.glint2Dash} ${t.glint2Gap}`); else line.removeAttribute('stroke-dasharray');
  g.parentNode.setAttribute('opacity', String(Math.min(1, t.glint2Opacity)));
}

// The ball's panel, drawn just after the ball in the same drawing. Like the
// face panels it is shown through copies: one plain, or three colour
// channels spread around the ball's centre for dispersion.
function drawBall(svg, t, light) {
  const dot = svg.querySelector('#antennaDot');
  let g = svg.querySelector('g.site-ball');
  if (!(t.ballReflOpacity > 0) || !dot) { g?.remove(); return; }
  if (!g || g.previousElementSibling !== dot || g.dataset.v !== '6') {
    g?.remove();
    const defs = svg.querySelector('defs') || node('defs', {}, svg);
    for (const n of defs.querySelectorAll('[id^="site-ball"]')) n.remove();
    const clip = node('clipPath', { id: 'site-ball-clip' }, defs);
    node('circle', {}, clip);
    const grad = node('linearGradient', { id: 'site-ball-grad', x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    node('stop', { offset: '0' }, grad); node('stop', { offset: '1' }, grad);
    const region = { filterUnits: 'userSpaceOnUse', x: '-100', y: '-100', width: '440', height: '440', 'color-interpolation-filters': 'sRGB' };
    const plainF = node('filter', { id: 'site-ball-f', ...region }, defs);
    node('feGaussianBlur', { stdDeviation: '0' }, plainF);
    [0, 1, 2].forEach(c => {
      const f = node('filter', { id: `site-ball-f${c}`, ...region }, defs);
      node('feGaussianBlur', { stdDeviation: '0', result: 'soft' }, f);
      node('feColorMatrix', { in: 'soft', type: 'matrix', values: [0, 1, 2].map(row => [0, 1, 2, 3, 4].map(col => (row === c && col === c ? 1 : 0)).join(' ')).join(' ') + ' 0 0 0 1 0' }, f);
    });
    g = node('g', { class: 'site-ball', 'pointer-events': 'none', 'clip-path': 'url(#site-ball-clip)', 'data-v': '6' });
    buildCopies(g, 'site-ball-f', 'url(#site-ball-grad)', defs);
    dot.after(g);
    g._key = '';
  }
  const cx = +dot.getAttribute('cx'), cy = +dot.getAttribute('cy'), r = +dot.getAttribute('r') || 1;
  const v = n => t['ballRefl' + n];
  const key = [cx, cy, r, ...Object.keys(BALL_DEFAULTS).map(k => t[k]), light[0].toFixed(3), light[1].toFixed(3)].join();
  if (g._key === key) return;
  g._key = key;
  const c = svg.querySelector('#site-ball-clip circle');
  c.setAttribute('cx', String(cx)); c.setAttribute('cy', String(cy)); c.setAttribute('r', String(r));
  const [top, bottom] = svg.querySelectorAll('#site-ball-grad stop');
  top.setAttribute('stop-color', v('Color')); top.setAttribute('stop-opacity', String(1 - Math.max(0, -v('Fade'))));
  bottom.setAttribute('stop-color', v('Color')); bottom.setAttribute('stop-opacity', String(1 - Math.max(0, v('Fade'))));
  for (const blur of svg.querySelectorAll('[id^="site-ball-f"] feGaussianBlur')) blur.setAttribute('stdDeviation', String(v('Blur') * r / 10));
  const w = v('Width') * r, h = v('Height') * r, rr = v('Round') * Math.min(w, h) / 2;
  const x = cx + (v('X') - light[0] * v('Follow')) * r, y = cy + (v('Y') - light[1] * v('Follow')) * r;
  for (const rect of [...g.querySelectorAll('rect'), svg.querySelector('#site-ball-fm rect.hole')]) {
    rect.setAttribute('x', String(-w / 2)); rect.setAttribute('y', String(-h / 2));
    rect.setAttribute('width', String(w)); rect.setAttribute('height', String(h));
    rect.setAttribute('rx', String(rr)); rect.setAttribute('ry', String(rr));
    rect.parentNode.setAttribute('transform', `translate(${x} ${y}) rotate(${v('Angle')})`);
  }
  disperse(g, 'site-ball-f', v('DispMode'), Math.max(0, v('Disp')) / 100, v('DispVertical'), cx, cy, r);
  g.setAttribute('opacity', String(Math.min(1, v('Opacity'))));
  const blend = v('Blend') && v('Blend') !== 'normal' ? v('Blend') : '';
  if (g.style.mixBlendMode !== blend) g.style.mixBlendMode = blend;
}

// Spectrum bands from the inside out: violet, blue, cyan, green, yellow, orange, red.
const SPECTRUM = [[.55, .25, 1], [.15, .4, 1], [0, .85, 1], [.25, 1, .35], [1, .9, .15], [1, .5, .1], [1, .12, .1]];
// A panel's copies (real elements, no <use>: a browser may keep showing a
// stale picture of a referenced shape after it changes): the coloured ones
// (red, green, blue) in their own group, then the plain panel on top. A mask
// with the panel's own shape cut out of it keeps the coloured copies of the
// spectrum mode outside the panel, however see-through the panel is.
function buildCopies(parent, id, fill, defs) {
  const mask = node('mask', { id: id + 'm', maskUnits: 'userSpaceOnUse', x: '-400', y: '-400', width: '1040', height: '1040' }, defs);
  node('rect', { x: '-400', y: '-400', width: '1040', height: '1040', fill: '#fff' }, mask);
  node('rect', { class: 'hole', fill: '#000' }, node('g', {}, node('g', { filter: `url(#${id})` }, mask)));
  // The rainbow for the spectrum mode: violet inside to red outside, the
  // largest drawn first so each smaller one sits on top of it.
  const rainbow = node('g', { class: 'rainbow', mask: `url(#${id}m)` }, parent);
  for (let j = SPECTRUM.length - 1; j >= 0; j--) {
    const filter = node('filter', { id: `${id}s${j}`, filterUnits: 'userSpaceOnUse', x: '-240', y: '-240', width: '720', height: '720', 'color-interpolation-filters': 'sRGB' }, defs);
    node('feGaussianBlur', { stdDeviation: '0', result: 'soft' }, filter);
    const [r, g, b] = SPECTRUM[j];
    node('feColorMatrix', { in: 'soft', type: 'matrix', values: `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0` }, filter);
    node('rect', { fill }, node('g', {}, node('g', { 'data-band': String(j), filter: `url(#${id}s${j})` }, rainbow)));
  }
  const colors = node('g', { class: 'colors' }, parent);
  [0, 1, 2].forEach(c => node('rect', { fill }, node('g', {}, node('g', { filter: `url(#${id}${c})`, style: c ? 'mix-blend-mode:screen' : '' }, colors))));
  node('rect', { fill }, node('g', {}, node('g', { class: 'plain', filter: `url(#${id})` }, parent)));
}
// The copies set up for one dispersion mode. 'spectrum': a red copy grown by
// 2 × spread and a blue one by 1 × spread, kept outside the panel by the
// mask, so every edge shows blue then red, widest at the sides. 'sides' /
// 'lens': the three are colour channels of the panel, screened together,
// shifted or grown apart (the plain panel is hidden).
function disperse(parent, id, mode, spread, vertical, cx, cy, reach) {
  const plain = parent.querySelector('.plain'), colors = parent.querySelector('.colors'), rainbow = parent.querySelector('.rainbow');
  const [red, green, blue] = colors.children;
  if (!(spread > 0)) { plain.style.display = ''; colors.style.display = rainbow.style.display = 'none'; return; }
  if (mode === 'spectrum') {
    // Each band a step wider than the one inside it; the outermost (red) at
    // twice the spread.
    plain.style.display = rainbow.style.display = ''; colors.style.display = 'none';
    for (const band of rainbow.children) {
      const j = +band.dataset.band;
      band.setAttribute('transform', split('lens', spread * 2 * (j + 1) / SPECTRUM.length, vertical, cx, cy, reach));
    }
    return;
  }
  rainbow.style.display = 'none'; colors.style.display = ''; plain.style.display = 'none';
  red.setAttribute('transform', split(mode, spread, vertical, cx, cy, reach));
  blue.setAttribute('transform', split(mode, -spread, vertical, cx, cy, reach));
}

// Where one colour copy goes for dispersion. spread is the share of 'reach'
// (100 face units, or the ball's radius); red gets +spread, blue -spread.
// 'sides': shifted sideways (and a little up/down), so red shows on the right
// edges and blue on the left ones, and level edges stay clean. 'lens': grown
// or shrunk around the centre, so red rings the outside.
function split(mode, spread, vertical, cx, cy, reach) {
  const sv = spread * Math.max(0, vertical);
  if (mode === 'lens') return `translate(${cx} ${cy}) scale(${1 + spread} ${1 + sv}) translate(${-cx} ${-cy})`;
  return `translate(${(spread * reach).toFixed(3)} ${(sv * reach).toFixed(3)})`;
}

// How far red moves (blue moves the other way), in face units: the set width
// along the set direction, widened as the head turns.
function dispersion(amount, angle, follow, yaw, pitch) {
  if (!(amount > 0)) return [0, 0];
  const a = angle * Math.PI / 180;
  const x = Math.cos(a) * amount + yaw * follow, y = Math.sin(a) * amount - pitch * follow;
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
}

// Eye fringes: a red and a cyan copy of each eye peeking out on either side.
function fringeEyes(face, layers, t, yaw, pitch) {
  let filter = '';
  const [x, y] = t.dispEyes > 0 ? dispersion(t.dispEyeWidth, t.dispAngle, t.dispFollow, yaw, pitch) : [0, 0];
  // No width, no fringe (a shadow right under the eye still tinted its edge).
  if (t.dispEyes > 0 && (x || y)) {
    const k = (face.getBoundingClientRect().width || 240) / 240, a = Math.min(1, t.dispEyes);
    const px = v => (v * k).toFixed(2) + 'px';
    filter = `drop-shadow(${px(x)} ${px(y)} 0 rgba(255,40,40,${a})) drop-shadow(${px(-x)} ${px(-y)} 0 rgba(40,160,255,${a}))`;
  }
  for (const el of layers) if (el.style.filter !== filter) el.style.filter = filter;
}

function frost(face, root, t) {
  let pane = root.querySelector('.site-glass');
  if (!(t.glassBlur > 0)) { pane?.remove(); return; }
  const scene = root.querySelector('.scene'), wall = root.querySelector('svg.wall path');
  if (!scene || !wall) return;
  if (!pane) {
    pane = document.createElement('div'); pane.className = 'site-glass';
    pane.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    scene.prepend(pane);
  }
  const k = (root.querySelector('.stage')?.offsetWidth || 240) / 240;
  const d = wall.getAttribute('d') || '';
  const key = d + '|' + k + '|' + t.glassBlur + t.glassSaturate + t.glassBright;
  if (pane._key === key) return;
  pane._key = key;
  const scaled = d.replace(/-?\d*\.?\d+/g, n => (Number(n) * k).toFixed(1));
  pane.style.clipPath = `path("${scaled}")`;
  pane.style.backdropFilter = pane.style.webkitBackdropFilter = `blur(${(t.glassBlur * k).toFixed(1)}px) saturate(${t.glassSaturate}) brightness(${t.glassBright})`;
}

// Keeps a reflector on one face. tune() returns the current settings (any
// object with the refl… keys; missing ones fall back to the defaults).
// Everything the layer adds, taken away (the face changed to another skin).
function clearLayer(face) {
  const main = face.shadowRoot?.querySelector('svg #head')?.ownerSVGElement;
  const root3 = face._view3dState?.host?.shadowRoot;
  for (const r of [main, root3]) for (const n of r?.querySelectorAll('g.site-refl, g.site-glint2, g.site-ball, [id^="site-"], .site-glass') || []) n.remove();
  for (const head of [main?.querySelector('#head'), root3?.querySelector('.layer.face svg #head')]) if (head) head.style.fillOpacity = '';
  const wall = root3?.querySelector('svg.wall path'); if (wall) wall.style.fillOpacity = '';
  face.style.mixBlendMode = '';
  for (const el of [...(root3?.querySelectorAll('.layer.eyes') || []), ...(main?.querySelectorAll('#leftEye, #rightEye') || [])]) el.style.filter = '';
}
export function attachReflection(face, tune) {
  let stopped = false, seen = false, cleared = true;
  const frame = () => {
    if (stopped) return;
    requestAnimationFrame(frame);
    // A face taken off the page for good ends its loop.
    if (!face.isConnected) { if (seen) stopped = true; return; }
    seen = true;
    const own = tune();
    if (!own) { if (!cleared) { clearLayer(face); cleared = true; } return; }
    cleared = false;
    const t = { ...REFLECTION_DEFAULTS, ...DISPERSION_DEFAULTS, ...BODY_DEFAULTS, ...GLINT_DEFAULTS, ...BALL_DEFAULTS, ...own };
    // Looks saved before the panels had their own dispersion used one setting.
    if (own.dispAmount > 0) for (const k of PANELS) if (own[k + 'Disp'] === undefined) Object.assign(t, { [k + 'Disp']: own.dispAmount, [k + 'DispFollow']: own.dispFollow ?? .08 });
    const main = face.shadowRoot?.querySelector('svg #head')?.ownerSVGElement;
    const v = face._view3dState;
    const wants3d = face.getAttribute('view') === '3d' || face.dataset.view === '3d';
    const solid = wants3d ? v?.host?.shadowRoot?.querySelector('.layer.face svg') : null;
    // While a 3D head is still being built, draw nothing: what is drawn into
    // the flat drawing now would be copied into every 3D plate, twice-named,
    // and the browser would then paint the stale copy.
    if (wants3d && !solid) { for (const n of main?.querySelectorAll('g.site-refl, g.site-glint2, g.site-ball, [id^="site-"]') || []) n.remove(); return; }
    // In 3D the flat drawing is copied to build the head: keep it clean.
    for (const svg of [main, solid]) if (svg && (svg !== (solid || main) || !on(t))) svg.querySelector('g.site-refl')?.remove();
    let yaw = 0, pitch = 0;
    if (solid) ({ yaw = 0, pitch = 0 } = v.lastPose || v.pose || {});
    else { const look = face._look || { x: 0, y: 0 }; yaw = look.x / 36 * 18; pitch = -look.y / 27 * 18 * .65; }
    // Body: the head's fill, and in 3D its side wall, let the background through.
    const body = String(Math.max(0, Math.min(1, t.bodyOpacity)));
    const head = (solid || main)?.querySelector('#head');
    if (head && head.style.fillOpacity !== (body === '1' ? '' : body)) head.style.fillOpacity = body === '1' ? '' : body;
    const wall = solid ? v.host.shadowRoot.querySelector('svg.wall path') : null;
    const wallBody = String(Math.max(0, Math.min(1, t.bodyOpacity * t.wallOpacity)));
    if (wall && wall.style.fillOpacity !== (wallBody === '1' ? '' : wallBody)) wall.style.fillOpacity = wallBody === '1' ? '' : wallBody;
    // Blend: the whole face mixes with the page (hard light: dark parts deepen
    // the page colour, light parts brighten it, white stays white).
    const mode = t.blendMode && t.blendMode !== 'normal' ? t.blendMode : '';
    if (face.style.mixBlendMode !== mode) face.style.mixBlendMode = mode;
    // Frosted glass (3D): a pane in the head's silhouette blurs the page behind.
    if (solid) frost(face, v.host.shadowRoot, t);
    // Eyes: the 3D eye plates, or the flat eyes.
    const eyes = solid ? [...v.host.shadowRoot.querySelectorAll('.layer.eyes')] : [...(main?.querySelectorAll('#leftEye, #rightEye') || [])];
    fringeEyes(face, eyes, t, yaw, pitch);
    const surface = solid || main;
    if (surface) { const light = lightOf(face); tuneGlint1(surface, t, light, !!solid); drawGlint2(surface, t, light); }
    if (main && solid) main.querySelector('g.site-glint2')?.remove();
    // The ball: its own plate in 3D, or the flat drawing.
    const ballSvg = solid ? v.host.shadowRoot.querySelector('.layer.antenna svg') : main;
    if (ballSvg) drawBall(ballSvg, t, lightOf(face));
    if (solid) {
      main?.querySelector('g.site-ball')?.remove();
      // Copies that rode into the other 3D plates when the head was built from
      // the flat drawing are taken out again.
      for (const n of v.host.shadowRoot.querySelectorAll('g.site-ball, g.site-refl, g.site-glint2, [id^="site-"]')) {
        const own = n.matches('g.site-ball, [id^="site-ball"]') ? ballSvg : solid;
        if (n.ownerSVGElement !== own) n.remove();
      }
      for (const n of main?.querySelectorAll('[id^="site-"]') || []) n.remove();
    }
    if (!on(t)) return;
    const svg = solid || main;
    if (!svg) return;
    const group = inject(svg);
    if (!group) return;
    paint(svg, group, t, yaw, pitch);
  };
  requestAnimationFrame(frame);
  return () => { stopped = true; };
}
