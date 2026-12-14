// Head shapes in both builds, loaded on first use. setHeadShape() and the
// head-shape attribute are here from the start; the outlines and the code that
// fits the eyes, the 3D body and the antenna to them (about 9 KB gzipped)
// download the first time a face asks for a shape other than the original.
import BoopFace from './boopface-extension-host.js';

const proto = BoopFace.prototype;

/** Every head shape name, in gallery order. Must match boopface-head-shape.js. */
export const HEAD_SHAPES = Object.freeze(['original', 'flower', 'polygon', 'pillow', 'cloud', 'ghost', 'bot', 'fire', 'cat', 'water', 'alien', 'helmet', 'retro-bot']);

const normalizeShape = value => {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return 'original';
  return HEAD_SHAPES.includes(text) ? text : undefined;
};

let loading = null;
const loadShapes = () => (loading ||= import('./boopface-head-shape.js'));

// The full module replaces these when it loads (it sets _headShapeReal), and a
// page that imported it first keeps its own.
if (!proto._headShapeReal) {
  proto.setHeadShape = function(name = 'original', opts = {}) {
    const shape = normalizeShape(name);
    if (shape === undefined) throw new Error(`Unknown BoopFace head shape: ${name}. Use one of ${HEAD_SHAPES.join(', ')}.`);
    this._shapeWanted = [shape, { ...opts }];
    // The original head needs nothing loaded.
    if (shape === 'original' && !loading) return this;
    loadShapes().then(() => {
      const wanted = this._shapeWanted;
      if (!wanted) return;
      this._shapeWanted = null;
      this.setHeadShape(...wanted);
    });
    return this;
  };
  proto.getHeadShape = function() { return this._shapeWanted?.[0] || 'original'; };
}

// The runtime's attribute observer calls this when head-shape changes and once
// on connect. An unknown name in markup warns and keeps the original head, so
// an invalid attribute never breaks the page; setHeadShape() throws instead.
proto._applyHeadShapeAttribute = function() {
  const value = this.getAttribute('head-shape');
  this._headShapeAttributeApplied = value;
  const shape = normalizeShape(value);
  if (shape === undefined) {
    console.warn(`boopface: unknown head shape "${value}". Use one of ${HEAD_SHAPES.join(', ')}.`);
    this.setHeadShape('original');
    return;
  }
  if (shape === 'original' && this.getHeadShape() === 'original') return;
  this.setHeadShape(shape);
};

export { loadShapes as loadHeadShapes };
export default BoopFace;
