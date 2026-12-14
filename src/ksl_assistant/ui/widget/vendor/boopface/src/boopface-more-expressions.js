// 0.10 expressions: fly-left, fly-right, fly-up, fly-down, sneeze, puppy-eyes,
// doze and beat. Their players (src/expressions/) download the first time one
// of them plays, in the full and the lite build.
//
// Switching follows the rule of every other expression: whatever runs stops at
// once and eases back to rest, a short pause, then the next one starts. Only
// one thing drives the face at a time.
import BoopFace, { registerAvatarExtension } from './boopface-extension-host.js';
import { endOfficialAction } from './boopface-new-expressions.js';

const proto = BoopFace.prototype;
const IDLE = { w: 54, h: 58, rx: 27, topY: -36, bottomY: 36, topAL: 0, topAR: 0, bottomAL: 0, bottomAR: 0, scale: 1 };
// action → [player, what it is asked to play]
const KIND = {
  'fly-left': ['fly', 'left'], 'fly-right': ['fly', 'right'], 'fly-up': ['fly', 'up'], 'fly-down': ['fly', 'down'],
  sneeze: ['sneeze', ''], 'puppy-eyes': ['more', 'puppy-eyes'], doze: ['more', 'doze'], beat: ['more', 'beat'],
};
export const MORE_EXPRESSIONS = Object.freeze(Object.keys(KIND));
const OURS = new Set(MORE_EXPRESSIONS);
const SETTLE_MS = 320, SETTLE_MAX = 900;

let loading = null;
const loadPlayers = () => (loading ||= Promise.all([import('./expressions/fly.js'), import('./expressions/sneeze.js'), import('./expressions/more.js')])
  .then(([fly, sneeze, more]) => ({ fly, sneeze, more })));

const players = new WeakMap();
function playersOf(face, mods) {
  let set = players.get(face);
  if (!set) {
    const all = [];
    const ctx = { busy: () => all.some(player => player.running()) };
    set = { fly: mods.fly.create(ctx), sneeze: mods.sneeze.create(ctx), more: mods.more.create(ctx) };
    all.push(set.fly, set.sneeze, set.more);
    for (const player of all) player.attach(face);
    players.set(face, set);
  }
  return set;
}
const list = set => [set.fly, set.sneeze, set.more];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const moving = face => { const set = players.get(face); return !!set && list(set).some(player => player.active() || player.running()); };

function reducedMotion(face) {
  const asked = String(face.getAttribute('motion') || 'auto').trim().toLowerCase();
  if (asked === 'reduce') return true;
  if (asked === 'full') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Stop ours, let the face ease back, then hand it over.
async function settle(face, set) {
  const all = list(set), start = performance.now();
  await wait(SETTLE_MS);
  while (all.some(player => player.active()) && performance.now() - start < SETTLE_MAX) await wait(30);
}

async function playMore(face, action) {
  const token = face._moreToken = (face._moreToken || 0) + 1;
  // With reduced motion these expressions (all movement) do not play.
  if (reducedMotion(face)) return;
  // Everything up to the first wait runs inside play(), before the runtime
  // records this action, so ending the previous one cannot end this one.
  const loaded = players.get(face), before = loaded ? list(loaded) : [];
  const wasOurs = before.some(p => p.active());
  for (const p of before) p.stop();
  // Another action still on the face (waiting, voice, love, a 0.9 expression...)
  // ends quietly, the way the 0.9 expressions end it, and eases back.
  const officialBusy = !!((face._state && face._state !== 'idle') || face._waitingFx || face._voiceFx || face._loveFx || face._randomFx || (!wasOurs && face._expressionLock));
  if (officialBusy) {
    const look = { ...face._look };
    endOfficialAction(face);
    Object.assign(face._look, look);
    if (face._state !== 'idle') face.setState('idle', { duration: 140, notify: false, keepGazeLock: true });
    else face._startMorph?.(IDLE, 140, t => 1 - Math.pow(1 - t, 5));
    face._headMotion?.getAnimations?.().forEach(animation => animation.cancel());
  }
  const mods = await loadPlayers();
  if (token !== face._moreToken || !face.isConnected) return;
  const set = playersOf(face, mods), all = list(set), [kind, arg] = KIND[action], player = set[kind];
  if (wasOurs || officialBusy) {
    await settle(face, set);
    if (token !== face._moreToken) return;
  }
  for (const p of all) p.release();
  player.play(arg);
  // The action ends when its player has finished.
  while (player.running()) {
    await wait(50);
    // Cut short by another call: stay unfinished until that call has started,
    // so this action is reported as cancelled, not as ended.
    if (token !== face._moreToken) { await face._moreHandoff; return; }
  }
}

registerAvatarExtension({
  name: 'more-expressions',
  actions: Object.fromEntries(MORE_EXPRESSIONS.map(action => [action, function() { return playMore(this, action); }])),
});

// Any other call while one of ours is moving: ours stops and eases back first,
// then the call goes ahead (it returns a promise in that case).
async function handBack(face) {
  face._moreToken = (face._moreToken || 0) + 1;
  const set = players.get(face);
  for (const p of list(set)) p.stop();
  await settle(face, set);
  for (const p of list(set)) p.release();
}
for (const method of ['play', 'startWaiting', 'startListening', 'startSpeaking', 'input', 'sleep']) {
  const base = proto[method];
  if (typeof base !== 'function') continue;
  proto[method] = function(...args) {
    if (method === 'play' && OURS.has(String(args[0] ?? '').trim().toLowerCase())) return base.apply(this, args);
    if (method === 'input' && args[0] === false) return base.apply(this, args);
    if (!moving(this)) return base.apply(this, args);
    let result;
    const begun = handBack(this).then(() => { result = base.apply(this, args); });
    this._moreHandoff = begun.catch(() => {});
    return begun.then(() => result);
  };
}
// reset() is immediate: ours stops at once.
const baseReset = proto.reset;
proto.reset = function(...args) {
  const set = players.get(this);
  if (set && moving(this)) {
    this._moreToken = (this._moreToken || 0) + 1;
    for (const p of list(set)) { p.stop(); p.release(); }
  }
  return baseReset.apply(this, args);
};

export default BoopFace;
