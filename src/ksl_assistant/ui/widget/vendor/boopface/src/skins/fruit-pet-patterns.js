// Patterns for the pet and fruit skins (series 21–24, Gemini batch 2026-12-08):
// fur, jelly pulp, fruit slices and whole fruit. They join the shared PATTERNS
// table; the native painter loads this file with the other skin code.
import { PATTERNS } from "../boopface-skin-patterns.js";

const rng = seed => {
  let state = (seed % 2147483647) || 1;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
};
const n = value => Number(value.toFixed(2));
const pick = (random, list) => list[Math.floor(random() * list.length) % list.length];

Object.assign(PATTERNS, {
  'nectar-pulp'({ seed = 1901, core = '#ff6b8b', mist = '#ffe4e6', specks = [], bubbles = 14, pulpRays = false } = {}) {
    const random = rng(seed);
    const dotP = (d, col, w, op) => d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>` : '';
    let deep = '', mid = '', rTrough = '', rGold = '', pRayD = '';
    if (pulpRays) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + .12;
        const trough = i % 2 === 0;
        const x2 = 120 + Math.cos(a) * 124, y2 = 120 + Math.sin(a) * 124;
        const seg = `M120 120L${n(x2)} ${n(y2)}`;
        if (trough) rTrough += seg; else rGold += seg;
        const r0 = 26 + (i % 3) * 4, x0 = 120 + Math.cos(a) * r0, y0 = 120 + Math.sin(a) * r0;
        const cx = 120 + Math.cos(a + .08) * 68, cy = 120 + Math.sin(a + .08) * 68;
        pRayD += `M${n(x0)} ${n(y0)}Q${n(cx)} ${n(cy)} ${n(x2)} ${n(y2)}`;
        const sa = a + .22, sr = 54 + (i % 3) * 18, sx = 120 + Math.cos(sa) * sr, sy = 120 + Math.sin(sa) * sr;
        mid += `<ellipse cx="${n(sx)}" cy="${n(sy)}" rx="8" ry="3.2" fill="#fde047" opacity=".34" transform="rotate(${n(sa * 180 / Math.PI)} ${n(sx)} ${n(sy)})"/>`;
      }
      deep += dotP(rTrough, '#c2410c', 16, '.3') + dotP(rGold, '#fde047', 13, '.28');
    }
    for (let i = 0; i < 16; i++) {
      const x = 22 + random() * 196, y = 22 + random() * 196, rx = 10 + random() * 20, ry = 5 + random() * 10;
      const shade = x + y > 250;
      deep += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${shade ? core : mist}" opacity="${shade ? '.26' : '.24'}" transform="rotate(${n(random() * 180)} ${n(x)} ${n(y)})"/>`;
    }
    for (let i = 0; i < specks.length; i++) {
      const [col, count] = specks[i];
      let sd = '';
      for (let j = 0; j < count; j++) {
        const x = 18 + random() * 204, y = 20 + random() * 200;
        random();
        sd += `M${n(x)} ${n(y)}h.01`;
      }
      mid += dotP(sd, col, '3.2', '.58');
    }
    for (let i = 0; i < bubbles; i++) {
      const x = 20 + random() * 200, y = 20 + random() * 200, r = 2.2 + (random() ** 2) * 5.8;
      mid += `<use href="#\${tex}-bb" transform="translate(${n(x)} ${n(y)}) scale(${n(r / 10)})"/>`;
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-deepblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>`
        + `<radialGradient id="${tex}-sub" cx=".42" cy=".36" r=".56"><stop offset="0" stop-color="${mist}" stop-opacity=".42"/><stop offset=".48" stop-color="${core}" stop-opacity=".48"/><stop offset="1" stop-color="${core}" stop-opacity="0"/></radialGradient>`
        + (pRayD ? `<path id="${tex}-pr" d="${pRayD}" fill="none" stroke-linecap="round"/>` : '')
        + (bubbles ? `<g id="${tex}-bb"><circle cx="1.8" cy="2.4" r="10" fill="${core}" opacity=".26"/><circle r="10" fill="${mist}" fill-opacity=".22" stroke="#ffffff" stroke-width=".9" stroke-opacity=".68"/><circle cx="-3.5" cy="-3.5" r="2.8" fill="#ffffff" opacity=".92"/></g>` : ''),
      body: tex => `<g filter="url(#${tex}-deepblur)"><ellipse cx="114" cy="128" rx="96" ry="88" fill="url(#${tex}-sub)"/>${deep}</g>`
        + (pRayD ? `<use href="#${tex}-pr" stroke="#c2410c" stroke-width="4" opacity=".28"/><use href="#${tex}-pr" stroke="${mist}" stroke-width="2" opacity=".52"/>` : '')
        + mid.replaceAll('${tex}', tex),
    };
  },

  'tiger-molasses'({ seed = 1906, ribbons = ['#b45309', '#5c2208'], baseStops = [['#fff8eb', .48], ['#f59e0b', .22], ['#451a03', .75]] } = {}) {
    const random = rng(seed);
    let stripes = '';
    for (let i = 0; i < 8; i++) {
      const x = 16 + i * 30 + (random() - .5) * 10;
      stripes += `<path d="M${n(x)} -10C${n(x + 24)} 54 ${n(x - 26)} 118 ${n(x + 18)} 180S${n(x - 16)} 230 ${n(x + 8)} 256" fill="none" stroke="${ribbons[i % ribbons.length]}" stroke-width="${n(10 + random() * 12)}" stroke-linecap="round" opacity="${n(.52 + random() * .32)}"/>`;
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-flow" x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".022 .035" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G"/></filter>`
        + `<linearGradient id="${tex}-base" x1="0" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="${baseStops[0][0]}" stop-opacity="${baseStops[0][1]}"/><stop offset=".45" stop-color="${baseStops[1][0]}" stop-opacity="${baseStops[1][1]}"/><stop offset="1" stop-color="${baseStops[2][0]}" stop-opacity="${baseStops[2][1]}"/></linearGradient>`,
      body: tex => `<g filter="url(#${tex}-flow)">${stripes}</g><rect width="240" height="240" fill="url(#${tex}-base)"/>`,
    };
  },

  'citrus-slice'({ seed = 1907, segments = 10, flesh = ['#ffedd5', '#f97316', '#c2410c'], deepCore = '#c2410c', pithTint = '#ffedd5', peel = ['#fb923c', '#9a3412'], rays = ['#fef08a', '#ea580c'], pithWidth = 25 } = {}) {
    const random = rng(seed);
    const span = (Math.PI * 2) / segments;
    let dCore = '', dRays = '', f0 = '', f1 = '', memD = '';
    for (let s = 0; s < segments; s++) {
      const a0 = s * span - Math.PI / 2;
      const aMid = a0 + span * .5;
      memD += `M${n(120 + Math.cos(a0) * 14)} ${n(120 + Math.sin(a0) * 14)}L${n(120 + Math.cos(a0) * 116)} ${n(120 + Math.sin(a0) * 116)}`;
      dCore += `M${n(120 + Math.cos(a0) * 36)} ${n(120 + Math.sin(a0) * 36)}L${n(120 + Math.cos(a0) * 108)} ${n(120 + Math.sin(a0) * 108)}`;
      dRays += `M${n(120 + Math.cos(aMid) * 30)} ${n(120 + Math.sin(aMid) * 30)}L${n(120 + Math.cos(aMid) * 102)} ${n(120 + Math.sin(aMid) * 102)}`;
      for (const [j, t] of [[0, .28], [1, .5], [2, .72]]) {
        const a = a0 + span * t + (random() - .5) * .012;
        const ra = 30 + (j % 2) * 12, rb = 86 + ((s + j) % 3) * 5;
        const seg = `M${n(120 + Math.cos(a) * ra)} ${n(120 + Math.sin(a) * ra)}L${n(120 + Math.cos(a) * rb)} ${n(120 + Math.sin(a) * rb)}`;
        if (j === 1) f0 += seg; else f1 += seg;
      }
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>`
        + `<filter id="${tex}-memhalo" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2"/></filter>`
        + `<filter id="${tex}-memcore" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".48"/></filter>`
        + `<radialGradient id="${tex}-flesh" cx=".34" cy=".22" r=".84"><stop offset="0" stop-color="${flesh[0]}" stop-opacity=".86"/><stop offset=".5" stop-color="${flesh[1]}" stop-opacity=".9"/><stop offset="1" stop-color="${flesh[2]}" stop-opacity=".95"/></radialGradient>`
        + `<radialGradient id="${tex}-center" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${deepCore}" stop-opacity=".38"/><stop offset=".65" stop-color="${deepCore}" stop-opacity=".14"/><stop offset="1" stop-color="${deepCore}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${tex}-memrad" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#282828"/><stop offset=".5" stop-color="#282828"/><stop offset="1" stop-color="#b2b2b2"/></radialGradient>`
        + `<mask id="${tex}-memmask" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240"><rect width="240" height="240" fill="#b2b2b2"/><circle cx="120" cy="120" r="66" fill="url(#${tex}-memrad)"/></mask>`
        + `<linearGradient id="${tex}-peelg" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="${peel[0]}"/><stop offset="1" stop-color="${peel[1]}"/></linearGradient>`
        + `<path id="${tex}-mem" d="${memD}" fill="none" stroke-linecap="round"/>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-flesh)"/>`
        + `<g filter="url(#${tex}-blur)"><path d="${dCore}" fill="none" stroke="${deepCore}" stroke-width="4.2" opacity=".11" stroke-linecap="round"/><path d="${dRays}" fill="none" stroke="${rays[0]}" stroke-width="8" opacity=".085" stroke-linecap="round"/></g>`
        + `<circle cx="120" cy="122" r="58" fill="url(#${tex}-center)"/>`
        + `<path d="${f0}" fill="none" stroke="${rays[0]}" stroke-width=".85" opacity=".075" stroke-linecap="round"/><path d="${f1}" fill="none" stroke="${rays[1]}" stroke-width=".85" opacity=".065" stroke-linecap="round"/>`
        + `<g mask="url(#${tex}-memmask)"><use href="#${tex}-mem" stroke="${pithTint}" stroke-width="4.8" opacity=".46" filter="url(#${tex}-memhalo)"/><use href="#${tex}-mem" stroke="${pithTint}" stroke-width="2.65" opacity=".82" filter="url(#${tex}-memcore)"/></g>`
        + `<use href="#headShape" fill="none" stroke="${pithTint}" stroke-width="${pithWidth}" opacity=".52" filter="url(#${tex}-memhalo)"/>`
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-peelg)" stroke-width="11"/>`,
    };
  },

  'kiwi-slice'({ seed = 1911, flesh = ['#d9f99d', '#65a30d', '#243b09'], deepCore = '#2f4d0e', skinRim = ['#a16207', '#451a03'], rays = ['#ecfccb', '#243b09'], seeds = '#141f0a' } = {}) {
    const random = rng(seed);
    let db0 = '', db1 = '', fg0 = '', fg1 = '', seedArt = '';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + .05;
      const seg = `M${n(120 + Math.cos(a) * 18)} ${n(120 + Math.sin(a) * 18)}L${n(120 + Math.cos(a) * 108)} ${n(120 + Math.sin(a) * 108)}`;
      if (i % 2) db1 += seg; else db0 += seg;
    }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 + (random() - .5) * .02;
      const r0 = 20 + (i % 3) * 4, r1 = 84 + (i % 4) * 5;
      const seg = `M${n(120 + Math.cos(a) * r0)} ${n(120 + Math.sin(a) * r0)}L${n(120 + Math.cos(a) * r1)} ${n(120 + Math.sin(a) * r1)}`;
      if (i % 2) fg1 += seg; else fg0 += seg;
    }
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + .06;
      const deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
      if (deg > 72 && deg < 108) continue;
      const r = 55 + (i % 3) * 3.5;
      seedArt += `<use href="#\${tex}-ks" transform="translate(${n(120 + Math.cos(a) * r)} ${n(120 + Math.sin(a) * (r * .95))}) rotate(${n(deg)})"/>`;
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>`
        + `<radialGradient id="${tex}-kiwi" cx=".34" cy=".22" r=".84"><stop offset="0" stop-color="${flesh[0]}"/><stop offset=".52" stop-color="${flesh[1]}"/><stop offset="1" stop-color="${flesh[2]}"/></radialGradient>`
        + `<radialGradient id="${tex}-center" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${deepCore}" stop-opacity=".44"/><stop offset=".65" stop-color="${deepCore}" stop-opacity=".16"/><stop offset="1" stop-color="${deepCore}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${tex}-halo" cx=".44" cy=".4" r=".48"><stop offset="0" stop-color="${rays[0]}" stop-opacity="0"/><stop offset=".58" stop-color="${rays[0]}" stop-opacity=".26"/><stop offset=".85" stop-color="${flesh[2]}" stop-opacity=".14"/><stop offset="1" stop-color="${flesh[2]}" stop-opacity="0"/></radialGradient>`
        + `<linearGradient id="${tex}-rimg" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="${skinRim[0]}"/><stop offset="1" stop-color="${skinRim[1]}"/></linearGradient>`
        + `<g id="${tex}-ks"><ellipse cx="1.2" cy="1.6" rx="4.8" ry="2.6" fill="${deepCore}" opacity=".48"/><ellipse rx="5.2" ry="3.1" fill="${rays[0]}" opacity=".34"/><ellipse rx="4.1" ry="2.1" fill="${seeds}"/><circle cx="-1.1" cy="0" r=".75" fill="#ffffff" opacity=".76"/></g>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-kiwi)"/>`
        + `<ellipse cx="120" cy="120" rx="88" ry="82" fill="url(#${tex}-halo)"/>`
        + `<g filter="url(#${tex}-blur)"><path d="${db0}" fill="none" stroke="${rays[0]}" stroke-width="5" opacity=".27" stroke-linecap="round"/><path d="${db1}" fill="none" stroke="${rays[1]}" stroke-width="7" opacity=".27" stroke-linecap="round"/><use href="#headShape" fill="none" stroke="${flesh[2]}" stroke-width="38" opacity=".62"/></g>`
        + `<circle cx="120" cy="120" r="56" fill="url(#${tex}-center)"/>`
        + `<path d="${fg0}" fill="none" stroke="${rays[0]}" stroke-width="1.35" opacity=".46" stroke-linecap="round"/><path d="${fg1}" fill="none" stroke="${rays[1]}" stroke-width="1.05" opacity=".34" stroke-linecap="round"/>`
        + seedArt.replaceAll('${tex}', tex)
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-rimg)" stroke-width="14"/>`,
    };
  },

  'seeded-melon'({ seed = 1913, mode = 'watermelon', flesh = ['#ff6b7a', '#f21d3c', '#bd0b26'], shadow = '#be123c', innerRind = ['#ffffff', '#dcfce7'], outerRind = ['#22c55e', '#16a34a'], rindWidths = [24, 12], seedColor = '#2b050a', haloColor = '#fb923c' } = {}) {
    const random = rng(seed);
    let clouds = '', c0 = '', c1 = '', deepSeeds = '', foreSeeds = '', v0 = '', v1 = '', crD = '', pitSd = '';
    if (mode === 'passionfruit') {
      for (let i = 0; i < 10; i++) {
        const x = 32 + random() * 176, y = 32 + random() * 176, rx = 18 + random() * 34, ry = 10 + random() * 20;
        clouds += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${i % 2 ? flesh[0] : shadow}" opacity="${i % 2 ? '.22' : '.18'}" transform="rotate(${n(random() * 180)} ${n(x)} ${n(y)})"/>`;
      }
    } else if (mode === 'watermelon') {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + (random() - .5) * .08;
        const seg = `M${n(120 + Math.cos(a) * 16)} ${n(120 + Math.sin(a) * 16)}L${n(120 + Math.cos(a) * 98)} ${n(120 + Math.sin(a) * 98)}`;
        if (i % 2 === 0) v0 += seg; else v1 += seg;
      }
      for (let i = 0; i < 36; i++) {
        const a = random() * Math.PI * 2, r = 26 + random() * 68;
        const x = 120 + Math.cos(a) * r, y = 120 + Math.sin(a) * r;
        if (Math.hypot(x - 84, y - 126) < 35 || Math.hypot(x - 156, y - 126) < 35) continue;
        const dx = Math.cos(a) * 1.6, dy = Math.sin(a) * 1.6;
        crD += `M${n(x - dx)} ${n(y - dy)}L${n(x + dx)} ${n(y + dy)}`;
        random();
      }
    } else {
      for (let i = 0; i < 90; i++) {
        const x = 32 + random() * 176, y = 32 + random() * 176;
        random();
        const dot = `M${n(x)} ${n(y)}h.01`;
        if (i % 2) c0 += dot; else c1 += dot;
      }
      clouds = `<path d="${c0}" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".16"/><path d="${c1}" fill="none" stroke="${flesh[2]}" stroke-width="1.4" stroke-linecap="round" opacity=".16"/>`;
    }
    const skip = (x, y) => mode === 'watermelon'
      ? Math.hypot(x - 84, y - 126) < 39 || Math.hypot(x - 156, y - 126) < 39 || (Math.abs(x - 120) < 12 && y > 145) || Math.abs((x - 120) / 84) ** 3.15 + Math.abs((y - 120) / 84) ** 3.15 > 1
      : (x > 52 && x < 188 && y > 92 && y < 158) || (x > 96 && x < 144 && y > 132);
    if (mode === 'passionfruit') {
      for (let i = 0; i < 64; i++) {
        const x = 40 + random() * 160, y = 40 + random() * 160;
        if (skip(x, y)) continue;
        deepSeeds += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="8" ry="6" fill="${haloColor}" opacity=".34" transform="rotate(${n(random() * 180)} ${n(x)} ${n(y)})"/>`;
        if (i > 22) break;
      }
    }
    const count = mode === 'pitaya' ? 56 : mode === 'passionfruit' ? 30 : 15;
    const placed = [];
    for (let i = 0; i < count * 8 && placed.length < count; i++) {
      let x, y;
      if (mode === 'watermelon') {
        const a = random() * Math.PI * 2, r = 48 + random() * 36;
        x = 120 + Math.cos(a) * r; y = 120 + Math.sin(a) * r;
      } else {
        x = 34 + random() * 172; y = 34 + random() * 172;
      }
      if (skip(x, y)) continue;
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < (mode === 'pitaya' ? 13 : mode === 'watermelon' ? 24 : 19))) continue;
      placed.push([x, y]);
      if (mode === 'watermelon') {
        const ang = Math.atan2(120 - y, 120 - x) * 180 / Math.PI;
        foreSeeds += `<use href="#\${tex}-ws" transform="translate(${n(x)} ${n(y)}) rotate(${n(ang)})"/>`;
      } else if (mode === 'passionfruit') {
        const rot = random() * 360;
        const r = 7.6 + random() * 3.4;
        foreSeeds += `<use href="#\${tex}-pf" transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(r / 10)})"/>`;
      } else {
        const rad = (random() * 360 + 90) * Math.PI / 180;
        const dx = Math.cos(rad) * 1.1, dy = Math.sin(rad) * 1.1;
        pitSd += `M${n(x - dx)} ${n(y - dy)}L${n(x + dx)} ${n(y + dy)}`;
      }
    }
    if (mode === 'pitaya') foreSeeds = `<path d="${pitSd}" fill="none" stroke="${seedColor}" stroke-width="2.1" stroke-linecap="round" opacity=".84"/>`;
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-depth" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter>`
        + `<filter id="${tex}-veinblur" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.2"/></filter>`
        + `<filter id="${tex}-rindsoft" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.1"/></filter>`
        + `<radialGradient id="${tex}-flesh" cx=".35" cy=".24" r=".84"><stop offset="0" stop-color="${flesh[0]}"/><stop offset=".54" stop-color="${flesh[1]}"/><stop offset="1" stop-color="${flesh[2]}"/></radialGradient>`
        + `<radialGradient id="${tex}-sac" cx=".34" cy=".3" r=".7"><stop offset="0" stop-color="#fef9c3"/><stop offset=".5" stop-color="${haloColor}"/><stop offset="1" stop-color="#9a3412"/></radialGradient>`
        + `<linearGradient id="${tex}-inrind" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="${innerRind[0]}"/><stop offset="1" stop-color="${innerRind[1]}"/></linearGradient>`
        + `<linearGradient id="${tex}-outrind" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="${outerRind[0]}"/><stop offset="1" stop-color="${outerRind[1]}"/></linearGradient>`
        + (mode === 'watermelon' ? `<path id="${tex}-ws" d="M5.6 0C3.2 -2.4 -.8 -3.9 -3.2 -3.7C-5.2 -3.5 -6.2 -1.9 -6.2 0C-6.2 1.9 -5.2 3.5 -3.2 3.7C-.8 3.9 3.2 2.4 5.6 0Z" fill="#1c090c" opacity=".92"/>` : '')
        + (mode === 'passionfruit' ? `<g id="${tex}-pf"><ellipse cx="1.4" cy="1.8" rx="10" ry="7.4" fill="${shadow}" opacity=".45"/><ellipse rx="10" ry="7.4" fill="url(#${tex}-sac)"/><ellipse rx="4.2" ry="2.8" fill="${seedColor}"/><circle cx="-3.2" cy="-2.6" r="1.5" fill="#ffffff" opacity=".82"/></g>` : ''),
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-flesh)"/>`
        + (mode === 'passionfruit'
          ? `<g filter="url(#${tex}-depth)">${clouds}${deepSeeds}<use href="#headShape" fill="none" stroke="${shadow}" stroke-width="${rindWidths[0] + 18}" opacity=".48"/></g>`
          : mode === 'watermelon'
            ? `<g filter="url(#${tex}-veinblur)"><path d="${v0}" fill="none" stroke="#a8081e" stroke-width="3.2" opacity=".18" stroke-linecap="round"/><path d="${v1}" fill="none" stroke="#ff8fa0" stroke-width="2.4" opacity=".22" stroke-linecap="round"/></g><path d="${crD}" fill="none" stroke="#ffdbe0" stroke-width="1.6" stroke-linecap="round" opacity=".40"/><use href="#headShape" fill="none" stroke="${shadow}" stroke-width="${rindWidths[0] + 10}" opacity=".22" filter="url(#${tex}-depth)"/>`
            : `${clouds}<use href="#headShape" fill="none" stroke="${shadow}" stroke-width="${rindWidths[0] + 10}" opacity=".22" filter="url(#${tex}-depth)"/>`)
        + `${foreSeeds.replaceAll('${tex}', tex)}`
        + (mode === 'watermelon'
          ? `<use href="#headShape" fill="none" stroke="#fffef5" stroke-width="28" opacity=".9" filter="url(#${tex}-rindsoft)"/><use href="#headShape" fill="none" stroke="#84cc16" stroke-width="17" opacity=".92"/><use href="#headShape" fill="none" stroke="url(#${tex}-outrind)" stroke-width="10.5"/>`
          : `<use href="#headShape" fill="none" stroke="url(#${tex}-inrind)" stroke-width="${rindWidths[0]}" opacity="${mode === 'passionfruit' ? '1' : '.8'}"/><use href="#headShape" fill="none" stroke="url(#${tex}-outrind)" stroke-width="${rindWidths[1]}"/>`),
    };
  },

  'mangosteen-slice'() {
    let cloves = '', rims = '';
    const nCloves = 7;
    const span = (Math.PI * 2) / nCloves;
    for (let i = 0; i < nCloves; i++) {
      const a0 = i * span - Math.PI / 2 + .075;
      const a1 = (i + 1) * span - Math.PI / 2 - .075;
      const mid = (a0 + a1) / 2;
      const pt = (r, a) => `${n(120 + Math.cos(a) * r)} ${n(120 + Math.sin(a) * r)}`;
      const d = `M${pt(22, a0)}L${pt(76, a0)}Q${pt(102, a0)} ${pt(102, a0 + .16)}A102 102 0 0 1 ${pt(102, a1 - .16)}Q${pt(102, a1)} ${pt(76, a1)}L${pt(22, a1)}Q${pt(10, mid)} ${pt(22, a0)}Z`;
      cloves += `<path d="${d}"/>`;
      rims += `<path d="${d}" fill="none" stroke="#f4acb7" stroke-width="2.4" opacity=".68"/>`;
    }
    return {
      size: [240, 240],
      defs: tex => `<clipPath id="${tex}-cloveclip">${cloves}</clipPath>`
        + `<linearGradient id="${tex}-bed" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="#fce7f3"/><stop offset="1" stop-color="#f4acb7"/></linearGradient>`
        + `<radialGradient id="${tex}-cloveg" cx=".36" cy=".26" r=".82"><stop offset="0" stop-color="#ffffff"/><stop offset=".58" stop-color="#f8fafc"/><stop offset="1" stop-color="#f3e8ff"/></radialGradient>`
        + `<linearGradient id="${tex}-cortex" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="#be185d"/><stop offset="1" stop-color="#6b0f3b"/></linearGradient>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-bed)"/>`
        + `<g clip-path="url(#${tex}-cloveclip)"><rect width="240" height="240" fill="url(#${tex}-cloveg)"/></g>${rims}`
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-cortex)" stroke-width="26"/>`
        + `<use href="#headShape" fill="none" stroke="#4a0926" stroke-width="12"/>`,
    };
  },

  'fig-slice'({ seed = 1919 } = {}) {
    const random = rng(seed);
    let d0 = '', d1 = '', sD = '';
    const fArr = ['', '', '', ''];
    const tones = ['#fff1f2', '#fda4af', '#e11d48', '#fde047'];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + .06;
      const cx = 120 + Math.cos(a + .14) * 56, cy = 120 + Math.sin(a + .14) * 56;
      const seg = `M120 120Q${n(cx)} ${n(cy)} ${n(120 + Math.cos(a) * 106)} ${n(120 + Math.sin(a) * 106)}`;
      if (i % 2) d0 += seg; else d1 += seg;
    }
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * Math.PI * 2 + (random() - .5) * .02;
      const r0 = 14 + (i % 3) * 4, r1 = 88 + (i % 4) * 5;
      const x0 = 120 + Math.cos(a) * r0, y0 = 120 + Math.sin(a) * r0;
      const cx = 120 + Math.cos(a + (i % 2 ? .06 : -.06)) * 52, cy = 120 + Math.sin(a + (i % 2 ? .06 : -.06)) * 52;
      const x1 = 120 + Math.cos(a) * r1, y1 = 120 + Math.sin(a) * r1;
      fArr[i % tones.length] += `M${n(x0)} ${n(y0)}Q${n(cx)} ${n(cy)} ${n(x1)} ${n(y1)}`;
    }
    for (let i = 0; i < 65; i++) {
      const a = random() * Math.PI * 2, r = 24 + random() * 68;
      const sx = 120 + Math.cos(a) * r, sy = 120 + Math.sin(a) * r;
      random();
      if (sx > 95 && sx < 145 && sy > 132) continue;
      if (Math.hypot(sx - 86, sy - 126) < 26 || Math.hypot(sx - 154, sy - 126) < 26) continue;
      sD += `M${n(sx)} ${n(sy)}h.01`;
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>`
        + `<radialGradient id="${tex}-jam" cx=".38" cy=".32" r=".76"><stop offset="0" stop-color="#fb7185"/><stop offset=".48" stop-color="#e11d48"/><stop offset="1" stop-color="#881337"/></radialGradient>`
        + `<radialGradient id="${tex}-pool" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#881337" stop-opacity=".36"/><stop offset="1" stop-color="#881337" stop-opacity="0"/></radialGradient>`
        + `<linearGradient id="${tex}-pith" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="#fefce8"/><stop offset="1" stop-color="#fde68a"/></linearGradient>`
        + `<linearGradient id="${tex}-skin" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="#6d28d9"/><stop offset="1" stop-color="#4c1d95"/></linearGradient>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-jam)"/><circle cx="120" cy="122" r="56" fill="url(#${tex}-pool)"/>`
        + `<g filter="url(#${tex}-soft)"><path d="${d0}" fill="none" stroke="#e11d48" stroke-width="5.5" opacity=".32" stroke-linecap="round"/><path d="${d1}" fill="none" stroke="#fda4af" stroke-width="5.5" opacity=".32" stroke-linecap="round"/></g>`
        + tones.map((c, t) => `<path d="${fArr[t]}" fill="none" stroke="${c}" stroke-width="${t % 2 ? '.95' : '1.3'}" opacity=".60" stroke-linecap="round"/>`).join('')
        + (sD ? `<path d="${sD}" fill="none" stroke="#fde047" stroke-width="2.3" stroke-linecap="round" opacity=".88"/>` : '')
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-pith)" stroke-width="24"/>`
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-skin)" stroke-width="12"/>`,
    };
  },

  'muscat-slice'({ seed = 1920 } = {}) {
    const random = rng(seed);
    let v0 = '', v1 = '', glD = '';
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (random() - .5) * .08;
      const r1 = 84 + random() * 20;
      const cx = 120 + Math.cos(a + .14) * 48, cy = 120 + Math.sin(a + .14) * 48;
      const x1 = 120 + Math.cos(a) * r1, y1 = 120 + Math.sin(a) * r1;
      v0 += `M120 120Q${n(cx)} ${n(cy)} ${n(x1)} ${n(y1)}`;
      const bx = 120 + Math.cos(a + .08) * (r1 * .62), by = 120 + Math.sin(a + .08) * (r1 * .62);
      v1 += `M${n(cx)} ${n(cy)}Q${n(bx)} ${n(by)} ${n(120 + Math.cos(a + .22) * r1)} ${n(120 + Math.sin(a + .22) * r1)}`;
    }
    for (let i = 0; i < 16; i++) {
      const gx = 46 + random() * 148, gy = 40 + random() * 140;
      random();
      if (gx > 95 && gx < 145 && gy > 132) continue;
      glD += `M${n(gx)} ${n(gy)}h.01`;
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>`
        + `<radialGradient id="${tex}-jade" cx=".36" cy=".28" r=".76"><stop offset="0" stop-color="#f7fee7"/><stop offset=".48" stop-color="#bef264"/><stop offset="1" stop-color="#65a30d"/></radialGradient>`
        + `<linearGradient id="${tex}-skin" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="#84cc16"/><stop offset="1" stop-color="#4d7c0f"/></linearGradient>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-jade)"/>`
        + `<ellipse cx="116" cy="116" rx="54" ry="48" fill="#f7fee7" opacity=".28" filter="url(#${tex}-glow)"/>`
        + `<path d="${v0}" fill="none" stroke="#f7fee7" stroke-width="1.4" opacity=".58" stroke-linecap="round"/><path d="${v1}" fill="none" stroke="#ecfccb" stroke-width=".9" opacity=".46" stroke-linecap="round"/>`
        + (glD ? `<path d="${glD}" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".82"/>` : '')
        + `<use href="#headShape" fill="none" stroke="#f7fee7" stroke-width="20"/>`
        + `<use href="#headShape" fill="none" stroke="url(#${tex}-skin)" stroke-width="12"/>`,
    };
  },

  'berry-achenes'({
    seed = 1922,
    flesh = ['#ff3846', '#e00b22', '#a30315', '#4d010a'],
    pitTop = '#4a0006',
    pitBot = '#c81424',
    pitOp = 1,
    lipColor = '#ff9aa6',
    lipOp = .62,
    achene = ['#fffef2', '#ffd22b', '#b85c00'],
    glossOuter = '#ff9fb0',
    glossInner = '#fff5f7',
    seedScale = .95,
    pitScale = 1.18,
    pitDepth = 100,
    glossShape = 50,
    glossRadius = 44,
    dualLight = false,
    compact = true,
  } = {}) {
    const random = rng(seed);
    const ps = Math.max(.7, Math.min(1.8, pitScale));
    const ss = Math.max(.5, Math.min(1.6, seedScale)) / ps;
    const pd = Math.max(.15, Math.min(1.6, pitDepth / 100));
    const gs = Math.max(0, Math.min(100, glossShape)) / 100;
    const gr = Math.max(20, Math.min(60, glossRadius)) / 100;
    const bFreq = n(.048 - gs * .030), bk2 = n(.76 + gs * .36), bInt = n(-2.45 + gs * .65);
    const lk = dualLight ? 'key' : '1';
    const rOut = n(dualLight ? gr : gr * 1.09), rIn = n(dualLight ? gr * .72 : gr * .77);
    const pitDark = pd > 1 ? `<path d="M0 -7.2C4.0 -5.6 4.9 -.2 4.1 4.0C3.3 6.8 1.6 7.6 0 7.6C-1.6 7.6 -3.3 6.8 -4.1 4.0C-4.9 -.2 -4.0 -5.6 0 -7.2Z" fill="${pitTop}" opacity="${n(Math.min(.7, (pd - 1) * 1.1))}"/>` : '';
    const acheneInner = lipOpScale => `<path d="M0 -7.2C4.0 -5.6 4.9 -.2 4.1 4.0C3.3 6.8 1.6 7.6 0 7.6C-1.6 7.6 -3.3 6.8 -4.1 4.0C-4.9 -.2 -4.0 -5.6 0 -7.2Z" fill="url(#\${tex}-pitg)" opacity="${n(Math.min(1, pitOp * pd))}"/>`
      + pitDark
      + `<path d="M-3.7 2.2C-4.5 -1.8 -2.9 -5.9 0 -7.0C1.6 -6.3 2.8 -4.9 3.2 -3.1C1.9 -4.7 -.2 -5.2 -1.8 -3.7C-3.2 -2.2 -3.6 .3 -3.7 2.2Z" fill="${pitTop}" opacity="${n(Math.min(1, .78 * pd))}"/>`
      + `<path d="M-2.2 6.4C.3 8.1 3.6 7.0 4.8 3.4C5.4 1.5 5.3 -1.0 4.4 -2.6C5.0 -.5 4.7 2.3 3.4 4.4C2.1 6.4 -.2 7.2 -2.2 6.4Z" fill="${lipColor}" opacity="${n(Math.min(1, lipOp * 1.15 * lipOpScale))}"/>`
      + `<ellipse cx=".3" cy="1.4" rx="2.7" ry="4.1" fill="${pitTop}" opacity="${n(Math.min(1, .62 * pd))}"/>`
      + `<g transform="translate(0 .4) scale(${n(ss)})">`
      + `<path d="M0 -4.8C2.8 -3.1 3.0 1.6 1.9 4.1C1.0 5.2 -1.0 5.2 -1.9 4.1C-3.0 1.6 -2.8 -3.1 0 -4.8Z" fill="url(#\${tex}-achg)"/>`
      + `<ellipse cx="-.7" cy="-1.5" rx=".75" ry="1.3" fill="#ffffff" opacity=".92" transform="rotate(-18 -.7 -1.5)"/>`
      + `</g>`;
    let achenes = '', pitHolesOuter = '', pitHolesInner = '', pitPath = '';
    for (let r = -3; r <= 3; r++) {
      const lat = r * .34;
      const y0 = 120 + Math.sin(lat) * 96;
      const sy = Math.max(.72, Math.cos(lat * .8));
      for (let c = -4; c <= 4; c++) {
        const col = c + (Math.abs(r) % 2 ? .5 : 0);
        const lon = col * .36;
        if (Math.abs(lon) > 1.28) continue;
        const x = 120 + Math.sin(lon) * Math.cos(lat * .45) * 97 + (random() - .5) * 2.2;
        const py = y0 - (1 - Math.cos(lon)) * 8 * Math.sign(r || 0) + (random() - .5) * 2.2;
        const sx = Math.max(.52, Math.cos(lon));
        if (Math.abs((x - 120) / 94) ** 3.2 + Math.abs((py - 120) / 94) ** 3.2 > 1) continue;
        if (Math.hypot(x - 84, py - 126) < 33 || Math.hypot(x - 156, py - 126) < 33) continue;
        const sc = .90 + (random() - .5) * .06;
        const ang = -lon * lat * 24 + (random() - .5) * 3;
        const trA = `translate(${n(x)} ${n(py)}) rotate(${n(ang)}) scale(${n(sx * sc * ps)} ${n(sy * sc * ps)})`;
        if (compact) {
          const rx = 6.0 * sx * sc * ps, ry = 7.9 * sy * sc * ps;
          pitPath += `M${n(x - rx)} ${n(py)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0`;
          achenes += `<use href="#\${tex}-ac" transform="${trA}"/>`;
        } else {
          const tr = `rotate(${n(ang)} ${n(x)} ${n(py)})`;
          pitHolesOuter += `<ellipse cx="${n(x)}" cy="${n(py)}" rx="${n(6.8 * sx * sc * ps)}" ry="${n(8.8 * sy * sc * ps)}" fill="#000" transform="${tr}"/>`;
          pitHolesInner += `<ellipse cx="${n(x)}" cy="${n(py)}" rx="${n(5.2 * sx * sc * ps)}" ry="${n(7.0 * sy * sc * ps)}" fill="#000" transform="${tr}"/>`;
          achenes += `<g transform="${trA}">${acheneInner(x > 170 ? .5 : 1)}</g>`;
        }
      }
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-pitblur" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.5"/></filter>`
        + `<filter id="${tex}-berryspec" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${bFreq}" numOctaves="2" seed="${seed + 11}" result="n"/><feComposite in="SourceGraphic" in2="n" operator="arithmetic" k1="0" k2="${bk2}" k3=".40" k4="-.46" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="7.5" intercept="${bInt}"/></feComponentTransfer><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`
        + `<radialGradient id="${tex}-berry" cx=".38" cy=".24" r=".86"><stop offset="0" stop-color="${flesh[0]}"/><stop offset=".34" stop-color="${flesh[1]}"/><stop offset=".72" stop-color="${flesh[2]}"/><stop offset="1" stop-color="${flesh[3]}"/></radialGradient>`
        + `<linearGradient id="${tex}-pitg" x1=".15" y1=".1" x2=".88" y2=".92"><stop offset="0" stop-color="${pitTop}"/><stop offset="1" stop-color="${pitBot}"/></linearGradient>`
        + `<radialGradient id="${tex}-achg" cx=".34" cy=".28" r=".76"><stop offset="0" stop-color="${achene[0]}"/><stop offset=".48" stop-color="${achene[1]}"/><stop offset="1" stop-color="${achene[2]}"/></radialGradient>`
        + `<radialGradient id="${tex}-gout" data-peel-light="${lk}" data-cx="${dualLight ? '.38' : '.34'}" data-cy="${dualLight ? '.245' : '.30'}" cx="${dualLight ? '.38' : '.34'}" cy="${dualLight ? '.245' : '.30'}" r="${rOut}"><stop offset="0" stop-color="${glossOuter}" stop-opacity=".96"/><stop offset=".55" stop-color="${glossOuter}" stop-opacity=".78"/><stop offset=".85" stop-color="${glossOuter}" stop-opacity=".28"/><stop offset="1" stop-color="${glossOuter}" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${tex}-gin" data-peel-light="${lk}" data-cx="${dualLight ? '.36' : '.30'}" data-cy="${dualLight ? '.23' : '.26'}" cx="${dualLight ? '.36' : '.30'}" cy="${dualLight ? '.23' : '.26'}" r="${rIn}"><stop offset="0" stop-color="${glossInner}" stop-opacity="1"/><stop offset=".52" stop-color="${glossInner}" stop-opacity=".86"/><stop offset=".82" stop-color="${glossInner}" stop-opacity=".24"/><stop offset="1" stop-color="${glossInner}" stop-opacity="0"/></radialGradient>`
        + (dualLight ? `<radialGradient id="${tex}-gbounce" data-peel-light="bounce" data-cx=".65" data-cy=".75" cx=".65" cy=".75" r="${n(gr * .78)}"><stop offset="0" stop-color="${glossOuter}" stop-opacity=".92"/><stop offset=".48" stop-color="${glossOuter}" stop-opacity=".72"/><stop offset=".82" stop-color="${glossOuter}" stop-opacity=".22"/><stop offset="1" stop-color="${glossOuter}" stop-opacity="0"/></radialGradient>` : '')
        + (compact
          ? `<g id="${tex}-ac">${acheneInner(1).replaceAll('${tex}', tex)}</g><mask id="${tex}-pitm" maskUnits="userSpaceOnUse" x="-16" y="-16" width="272" height="272"><rect x="-16" y="-16" width="272" height="272" fill="#fff"/><path d="${pitPath}" fill="#000" filter="url(#${tex}-pitblur)"/></mask>`
          : `<mask id="${tex}-pitm-out" maskUnits="userSpaceOnUse" x="-16" y="-16" width="272" height="272"><rect x="-16" y="-16" width="272" height="272" fill="#fff"/><g filter="url(#${tex}-pitblur)">${pitHolesOuter}</g></mask><mask id="${tex}-pitm-in" maskUnits="userSpaceOnUse" x="-16" y="-16" width="272" height="272"><rect x="-16" y="-16" width="272" height="272" fill="#fff"/><g filter="url(#${tex}-pitblur)">${pitHolesInner}</g></mask>`),
      body: tex => `<g data-parallax="-4.5"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-berry)"/>`
        + (dualLight ? `<g mask="url(#${tex}-${compact ? 'pitm' : 'pitm-out'})" opacity=".46"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-gbounce)" filter="url(#${tex}-berryspec)"/></g>` : '')
        + `<g mask="url(#${tex}-${compact ? 'pitm' : 'pitm-out'})" opacity=".62"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-gout)" filter="url(#${tex}-berryspec)"/></g>`
        + `<g mask="url(#${tex}-${compact ? 'pitm' : 'pitm-in'})" opacity=".86"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-gin)" filter="url(#${tex}-berryspec)"/></g>`
        + `${achenes.replaceAll('${tex}', tex)}</g>`,
    };
  },

  'honey-peach'() {
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-fuzz" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter>`
        + `<linearGradient id="${tex}-base" x1=".2" y1="0" x2=".65" y2="1"><stop offset="0" stop-color="#fb7185"/><stop offset=".26" stop-color="#fecdd3"/><stop offset=".55" stop-color="#fff3e6"/><stop offset="1" stop-color="#fffdf7"/></linearGradient>`
        + `<radialGradient id="${tex}-blush" cx=".52" cy=".16" r=".54"><stop offset="0" stop-color="#fb7185" stop-opacity=".55"/><stop offset=".55" stop-color="#fecdd3" stop-opacity=".28"/><stop offset="1" stop-color="#fffdf7" stop-opacity="0"/></radialGradient>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-base)"/><rect width="240" height="240" fill="url(#${tex}-blush)"/>`
        + `<path d="M120 18Q114 32 106 38" fill="none" stroke="#f43f5e" stroke-width="3.2" opacity=".32" stroke-linecap="round" filter="url(#${tex}-fuzz)"/>`
        + `<use href="#headShape" fill="none" stroke="#ffffff" stroke-width="16" opacity=".48" filter="url(#${tex}-fuzz)"/>`,
    };
  },

  'fuji-apple'({ seed = 1926, variant = 'fuji' } = {}) {
    const random = rng(seed);
    const isGreen = variant === 'green';
    let dotD = '', speckD = '', streaks = '';
    for (let i = 0; i < 32; i++) {
      const x = 22 + random() * 196, y = 24 + random() * 192;
      random(); random();
      if (Math.hypot(x - 84, y - 126) < 34 || Math.hypot(x - 156, y - 126) < 34) continue;
      dotD += `M${n(x)} ${n(y)}h.01`;
    }
    for (let i = 0; i < 54; i++) {
      const x = 20 + random() * 200, y = 22 + random() * 196;
      random(); random();
      if (Math.hypot(x - 84, y - 126) < 34 || Math.hypot(x - 156, y - 126) < 34) continue;
      speckD += `M${n(x)} ${n(y)}h.01`;
    }
    if (!isGreen) {
      for (const [sx, sy, rx, ry, rot] of [
        [48, 66, 5.2, 42, 8], [64, 58, 4.4, 38, 4], [80, 52, 4.2, 34, 2],
        [162, 54, 4.4, 36, -3], [178, 62, 5.0, 42, -6], [194, 72, 4.6, 38, -10],
      ]) {
        streaks += `<ellipse cx="${sx}" cy="${sy}" rx="${rx}" ry="${ry}" fill="#fde047" transform="rotate(${rot} ${sx} ${sy})"/>`;
      }
    }
    const noiseFilter = (id, freq, oct, slope, intercept, sd) =>
      `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" seed="${sd}" result="n"/><feComponentTransfer in="n" result="a"><feFuncA type="linear" slope="${slope}" intercept="${intercept}"/></feComponentTransfer><feComposite in="SourceGraphic" in2="a" operator="in"/></filter>`;
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-hblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".85"/></filter>`
        + `<filter id="${tex}-crownblur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>`
        + `<path id="${tex}-ad" d="${dotD}" fill="none" stroke-linecap="round"/>`
        + (isGreen
          ? noiseFilter(`${tex}-greentex`, '.044 .011', 3, 2, '-.35', seed)
            + `<radialGradient id="${tex}-gbody" cx=".34" cy=".2" r=".88"><stop offset="0" stop-color="#e4ff85"/><stop offset=".34" stop-color="#7ee016"/><stop offset=".72" stop-color="#3c8004"/><stop offset="1" stop-color="#132e02"/></radialGradient>`
            + `<radialGradient id="${tex}-gshoulder" cx=".3" cy=".22" r=".42"><stop offset="0" stop-color="#ecfccb" stop-opacity=".38"/><stop offset="1" stop-color="#7ee016" stop-opacity="0"/></radialGradient>`
          : noiseFilter(`${tex}-fujitex`, '.042 .009', 3, 2.4, '-.28', seed)
            + noiseFilter(`${tex}-fine`, '.082 .018', 2, 1.7, '-.5', seed + 7)
            + `<filter id="${tex}-cheekblur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>`
            + `<filter id="${tex}-streakblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4.5"/></filter>`
            + `<radialGradient id="${tex}-ground" cx=".72" cy=".2" r=".88"><stop offset="0" stop-color="#fef08a"/><stop offset=".26" stop-color="#fbbf24"/><stop offset=".56" stop-color="#f97316"/><stop offset="1" stop-color="#b91c1c"/></radialGradient>`
            + `<radialGradient id="${tex}-crimson" cx=".36" cy=".32" r=".84"><stop offset="0" stop-color="#ff2a3c"/><stop offset=".5" stop-color="#cf0a20"/><stop offset="1" stop-color="#4d020b"/></radialGradient>`),
      body: tex => `<g data-parallax="-4.5">`
        + (isGreen
          ? `<rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-gbody)"/><rect x="-16" y="-16" width="272" height="272" fill="#a3e635" opacity=".36" filter="url(#${tex}-greentex)"/><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-gshoulder)"/>`
          : `<rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-ground)"/><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-crimson)" filter="url(#${tex}-fujitex)"/><rect x="-16" y="-16" width="272" height="272" fill="#990b1d" opacity=".3" filter="url(#${tex}-fine)"/><ellipse cx="118" cy="136" rx="94" ry="68" fill="#d91429" opacity=".38" filter="url(#${tex}-cheekblur)"/><g filter="url(#${tex}-streakblur)" opacity=".34">${streaks}</g>`)
        + `<ellipse cx="120" cy="30" rx="34" ry="16" fill="${isGreen ? '#1a4503' : '#7a4a0a'}" opacity="${isGreen ? '.38' : '.34'}" filter="url(#${tex}-crownblur)"/>`
        + `<use href="#${tex}-ad" stroke="${isGreen ? '#ecfccb' : '#fef3c7'}" stroke-width="7.2" opacity=".30" filter="url(#${tex}-hblur)"/><use href="#${tex}-ad" stroke="${isGreen ? '#f7fee7' : '#fffbeb'}" stroke-width="3.2" opacity=".78"/>`
        + (speckD ? `<path d="${speckD}" fill="none" stroke="${isGreen ? '#f7fee7' : '#fef9c3'}" stroke-width="2.1" stroke-linecap="round" opacity=".64"/>` : '')
        + `</g>`,
    };
  },

  'orange-peel'({ seed = 1942, merge = 52, size = 50, radius = 32, bMerge = 52, bOpacity = 58, bRadius = 30, compact = true } = {}) {
    const random = rng(seed);
    const clampR = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v)));
    const m = clampR(merge, 0, 100) / 100;
    const sz = clampR(size, 0, 100) / 100;
    const bm = clampR(bMerge, 0, 100) / 100;
    const k2 = n(0.42 + m * 0.50);
    const intercept = n(-3.35 + m * 0.80);
    const freq = n(0.180 - sz * 0.105);
    const r = n(clampR(radius, 18, 48) / 100);
    const bk2 = n(0.42 + bm * 0.50);
    const bIntercept = n(-3.35 + bm * 0.80);
    const br = n(clampR(bRadius, 18, 48) / 100);
    const bOp = n(clampR(bOpacity, 0, 100) / 100);
    let pores = '', poreD = '';
    const step = 10.5;
    for (let gy = 16; gy <= 224; gy += step) {
      for (let gx = 16; gx <= 224; gx += step) {
        const x = gx + (random() - .5) * 6.5;
        const y = gy + (random() - .5) * 6.5;
        if (Math.hypot(x - 84, y - 126) < 31 || Math.hypot(x - 156, y - 126) < 31) continue;
        const pr = 1.15 + random() * .7;
        if (compact) poreD += `M${n(x)} ${n(y)}h.01`;
        else {
          pores += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(pr)}" fill="#b83200" opacity=".50"/>`
            + `<circle cx="${n(x + .55)}" cy="${n(y + .55)}" r="${n(pr * .72)}" fill="#ffca66" opacity=".34"/>`;
        }
      }
    }
    return {
      size: [240, 240],
      defs: tex => `<filter id="${tex}-relief" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".062" numOctaves="2" seed="${seed}" result="n"/><feComponentTransfer in="n" result="a"><feFuncA type="linear" slope="1.75" intercept="-.35"/></feComponentTransfer><feComposite in="SourceGraphic" in2="a" operator="in"/></filter>`
        + `<filter id="${tex}-crownblur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6.5"/></filter>`
        + `<radialGradient id="${tex}-peel" cx=".34" cy=".22" r=".86"><stop offset="0" stop-color="#ffa20a"/><stop offset=".42" stop-color="#ff6f00"/><stop offset=".78" stop-color="#e04800"/><stop offset="1" stop-color="#992600"/></radialGradient>`
        + `<radialGradient id="${tex}-peel-light" data-peel-light="key" cx=".38" cy=".245" r="${r}"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset=".48" stop-color="#ffffff" stop-opacity=".84"/><stop offset=".80" stop-color="#ffffff" stop-opacity=".30"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`
        + `<radialGradient id="${tex}-bounce-light" data-peel-light="bounce" cx=".65" cy=".75" r="${br}"><stop offset="0" stop-color="#ffd08a" stop-opacity="1"/><stop offset=".48" stop-color="#ffd08a" stop-opacity=".82"/><stop offset=".80" stop-color="#ffd08a" stop-opacity=".30"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>`
        + (compact ? `<path id="${tex}-pd" d="${poreD}"/>` : '')
        + `<filter id="${tex}-peelspec" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed + 19}" result="n"/><feComposite in="SourceGraphic" in2="n" operator="arithmetic" k1="0" k2="${k2}" k3=".95" k4="-.68" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="9" intercept="${intercept}"/></feComponentTransfer><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`
        + `<filter id="${tex}-bouncespec" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed + 19}" result="n"/><feComposite in="SourceGraphic" in2="n" operator="arithmetic" k1="0" k2="${bk2}" k3=".95" k4="-.68" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="9" intercept="${bIntercept}"/></feComponentTransfer><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`,
      body: tex => `<g data-parallax="-4.5"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-peel)"/><rect x="-16" y="-16" width="272" height="272" fill="#c23b00" opacity=".28" filter="url(#${tex}-relief)"/><ellipse cx="120" cy="28" rx="30" ry="13" fill="#9a2c00" opacity=".30" filter="url(#${tex}-crownblur)"/>`
        + (compact ? `<use href="#${tex}-pd" stroke="#b83200" stroke-width="2.9" stroke-linecap="round" opacity=".50"/><use href="#${tex}-pd" transform="translate(.55 .55)" stroke="#ffca66" stroke-width="2.1" stroke-linecap="round" opacity=".34"/>` : pores)
        + `<g opacity=".94"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-peel-light)" filter="url(#${tex}-peelspec)"/></g>`
        + `<g opacity="${bOp}"><rect x="-16" y="-16" width="272" height="272" fill="url(#${tex}-bounce-light)" filter="url(#${tex}-bouncespec)"/></g></g>`,
    };
  },

  'velvet-pelt'({ seed = 1921, base = ['#29150e', '#78350f', '#090503'], mode = 'stripes', colors = ['#1c1917', '#451a03'], blur } = {}) {
    const random = rng(seed);
    let art = '';
    let stdBlur = blur ?? 5.5;
    if (mode === 'stripes') {
      stdBlur = blur ?? 5.5;
      for (let i = 0; i < 8; i++) {
        const y = 14 + i * 30 + (random() - .5) * 8;
        art += `<path d="M-12 ${n(y)}Q60 ${n(y + (random() - .5) * 32)} 120 ${n(y + (random() - .5) * 24)}T252 ${n(y + (random() - .5) * 28)}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="${n(8 + random() * 8)}" stroke-linecap="round" opacity=".84"/>`;
      }
    } else if (mode === 'leopard') {
      stdBlur = blur ?? 2.3;
      const spots = [
        [44, 44, 15], [116, 34, 14], [192, 46, 15], [34, 96, 13], [206, 98, 13],
        [40, 166, 14], [202, 168, 14], [76, 198, 13], [164, 198, 13],
        [72, 66, 11], [164, 66, 11], [120, 74, 10],
      ];
      for (const [x, y, r] of spots) {
        const rot = random() * 360;
        art += `<g transform="translate(${x} ${y}) rotate(${n(rot)})"><circle r="${r}" fill="${colors[0]}" opacity=".86"/>`
          + `<path d="M${n(-r)} -2A${r} ${r} 0 1 1 ${n(r * .8)} ${n(r * .65)}" fill="none" stroke="${colors[1]}" stroke-width="4.4" stroke-linecap="round" opacity=".92"/></g>`;
      }
    } else if (mode === 'cow') {
      stdBlur = blur ?? 2.2;
      const patches = [
        'M-8 10C48 2 68 38 56 64C40 86 8 76 -8 58Z',
        'M162 -6C202 -8 242 22 246 68C222 86 184 74 166 44C152 22 152 6 162 -6Z',
        'M-10 138C24 134 44 156 36 190C24 218 -4 214 -10 198Z',
        'M194 144C224 138 248 158 246 196C232 222 198 212 188 184C182 166 184 150 194 144Z',
        'M84 18C104 12 126 18 134 36C124 52 94 50 82 38Z',
        'M44 188C64 178 86 192 84 216C74 232 42 226 36 206Z',
      ];
      for (const d of patches) art += `<path d="${d}" fill="${colors[0]}" opacity=".94"/>`;
    } else if (mode === 'giraffe') {
      stdBlur = blur ?? 1.4;
      const centers = [];
      const rowH = 38, colW = 42;
      for (let r = 0; r <= 7; r++) {
        for (let c = 0; c <= 6; c++) {
          const cx = c * colW + (r % 2) * (colW * .5) - 10 + (random() - .5) * 20;
          const cy = r * rowH - 12 + (random() - .5) * 18;
          centers.push([cx, cy, 13 + random() * 6, random() * Math.PI * 2, (r + c) % colors.length]);
        }
      }
      for (const [cx, cy, rad, rot, ci] of centers) {
        const sides = 6 + Math.floor(random() * 2);
        let d = '';
        for (let k = 0; k < sides; k++) {
          const a = rot + (k / sides) * Math.PI * 2 + (random() - .5) * .28;
          const rr = rad * (.82 + random() * .34);
          d += `${k ? 'L' : 'M'}${n(cx + Math.cos(a) * rr)} ${n(cy + Math.sin(a) * rr)}`;
        }
        art += `<path d="${d}Z" fill="${colors[ci]}" opacity=".94"/>`;
      }
    } else if (mode === 'calico') {
      stdBlur = blur ?? 3.6;
      const patches = [
        ['M-10 -6C54 -6 98 22 92 64C76 92 22 86 -10 66Z', colors[0]],
        ['M152 -8C208 -8 248 16 248 76C216 92 164 80 148 44C138 22 142 6 152 -8Z', colors[1]],
        ['M-8 144C32 140 50 176 42 214C24 232 -8 224 -8 202Z', colors[1]],
        ['M188 156C222 148 248 174 248 214C226 232 182 222 176 192Z', colors[0]],
        ['M82 204C108 192 142 198 158 224C132 238 92 236 74 220Z', colors[0]],
      ];
      for (const [d, col] of patches) art += `<path d="${d}" fill="${col}" opacity=".94"/>`;
    } else if (mode === 'fawn') {
      stdBlur = blur ?? 1.9;
      const placed = [];
      for (let i = 0; i < 80 && placed.length < 22; i++) {
        const x = 20 + random() * 200, y = 24 + random() * 192;
        if (Math.abs(x - 120) < 24 && y > 130) continue;
        if (Math.hypot(x - 86, y - 126) < 26 || Math.hypot(x - 154, y - 126) < 26) continue;
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 26)) continue;
        placed.push([x, y]);
        art += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(5 + random() * 3.5)}" ry="${n(3.8 + random() * 2.5)}" fill="${colors[0]}" opacity=".92" transform="rotate(${n(random() * 180)} ${n(x)} ${n(y)})"/>`;
      }
    } else if (mode === 'zebra') {
      stdBlur = blur ?? 1.3;
      const zebras = [
        'M-6 36Q44 48 64 76Q36 62 -6 56Z',
        'M-6 78Q42 86 58 106Q32 100 -6 96Z',
        'M-6 156Q38 148 56 168Q32 172 -6 174Z',
        'M-6 196Q44 186 72 214Q40 212 -6 216Z',
        'M246 36Q196 48 176 76Q204 62 246 56Z',
        'M246 78Q198 86 182 106Q208 100 246 96Z',
        'M246 156Q202 148 184 168Q208 172 246 174Z',
        'M246 196Q196 186 168 214Q200 212 246 216Z',
        'M82 16Q102 38 120 68Q138 38 158 16L144 16Q120 42 96 16Z',
        'M64 16Q92 52 120 86Q148 52 176 16L164 16Q120 64 76 16Z',
      ];
      for (const d of zebras) art += `<path d="${d}" fill="${colors[0]}" opacity=".94"/>`;
    } else if (mode === 'cat-tabby') {
      stdBlur = blur ?? 2.3;
      art += `<path d="M-10 162Q52 148 120 158Q188 148 250 162V250H-10Z" fill="#fffdf9" opacity=".95"/>`
        + `<path d="M111 12H129Q127 50 120 74Q113 50 111 12ZM76 12H94Q96 44 96 68Q80 48 76 12ZM164 12H146Q144 44 144 68Q160 48 164 12Z" fill="${colors[1]}" opacity=".9"/>`
        + `<path d="M6 100Q32 98 54 112Q32 118 6 118ZM6 130Q34 128 56 142Q32 148 6 148ZM234 100Q208 98 186 112Q208 118 234 118ZM234 130Q206 128 184 142Q208 148 234 148Z" fill="${colors[0]}" opacity=".88"/>`;
    } else if (mode === 'cat-tuxedo') {
      stdBlur = blur ?? 2.6;
      art += `<path d="M-10 -10H250V116Q216 106 192 78Q156 46 120 76Q84 46 48 78Q24 106 -10 116Z" fill="${colors[0]}" opacity=".95"/>`
        + `<path d="M-10 144Q18 148 26 176Q14 198 -10 196ZM250 144Q222 148 214 176Q226 198 250 196Z" fill="${colors[0]}" opacity=".86"/>`;
    } else if (mode === 'cat-siamese') {
      stdBlur = blur ?? 8.5;
      art += `<ellipse cx="120" cy="128" rx="68" ry="50" fill="${colors[0]}" opacity=".9"/>`
        + `<ellipse cx="120" cy="160" rx="46" ry="30" fill="${colors[1]}" opacity=".92"/>`
        + `<ellipse cx="26" cy="26" rx="34" ry="26" fill="${colors[0]}" opacity=".68"/>`
        + `<ellipse cx="214" cy="26" rx="34" ry="26" fill="${colors[0]}" opacity=".68"/>`;
    } else if (mode === 'dog-shiba') {
      stdBlur = blur ?? 3.0;
      art += `<path d="M-10 150Q44 140 76 158Q102 168 120 156Q138 168 164 158Q196 140 250 150V250H-10Z" fill="${colors[0]}" opacity=".96"/>`
        + `<ellipse cx="86" cy="80" rx="11" ry="7.5" fill="${colors[0]}" opacity=".95" transform="rotate(-12 86 80)"/>`
        + `<ellipse cx="154" cy="80" rx="11" ry="7.5" fill="${colors[0]}" opacity=".95" transform="rotate(12 154 80)"/>`;
    } else if (mode === 'dog-husky') {
      stdBlur = blur ?? 2.8;
      art += `<path d="M-10 -10H250V144Q222 134 202 100Q184 70 156 74Q134 78 120 112Q106 78 84 74Q56 70 38 100Q18 134 -10 144Z" fill="${colors[0]}" opacity=".95"/>`
        + `<ellipse cx="92" cy="64" rx="12" ry="7" fill="#ffffff" opacity=".92" transform="rotate(-18 92 64)"/>`
        + `<ellipse cx="148" cy="64" rx="12" ry="7" fill="#ffffff" opacity=".92" transform="rotate(18 148 64)"/>`;
    } else if (mode === 'dog-corgi') {
      stdBlur = blur ?? 2.8;
      art += `<path d="M104 -10H136L144 128Q174 146 212 154L250 164V250H-10V164L28 154Q66 146 96 128Z" fill="${colors[0]}" opacity=".96"/>`;
    } else if (mode === 'cat-silver') {
      stdBlur = blur ?? 2.3;
      art += `<path d="M-10 166Q52 152 120 162Q188 152 250 166V250H-10Z" fill="#ffffff" opacity=".88"/>`
        + `<ellipse cx="86" cy="124" rx="32" ry="28" fill="#ffffff" opacity=".55"/>`
        + `<ellipse cx="154" cy="124" rx="32" ry="28" fill="#ffffff" opacity=".55"/>`
        + `<path d="M-10 -10H62Q48 34 26 66Q12 86 -10 92ZM250 -10H178Q192 34 214 66Q228 86 250 92Z" fill="${colors[0]}" opacity=".86"/>`
        + `<path d="M114 10H126Q124 46 120 72Q116 46 114 10ZM74 10H90Q84 42 98 72Q74 52 74 10ZM166 10H150Q156 42 142 72Q166 52 166 10Z" fill="${colors[1]}" opacity=".92"/>`
        + `<path d="M6 106Q30 102 54 116Q32 122 6 126ZM6 138Q32 136 56 150Q32 158 6 156ZM234 106Q210 102 186 116Q208 122 234 126ZM234 138Q208 136 184 150Q208 158 234 156Z" fill="${colors[1]}" opacity=".88"/>`;
    } else if (mode === 'cat-ragdoll') {
      stdBlur = blur ?? 4.8;
      art += `<path d="M-10 -10H120V46Q88 64 56 122Q36 160 -10 174ZM250 -10H120V46Q152 64 184 122Q204 160 250 174Z" fill="${colors[1]}" opacity=".72"/>`
        + `<path d="M-10 -10H116V34Q82 54 48 112Q28 148 -10 162ZM250 -10H124V34Q158 54 192 112Q212 148 250 162Z" fill="${colors[0]}" opacity=".94"/>`;
    } else if (mode === 'cat-golden') {
      stdBlur = blur ?? 6.0;
      art += `<ellipse cx="120" cy="142" rx="76" ry="58" fill="${colors[0]}" opacity=".88"/>`
        + `<ellipse cx="90" cy="176" rx="44" ry="30" fill="#ffffff" opacity=".82"/>`
        + `<ellipse cx="150" cy="176" rx="44" ry="30" fill="#ffffff" opacity=".82"/>`
        + `<path d="M-10 -10H250V42Q185 20 120 26Q55 20 -10 42Z" fill="${colors[1]}" opacity=".52"/>`
        + `<path d="M102 36Q106 54 105 68M120 32V66M138 36Q134 54 135 68" fill="none" stroke="${colors[1]}" stroke-width="3.8" stroke-linecap="round" opacity=".42"/>`;
    } else if (mode === 'dog-dalmatian') {
      stdBlur = blur ?? 1.5;
      art += `<path d="M-10 -10H68Q58 34 34 58Q12 78 -10 72ZM196 -10H250V52Q218 48 204 24Q194 8 196 -10Z" fill="${colors[0]}" opacity=".95"/>`;
      const spots = [
        [108, 42, 11, 8.5, 18], [146, 56, 8.5, 6.8, -24], [74, 62, 7.5, 6, 32], [176, 68, 9.5, 7.2, -15],
        [26, 112, 12, 9, 40], [214, 106, 13, 9.5, -28], [34, 162, 10.5, 8, -18], [204, 166, 11.5, 8.8, 22],
        [66, 192, 9, 7, 14], [170, 196, 10, 7.5, -20], [116, 204, 8, 6.2, 8], [144, 178, 6.5, 5.2, 35],
      ];
      for (const [cx, cy, rx, ry, rot] of spots) {
        art += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${colors[0]}" opacity=".94" transform="rotate(${rot} ${cx} ${cy})"/>`;
      }
    } else if (mode === 'dog-beagle') {
      stdBlur = blur ?? 2.8;
      art += `<path d="M108 -10H132L138 118Q162 152 216 168L250 176V250H-10V176L24 168Q78 152 102 118Z" fill="${colors[0]}" opacity=".96"/>`
        + `<path d="M-10 -10H46Q36 52 34 116Q32 164 8 192L-10 198ZM250 -10H194Q204 52 206 116Q208 164 232 192L250 198Z" fill="${colors[1]}" opacity=".94"/>`;
    } else if (mode === 'dog-poodle') {
      stdBlur = blur ?? 3.4;
      art += `<ellipse cx="120" cy="134" rx="74" ry="56" fill="${colors[0]}" opacity=".68"/>`
        + `<ellipse cx="120" cy="170" rx="64" ry="38" fill="${colors[0]}" opacity=".55"/>`
        + `<path d="M-10 24Q26 32 22 64Q34 86 24 114Q36 140 22 168Q30 192 -10 204ZM250 24Q214 32 218 64Q206 86 216 114Q204 140 218 168Q210 192 250 204Z" fill="${colors[1]}" opacity=".86"/>`;
    }
    return {
      size: [240, 240],
      defs: tex => `<radialGradient id="${tex}-pelt" cx=".44" cy=".34" r=".66"><stop offset="0" stop-color="${base[0]}"/><stop offset=".58" stop-color="${base[1]}"/><stop offset="1" stop-color="${base[2]}"/></radialGradient>`
        + `<filter id="${tex}-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${stdBlur}"/></filter>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-pelt)"/><g filter="url(#${tex}-blur)">${art}</g>`,
    };
  },
});
