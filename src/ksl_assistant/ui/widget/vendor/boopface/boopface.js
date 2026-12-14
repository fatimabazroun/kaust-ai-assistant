import BoopFace from './src/boopface-extension-host.js';
import './src/boopface-actions.js';
import './src/boopface-antenna.js';
import './src/boopface-waiting.js';
import './src/boopface-voice.js';
import './src/boopface-inspect.js';
import './src/boopface-failure.js';
import './src/boopface-love.js';
import './src/boopface-random.js';
import './src/boopface-head-roundness.js';
import { HEAD_SHAPES } from './src/boopface-head-shape-loader.js';
import './src/boopface-gestures.js';
import { SKIN_NAMES, SKINS, SKIN_SERIES, loadSkins } from './src/boopface-skins.js';
import './src/boopface-new-expressions.js';
import './src/boopface-body-motion.js';
import './src/boopface-petting.js';
import './src/boopface-3d.js';
import './src/boopface-runtime.js';
// After the runtime: it hands the face back before other calls go ahead.
import './src/boopface-more-expressions.js';
import { VOICE_LOOKS } from './src/boopface-voice-look.js';
import './src/boopface-eye-color.js';
// Last, so it rounds whatever the other modules drew this frame.
import './src/boopface-round-eyes.js';
import { VERSION } from './src/boopface-version.js';
import { connectAgent } from './src/boopface-agent.js';

// Elements already present in markup can upgrade while the core module is
// loading, before runtime extensions finish installing their prototype hooks.
// Initialize those existing instances once the full public entry is ready so
// runtime policies (including touch-action) are applied synchronously.
if (typeof document !== 'undefined') {
  document.querySelectorAll('boop-face, agent-robot-avatar').forEach(avatar => avatar._resumeFrames?.());
}

if (typeof window !== 'undefined') {
  window.BoopFaceVersion = window.AgentRobotAvatarVersion = VERSION;
}

export { BoopFace, BoopFace as AgentRobotAvatar, SKIN_NAMES, SKINS, SKIN_SERIES, HEAD_SHAPES, VOICE_LOOKS, VERSION, loadSkins, connectAgent };
// AgentRobotAvatar: the 0.7 name, kept until 1.0.
export default BoopFace;
