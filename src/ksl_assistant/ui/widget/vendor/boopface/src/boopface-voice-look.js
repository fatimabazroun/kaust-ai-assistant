// Voice look (0.10): setVoiceLook() and the voice-look attribute. The colourful
// look shows while the voice kit listens, thinks or speaks, over the plain head
// and every skin. Its code (src/voice-look/) downloads the first time a look is
// turned on, in the full and the lite build.
import BoopFace from './boopface-extension-host.js';

const proto = BoopFace.prototype;

/** The palettes of the colourful look. */
export const VOICE_LOOKS = Object.freeze(['colorful', 'ocean', 'sunset', 'forest', 'candy', 'ice', 'gold', 'mono']);
const OFF = new Set(['', 'none', 'off', 'false', 'null']);

let loading = null;
const loadLook = () => (loading ||= import('./voice-look/voice-look.js'));
const looks = new WeakMap();

function normalizeLook(value) {
  if (value == null || value === false) return null;
  const text = String(value).trim().toLowerCase();
  if (OFF.has(text)) return null;
  return VOICE_LOOKS.includes(text) ? text : undefined;
}

proto.setVoiceLook = function(look = 'colorful') {
  const name = normalizeLook(look);
  if (name === undefined) throw new Error(`Unknown BoopFace voice look: ${look}. Use one of ${VOICE_LOOKS.join(', ')}, or null.`);
  this._voiceLook = name;
  if (!name) { looks.get(this)?.wake(); return this; }
  loadLook().then(module => {
    if (!this._voiceLook || !this.shadowRoot) return;
    let look = looks.get(this);
    if (!look) {
      look = module.attachVoiceLook(this, {
        // listening / thinking / speaking while the voice kit runs, else nothing
        getStage: () => this._voiceFx?.mode || null,
        isEnabled: () => !!this._voiceLook && this.isConnected,
        getPalette: () => this._voiceLook || 'colorful',
      });
      looks.set(this, look);
    }
    look.wake();
  });
  return this;
};

proto.getVoiceLook = function() { return this._voiceLook || null; };

// The runtime's attribute observer calls this when voice-look changes and once
// on connect. voice-look with no value means the colourful palette; an unknown
// name warns and turns the look off.
proto._applyVoiceLookAttribute = function() {
  const value = this.getAttribute('voice-look');
  this._voiceLookAttributeApplied = value;
  if (value === null) { this.setVoiceLook(null); return; }
  const name = value.trim() === '' ? 'colorful' : normalizeLook(value);
  if (name === undefined) {
    console.warn(`boopface: unknown voice look "${value}". Use one of ${VOICE_LOOKS.join(', ')}, or none.`);
    this.setVoiceLook(null);
    return;
  }
  this.setVoiceLook(name);
};

// Each voice step wakes the look (it sleeps while nothing is shown).
for (const method of ['startListening', 'startSpeaking', 'startWaiting', 'stopWaiting', 'setVoiceLevel', 'reset', 'play']) {
  const base = proto[method];
  if (typeof base !== 'function') continue;
  proto[method] = function(...args) {
    const result = base.apply(this, args);
    const wake = () => looks.get(this)?.wake();
    wake();
    // The voice steps change state a moment later (they return promises).
    if (result && typeof result.then === 'function') result.then(wake, wake);
    return result;
  };
}

export default BoopFace;
