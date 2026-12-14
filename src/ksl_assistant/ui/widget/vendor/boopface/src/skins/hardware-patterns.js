// Patterns for the hardware and pet skins added 2026-12-11 (the hardware-pelts-glow
// hand-off): speaker mesh, server-rack grille, tortoiseshell, nixie-tube mesh and
// an oscilloscope grid. They join the shared PATTERNS table.
import { PATTERNS } from '../boopface-skin-patterns.js';

const rng = seed => {
  let state = (seed % 2147483647) || 1;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
};
const n = value => Number(value.toFixed(2));
const pick = (random, list) => list[Math.floor(random() * list.length) % list.length];

const ADDED = {
  'acoustic-mesh'({ mode = 'chalk' } = {}) {
    const pal = mode === 'vintage'
      ? { hole: '#030201', a0: '#3c362e', a1: '#211d18', a2: '#0d0b08', b0: '#f5cc70', b1: '#b88535', b2: '#4d320d', lip: '#b8893a', groove: '#050402' }
      : mode === 'space'
        ? { hole: '#000000', a0: '#687387', a1: '#2e3440', a2: '#06070a', b0: '#566073', b1: '#252a35', b2: '#050608', lip: '#525b6e', groove: '#020305' }
        : { hole: '#544b40', a0: '#ffffff', a1: '#e6dfd3', a2: '#afa596', b0: '#faf8f4', b1: '#dcd4c6', b2: '#a69c8e', lip: '#ffffff', groove: '#9c9283' };
    const shOp = mode === 'space' ? '.56' : '.42';
    const overH = (x, y, w, c) =>
      `<rect x="${x}" y="${n(y - 1.2)}" width="${w}" height="7.6" fill="#000" opacity="${shOp}"/><rect x="${x}" y="${y}" width="${w}" height="5.2" fill="url(#${c})"/>`;
    const overV = (x, y, h, c) =>
      `<rect x="${n(x - 1.2)}" y="${y}" width="7.6" height="${h}" fill="#000" opacity="${shOp}"/><rect x="${x}" y="${y}" width="5.2" height="${h}" fill="url(#${c})"/>`;
    return {
      size: [240, 240],
      defs: tex => `<linearGradient id="${tex}-ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.a2}"/><stop offset=".34" stop-color="${pal.a0}"/><stop offset=".68" stop-color="${pal.a1}"/><stop offset="1" stop-color="${pal.a2}"/></linearGradient>`
        + `<linearGradient id="${tex}-cv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${pal.b2}"/><stop offset=".34" stop-color="${pal.b0}"/><stop offset=".68" stop-color="${pal.b1}"/><stop offset="1" stop-color="${pal.b2}"/></linearGradient>`
        + `<pattern id="${tex}-weave" patternUnits="userSpaceOnUse" width="18" height="18" patternTransform="rotate(45)">`
        + `<rect width="18" height="18" fill="${pal.hole}"/>`
        + `<rect y="1.9" width="18" height="5.2" fill="url(#${tex}-ch)"/>`
        + overV(10.9, 0, 18, `${tex}-cv`)
        + overH(0, 10.9, 18, `${tex}-ch`)
        + overV(1.9, 0, 18, `${tex}-cv`)
        + overH(0, 1.9, 9, `${tex}-ch`)
        + `</pattern>`
        + `<radialGradient id="${tex}-vig" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".82" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></radialGradient>`
        + `<clipPath id="${tex}-mc"><use href="#headShape" transform="translate(12 12) scale(.9)"/></clipPath>`,
      body: tex => `<g clip-path="url(#${tex}-mc)"><rect width="240" height="240" fill="url(#${tex}-weave)"/><rect width="240" height="240" fill="url(#${tex}-vig)"/></g>`
        + `<use href="#headShape" transform="translate(12 12) scale(.9)" fill="none" stroke="${pal.groove}" stroke-width="2.6" opacity=".78"/>`
        + `<use href="#headShape" transform="translate(10.8 10.8) scale(.91)" fill="none" stroke="${pal.lip}" stroke-width="1.1" opacity=".55"/>`,
    };
  },
  'server-grille'({ mode = 'dark' } = {}) {
    if (mode === 'aluminum') {
      return {
        size: [240, 240],
        defs: tex => `<linearGradient id="${tex}-sheen" x1=".12" y1=".06" x2=".88" y2=".94"><stop offset="0" stop-color="#f8fafc" stop-opacity=".18"/><stop offset=".46" stop-color="#cbd5e1" stop-opacity=".04"/><stop offset="1" stop-color="#1e293b" stop-opacity=".26"/></linearGradient>`
          + `<linearGradient id="${tex}-hole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1118"/><stop offset=".48" stop-color="#19202c"/><stop offset="1" stop-color="#242d3d"/></linearGradient>`
          + `<linearGradient id="${tex}-rail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dce3ee"/><stop offset=".5" stop-color="#a3afc0"/><stop offset="1" stop-color="#6b7688"/></linearGradient>`
          + `<pattern id="${tex}-perf" patternUnits="userSpaceOnUse" width="15" height="25.98">`
          + `<circle cx="7.5" cy="6.5" r="4.5" fill="url(#${tex}-hole)"/>`
          + `<path d="M3.6 4.2A4.5 4.5 0 0 1 11.4 4.2" fill="none" stroke="#3b4454" stroke-width="1" opacity=".6"/>`
          + `<path d="M3.6 8.8A4.5 4.5 0 0 0 11.4 8.8" fill="none" stroke="#eef3f9" stroke-width="1.3" opacity=".85"/>`
          + `<circle cx="0" cy="19.48" r="4.5" fill="url(#${tex}-hole)"/><circle cx="15" cy="19.48" r="4.5" fill="url(#${tex}-hole)"/>`
          + `<path d="M0 15A4.5 4.5 0 0 1 3.9 17.2M11.1 17.2A4.5 4.5 0 0 1 15 15" fill="none" stroke="#3b4454" stroke-width="1" opacity=".6"/>`
          + `<path d="M0 23.9A4.5 4.5 0 0 0 3.9 21.8M11.1 21.8A4.5 4.5 0 0 0 15 23.9" fill="none" stroke="#eef3f9" stroke-width="1.3" opacity=".85"/>`
          + `</pattern>`,
        body: tex => `<rect width="240" height="240" fill="url(#${tex}-sheen)"/><rect width="240" height="240" fill="url(#${tex}-perf)"/>`
          + `<rect x="18" y="24" width="8" height="192" rx="4" fill="url(#${tex}-rail)" opacity=".92"/>`
          + `<rect x="214" y="24" width="8" height="192" rx="4" fill="url(#${tex}-rail)" opacity=".92"/>`
          + `<path d="M26 26V214M214 26V214" stroke="#64748b" stroke-width=".9" opacity=".5"/>`,
      };
    }
    return {
      size: [240, 240],
      defs: tex => `<radialGradient id="${tex}-core" cx=".5" cy=".52" r=".45"><stop offset="0" stop-color="#06b6d4" stop-opacity=".24"/><stop offset=".65" stop-color="#0891b2" stop-opacity=".08"/><stop offset="1" stop-color="#090d14" stop-opacity="0"/></radialGradient>`
        + `<pattern id="${tex}-perf" patternUnits="userSpaceOnUse" width="15" height="25.98"><circle cx="7.5" cy="6.5" r="4.5" fill="#020408"/><path d="M3.6 8.8A4.5 4.5 0 0 0 11.4 8.8" fill="none" stroke="#94a3b8" stroke-width="1.2" opacity=".72"/><circle cx="0" cy="19.48" r="4.5" fill="#020408"/><circle cx="15" cy="19.48" r="4.5" fill="#020408"/><path d="M0 23.9A4.5 4.5 0 0 0 3.9 21.8M11.1 21.8A4.5 4.5 0 0 0 15 23.9" fill="none" stroke="#94a3b8" stroke-width="1.2" opacity=".72"/></pattern>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-core)"/><rect width="240" height="240" fill="url(#${tex}-perf)"/>`
        + `<rect x="18" y="24" width="8" height="192" rx="4" fill="#0b0f17" opacity=".86"/><rect x="214" y="24" width="8" height="192" rx="4" fill="#0b0f17" opacity=".86"/>`,
    };
  },
  'tortoise-acetate'() {
    return {
      size: [240, 240],
      defs: tex => `<linearGradient id="${tex}-amber" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".48" stop-color="#f59e0b"/><stop offset="1" stop-color="#92400e"/></linearGradient>`
        + `<filter id="${tex}-melt" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>`,
      body: tex => `<rect width="240" height="240" fill="url(#${tex}-amber)"/>`
        + `<g filter="url(#${tex}-melt)">`
        + `<ellipse cx="52" cy="54" rx="42" ry="30" fill="#2e1002" transform="rotate(-24 52 54)"/>`
        + `<ellipse cx="176" cy="48" rx="38" ry="28" fill="#451a03" transform="rotate(18 176 48)"/>`
        + `<ellipse cx="122" cy="118" rx="36" ry="22" fill="#2e1002" transform="rotate(-12 122 118)"/>`
        + `<ellipse cx="64" cy="184" rx="44" ry="26" fill="#2e1002" transform="rotate(14 64 184)"/>`
        + `<ellipse cx="184" cy="176" rx="40" ry="32" fill="#451a03" transform="rotate(-20 184 176)"/>`
        + `</g>`,
    };
  },
  'nixie-mesh'({ size = 16, stroke = '#b87352', glow = '#ff8838' } = {}) {
    const h = n(size * Math.sqrt(3));
    const w = size, hw = w / 2, hh = h / 2, qh = n(h / 4), tqh = n(h * .75);
    const mesh = `M${hw} 0V${qh}L${w} ${hh}M${hw} ${qh}L0 ${hh}M0 ${hh}V${tqh}M${w} ${hh}V${tqh}M0 ${tqh}L${hw} ${h}V${h}M${w} ${tqh}L${hw} ${h}`;
    return {
      size: [w, h],
      body: `<path d="${mesh}" fill="none" stroke="${stroke}" stroke-width=".55" opacity=".32"/>`
        + `<path d="M0 ${qh}H${w}M0 ${tqh}H${w}" fill="none" stroke="${glow}" stroke-width=".4" opacity=".09"/>`,
    };
  },
  'crt-grid'({ scanPitch = 0, scanOp = .22, color = '#52ffab', waveColor = '#6bffb8' } = {}) {
    let grid = '';
    for (let p = 30; p < 240; p += 30) {
      grid += `<path d="M${p} 0V240M0 ${p}H240" stroke="${color}" stroke-width=".45" opacity=".18"/>`;
    }
    let ticks = '';
    for (let p = 18; p <= 222; p += 6) {
      if (p % 30 === 0) continue;
      ticks += `M118.5 ${p}H121.5M${p} 118.5V121.5`;
    }
    let wave = 'M0 194';
    for (let x = 4; x <= 240; x += 4) {
      const y = 194 + Math.sin(x / 18) * 6 * Math.exp(-(((x - 120) / 72) ** 2));
      wave += `L${x} ${n(y)}`;
    }
    return {
      size: [240, 240],
      defs: tex => scanPitch > 0
        ? `<linearGradient id="${tex}-sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="${scanOp}"/><stop offset=".26" stop-color="#000" stop-opacity=".06"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset=".74" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity="${scanOp}"/></linearGradient>`
          + `<pattern id="${tex}-scan" patternUnits="userSpaceOnUse" y="0" width="10" height="${scanPitch}"><rect width="10" height="${scanPitch}" fill="url(#${tex}-sg)"/></pattern>`
        : `<pattern id="${tex}-scan" patternUnits="userSpaceOnUse" width="3" height="3"><rect width="3" height="1.2" fill="#000" opacity=".22"/></pattern>`,
      body: tex => (scanPitch > 0 ? '' : `<rect width="240" height="240" fill="url(#${tex}-scan)"/>`)
        + grid
        + `<path d="${ticks}" fill="none" stroke="${color}" stroke-width=".6" opacity=".34"/>`
        + `<path d="${wave}" fill="none" stroke="${waveColor}" stroke-width="1" opacity=".28"/>`
        + (scanPitch > 0 ? `<rect width="240" height="240" fill="url(#${tex}-scan)"/>` : ''),
    };
  },
};

Object.assign(PATTERNS, ADDED);
