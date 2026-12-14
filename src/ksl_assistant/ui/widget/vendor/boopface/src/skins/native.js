// Paints the skins built from layered gradients: glass, acrylic, jelly, gems,
// gradients, printed patterns and balls. The public skin module decides which
// skin is shown and drives the light; this module only paints.
import BoopFace from '../boopface-extension-host.js';
import { patternMarkup, flakeNodes, lightFlakes } from '../boopface-skin-patterns.js';
import { maskEyelids } from './eyelids.js';
import './fruit-pet-patterns.js';
import { FRUIT_PET_LOOKS } from './fruit-pet-looks.js';
import './hardware-patterns.js';
import { HARDWARE_LOOKS } from './hardware-looks.js';

const NS = 'http://www.w3.org/2000/svg';
const runtimeWindow = typeof window !== 'undefined' ? window : null;
const baseApplyColor = BoopFace.prototype._applyColor;

const SKINS={"glow-blue":{"base":["#90b9fe","#619bff","#4287ff","#5295ff"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#90b9fe","#619bff","#5295ff"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#70acff","antennaDark":"#9fc7fe"}},"glow-red":{"base":["#fe9590","#ff6961","#ff4c42","#ff5752"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#fe9590","#ff6961","#ff5752"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#ff7070","antennaDark":"#fe9f9f"}},"custom-1793262923292":{"base":["#b9ff94","#92ec55","#72d232","#57c200"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#b9ff94","#92ec55","#57c200"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaLight":"#c7ff71","antennaMid":"#b4ff42","antennaDark":"#b5e44e","antennaHighlight":1,"antennaHighlightSize":0.47}},"glow-purple":{"base":["#ca90fe","#b561ff","#a742ff","#ab52ff"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ca90fe","#b561ff","#ab52ff"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#b570ff","antennaDark":"#cd9ffe"}},"glow-pink":{"base":["#fe90c8","#ff61b0","#ff42a0","#ff52ac"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#fe90c8","#ff61b0","#ff52ac"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#ff70bf","antennaDark":"#fe9fd3"}},"glow-orange":{"base":["#febb89","#ffa159","#ff8f39","#ff9449"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#febb89","#ffa159","#ff9449"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#ffa268","antennaDark":"#febf98"}},"custom-1793262553386":{"base":["#90d4fe","#80d9ff","#4dc9ff","#38a9ff"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#90d4fe","#80d9ff","#38a9ff"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaMid":"#94d6ff","antennaDark":"#7adeff","antennaHighlight":1,"antennaHighlightSize":0.47}},"custom-1793262790531":{"base":["#b9cad4","#9bb8c5","#8198a2","#8a959e"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#b9cad4","#9bb8c5","#8a959e"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaMid":"#aec3d0","antennaDark":"#a1b0b5","antennaHighlight":1,"antennaHighlightSize":0.47}},"custom-1793263007260":{"base":["#ff94fb","#ff1f1f","#fe5881","#c20000"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff94fb","#ff1f1f","#c20000"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaLight":"#feb3b3","antennaMid":"#fe9a9a","antennaDark":"#ffadca","antennaHighlight":1,"antennaHighlightSize":0.47}},"custom-1793263221394":{"base":["#47c8ff","#27ecbb","#30cfb4","#0f4bff"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#47c8ff","#27ecbb","#0f4bff"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaMid":"#42d9ff","antennaDark":"#c2f3ff","antennaHighlight":1,"antennaHighlightSize":0.62}},"custom-1793263313834":{"base":["#ffe014","#ffd642","#ffbd2e","#ffd35c"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ffe014","#ffd642","#ffd35c"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaMid":"#ffe042","antennaDark":"#fffac2","antennaHighlight":1,"antennaHighlightSize":0.62}},"glow-green":{"base":["#90d89e","#61c876","#42bd5b","#52c267"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#90d89e","#61c876","#52c267"],"fixedTune":{"depth":0.6,"faceGlow":0.8,"faceX":0.43,"faceY":0.05,"faceSize":0.69,"bandWidth":46,"bandLight":0.41,"bandOpacity":0.77,"bandMiddle":1,"lineOpacity":0,"glintWidth":3.2,"glintLower":0.85,"eyeTint":0.42,"shadowBlur":4,"shadowOpacity":0.89,"shadowDarkness":0.3,"gradient":"radial","centerX":0.32,"centerY":0.08,"radius":0.81,"stopMid":0.333,"stopEdge":0.667,"bandBlur":12,"glintInset":0.955,"glintBlur":2.7,"glintAngle":94,"glintDash":0,"upperEnd":0,"topGloss":1,"topReach":0.25,"topBlur":6.5,"eyeLitPart":0.25,"antennaHighlight":1,"antennaHighlightSize":0.36,"antennaMid":"#70cd7e","antennaDark":"#9fdda8"}},"gem-blue":{"base":["#2e7bff","#337aff","#0056f5","#023bca"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#2e7bff","#337aff","#023bca"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#2e7bff","#337aff","#0056f5","#023bca"]}},"gem-red":{"base":["#ff312e","#ff3a33","#f50700","#ca1502"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff312e","#ff3a33","#ca1502"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#ff312e","#ff3a33","#f50700","#ca1502"]}},"gem-green":{"base":["#14ce29","#15d42e","#0f9620","#0d7621"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#14ce29","#15d42e","#0d7621"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#14ce29","#15d42e","#0f9620","#0d7621"]}},"gem-purple":{"base":["#992eff","#a033ff","#8200f5","#7902ca"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#992eff","#a033ff","#7902ca"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#992eff","#a033ff","#8200f5","#7902ca"]}},"gem-pink":{"base":["#ff2e94","#ff3392","#f50073","#ca0253"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff2e94","#ff3392","#ca0253"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#ff2e94","#ff3392","#f50073","#ca0253"]}},"gem-orange":{"base":["#ff7f25","#ff862a","#eb6500","#c16102"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff7f25","#ff862a","#c16102"],"fixedTune":{"faceGlow":0.67,"bandWidth":20,"lineOpacity":0.41,"glintUpper":1,"glintLower":0.43,"eyeTint":0.2,"shadowOpacity":0.8,"shadowDarkness":0.34,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"shadowAngle":117,"antennaHighlight":1,"antennaHighlightSize":0.5,"antennaRimOpacity":1,"eyeHighlight":1,"eyeHighlightSize":26.5,"eyeHighlightSoft":0.98,"eyeHighlightX":-1,"eyeHighlightY":-9,"eyeHighlightFollow":11.5,"eyeSpark":0,"colors":["#ff7f25","#ff862a","#eb6500","#c16102"]}},"gleam-blue":{"base":["#5a9dff","#2f7cf6","#286fea","#1c5ed8"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#5a9dff","#2f7cf6","#1c5ed8"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"gleam-red":{"base":["#ff5c5a","#f6362f","#ea3328","#d8291c"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff5c5a","#f6362f","#d8291c"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"gleam-green":{"base":["#2cea41","#1bbf31","#20a434","#1e8630"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#2cea41","#1bbf31","#1e8630"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"gleam-yellow":{"base":["#ffe35a","#f6d82f","#ead128","#d8c31c"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ffe35a","#f6d82f","#d8c31c"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"gleam-purple":{"base":["#af5aff","#992ff6","#9428ea","#871cd8"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#af5aff","#992ff6","#871cd8"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"gleam-pink":{"base":["#ff5ab0","#f62f92","#ea2885","#d81c73"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff5ab0","#f62f92","#d81c73"],"fixedTune":{"depth":0.12,"faceGlow":0,"bandWidth":26,"bandLight":0.4,"bandOpacity":0.6,"bandMiddle":0.24,"lineOpacity":1,"glintWidth":3.6,"glintLower":0.85,"eyeTint":0.6,"shadowDistance":8,"shadowBlur":6,"gradient":"radial","centerX":0.5,"centerY":-0.28,"radius":0.92,"stopMid":0.84,"stopEdge":0.85,"bandBlur":1.1,"lineInset":0.87,"lineWidth":1.9,"lineAngle":218,"glintInset":0.95,"glintBlur":0.5,"glintAngle":44,"glintDash":0,"upperEnd":0.2,"lowerStart":0.73,"topGloss":0.75,"topReach":0.58,"topBlur":12,"eyeLitPart":0.38}},"clear-blue":{"base":["#75acff","#428eff","#337aff","#001442"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#75acff","#428eff","#001442"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"eyeLitPart":0.38}},"clear-red":{"base":["#ff7a75","#ff4842","#ff4533","#420900"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff7a75","#ff4842","#420900"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"eyeLitPart":0.38}},"clear-green":{"base":["#48ed5f","#16e332","#15d439","#010d04"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#48ed5f","#16e332","#010d04"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"shadowOpacity":0.8,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"glintMiddle":0,"rimOpacity":0,"topGloss":0,"sideThickness":0,"eyeLitPart":0.38,"shadowSpread":0,"colors":["#48ed5f","#16e332","#15d439","#010d04"]}},"clear-purple":{"base":["#bf75ff","#a742ff","#ab33ff","#2a0042"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#bf75ff","#a742ff","#2a0042"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"eyeLitPart":0.38}},"clear-pink":{"base":["#ff75b5","#ff429a","#ff3387","#420018"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ff75b5","#ff429a","#420018"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"eyeLitPart":0.38}},"clear-orange":{"base":["#ffad6d","#ff8f39","#ff922a","#3c2000"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ffad6d","#ff8f39","#3c2000"],"fixedTune":{"depth":0.4,"faceGlow":0.8,"faceX":0.24,"faceY":0.01,"faceSize":0.94,"bandWidth":18,"bandOpacity":0.64,"bandMiddle":0,"lineOpacity":0.81,"glintWidth":3.2,"glintUpper":0.95,"glintLower":0.85,"eyeTint":0.38,"shadowDistance":5,"shadowBlur":1.9,"gradient":"radial","centerX":0.32,"centerY":0.17,"radius":0.95,"stopMid":0.333,"stopEdge":0.67,"depthStart":0.66,"bandBlur":2.6,"lineInset":0.865,"lineWidth":8,"lineBlur":4.4,"lineAngle":243,"glintInset":0.955,"glintBlur":2.6,"glintAngle":89,"glintDash":0,"eyeLitPart":0.38}},"slab-blue":{"base":["#3cabec","#2a67d0","#1e3cb4","#12228a"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#3cabec","#2a67d0","#12228a"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#5ccbff","sideLineColor":"#cceeff"}},"slab-red":{"base":["#ec3c64","#d0302a","#b43c1e","#8a3212"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ec3c64","#d0302a","#8a3212"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#ff5c8a","sideLineColor":"#ffccda"}},"slab-green":{"base":["#a6ec3c","#62d02a","#38b41e","#1e8a12"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#a6ec3c","#62d02a","#1e8a12"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#c6ff5c","sideLineColor":"#edffcc"}},"slab-purple":{"base":["#6b3cec","#832ad0","#871eb4","#6e128a"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#6b3cec","#832ad0","#6e128a"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#805cff","sideLineColor":"#d7ccff"}},"slab-pink":{"base":["#ec3cc3","#d02a7d","#b41e50","#8a1232"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#ec3cc3","#d02a7d","#8a1232"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#ff5ce1","sideLineColor":"#ffccf5"}},"slab-orange":{"base":["#f1856f","#de9259","#dc962e","#b68218"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#f1856f","#de9259","#b68218"],"fixedTune":{"depth":0.79,"faceGlow":0.18,"faceX":0.24,"faceY":0,"faceSize":0.83,"bandWidth":66,"bandOpacity":0.42,"bandMiddle":0.46,"lineOpacity":1,"glintWidth":10.5,"glintLower":0.46,"eyeTint":0.32,"shadowDistance":5.5,"shadowBlur":0,"shadowOpacity":0.78,"angle":45,"stopMid":0.51,"stopEdge":1,"depthStart":0.29,"bandBlur":9.8,"lineInset":0.98,"lineWidth":5.5,"lineAngle":22,"lineOffsetX":-2.1,"lineOffsetY":0.4,"line1Pos":0.28,"line1Opacity":0.82,"line2Pos":0.44,"line2Opacity":0.69,"line3Pos":0.7,"line3Opacity":0.6,"line4Pos":0.44,"line4Opacity":0.47,"line5Pos":0.32,"line5Opacity":0.71,"glintInset":0.8,"glintAngle":87,"glintDash":0,"upperEnd":0.24,"topGloss":0.78,"topReach":0.5,"topBlur":5.2,"sideThickness":16.5,"sideOpacity":0.69,"sideLine":1,"sideLineWidth":3.2,"sideLineScaleX":0.94,"sideLineScaleY":1.045,"sideLineX":0.5,"sideLineY":-4.5,"sideLineFrom":0.72,"sideLineFade":0.13,"eyeLitPart":0.3,"sideColor":"#ff9c8e","sideLineColor":"#fff2f1"}},"prism-indigo":{"base":["#3f81f0","#4034c9","#bb30e8","#ff1f8b"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#3f81f0","#4034c9","#ff1f8b"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#3f81f0","#4034c9","#bb30e8","#ff1f8b"],"shadowColor":"#341a9e","antennaLight":"#6988e8","antennaMid":"#3f66e2","antennaDark":"#203371","line2Color":"#ffffff","line3Color":"#ffffff"}},"prism-red":{"base":["#f03f8a","#c93934","#e8b230","#97ff1f"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#f03f8a","#c93934","#97ff1f"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#f03f8a","#c93934","#e8b230","#97ff1f"],"shadowColor":"#9e2d1a","antennaLight":"#e8688c","antennaMid":"#e23d6c","antennaDark":"#711e36","line2Color":"#ffffff","line3Color":"#ffffff"}},"prism-lime":{"base":["#cfe537","#6ab237","#29dc57","#18eff3"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#cfe537","#6ab237","#18eff3"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#cfe537","#6ab237","#29dc57","#18eff3"],"shadowColor":"#3e891d","antennaLight":"#bedd63","antennaMid":"#acd337","antennaDark":"#566a1c","line2Color":"#ffffff","line3Color":"#ffffff"}},"prism-rose":{"base":["#f03fbc","#c93459","#e87e30","#d6ff1f"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#f03fbc","#c93459","#d6ff1f"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#f03fbc","#c93459","#e87e30","#d6ff1f"],"shadowColor":"#9e1a2c","antennaLight":"#e866af","antennaMid":"#e23b99","antennaDark":"#711e4c","line2Color":"#ffffff","line3Color":"#ffffff"}},"prism-sky":{"base":["#3ff0da","#3497c9","#3130e8","#cb1fff"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#3ff0da","#3497c9","#cb1fff"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#3ff0da","#3497c9","#3130e8","#cb1fff"],"shadowColor":"#1a639e","antennaLight":"#66dbdd","antennaMid":"#3bd1d4","antennaDark":"#1e686a","line2Color":"#ffffff","line3Color":"#ffffff"}},"prism-purple":{"base":["#9a3ff0","#c534c9","#e83071","#ff7a1f"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffffff","shine":0,"shade":0,"antenna":["#9a3ff0","#c534c9","#ff7a1f"],"fixedTune":{"faceGlow":0,"bandWidth":0,"lineOpacity":1,"glintUpper":1,"glintLower":0.61,"eyeTint":0.44,"shadowDistance":8,"shadowBlur":0,"shadowOpacity":1,"shadowDarkness":0,"angle":0,"depthStart":0.54,"lineInset":0.93,"lineWidth":1.9,"lineAngle":293,"lineOffsetY":-10,"line1Pos":0.44,"line1Opacity":1,"line2Pos":0.28,"line3Pos":1,"line4Opacity":0.49,"line5Pos":0.57,"glintInset":0.8,"glintAngle":90,"glintOffsetY":-4.4,"glintDash":0,"upperEnd":0.22,"lowerStart":1,"glintMiddle":0.29,"middleEnd":0.43,"rimOpacity":0,"topGloss":0.81,"topReach":0.54,"topBlur":10.1,"sideThickness":15,"sideTone":-0.24,"sideOpacity":1,"sideLine":1,"sideLineTone":0.88,"sideLineWidth":2.7,"sideLineScaleX":0.925,"sideLineScaleY":0.935,"sideLineFrom":0.77,"sideLineFade":0.28,"eyeLitPart":0.25,"shadowSpread":0.1,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"eyeHighlight":0.76,"eyeHighlightSize":27,"eyeHighlightSoft":0.98,"eyeHighlightX":-5,"eyeHighlightY":5.5,"eyeHighlightFollow":12.5,"eyeSpark":0,"colors":["#9a3ff0","#c534c9","#e83071","#ff7a1f"],"shadowColor":"#9e1a93","antennaLight":"#bc66e8","antennaMid":"#a93be2","antennaDark":"#541e71","line2Color":"#ffffff","line3Color":"#ffffff"}},"ocean":{"base":["#7ff0e4","#3cc3e0","#2b7fd4","#3b3fb0"],"eye":"#132a4a","rim":"#e8fffd","shine":0.8,"shade":0.3,"antenna":["#e8fffd","#3cc3e0","#3b3fb0"],"linear":true},"forest":{"base":["#d9f99d","#7bd389","#2f9e7a","#1e5f6b"],"eye":"#12302a","rim":"#f4ffe8","shine":0.75,"shade":0.3,"antenna":["#f4ffe8","#7bd389","#1e5f6b"],"linear":true},"gradient-yellow":{"base":["#f0bf7f","#e0c73c","#b6d42b","#65b03b"],"eye":"#3c4a13","rim":"#fff5e8","shine":0.8,"shade":0.3,"antenna":["#fff5e8","#e0c73c","#65b03b"],"linear":true},"gradient-purple":{"base":["#a29aeb","#c592f1","#eb95cf","#e7c49b"],"eye":"#522d51","rim":"#fff6f4","shine":0.82,"shade":0.3,"antenna":["#efedff","#e99bec","#a5567e"],"linear":true},"candy":{"base":["#fbd651","#fe4d9d","#a724ff","#3da1ff"],"eye":"#310042","rim":"#fff4fb","shine":0.85,"shade":0.26,"antenna":["#ffc1dc","#fe4d9d","#8a2be0"],"linear":true},"aurora":{"base":["#9aebea","#92c9f1","#a795eb","#e79bc7"],"eye":"#2d3052","rim":"#fff4fe","shine":0.82,"shade":0.3,"antenna":["#edffff","#9ba7ec","#7456a5"],"linear":true},"pearl":{"base":["#ffffff","#eaf2ff","#f4e9ff","#e2f6ee"],"eye":"#3b3a4a","rim":"#ffffff","shine":0.92,"shade":0.16,"antenna":["#ffffff","#ece6fb","#b9b4cf"],"linear":true},"sakura":{"base":["#ffffff","#fdeaf0","#f3c7d4","#d697ab"],"eye":"#4b2f3b","rim":"#ffffff","shine":0.9,"shade":0.2,"antenna":["#ffffff","#f7d3de","#cf8ea3"]},"lavender":{"base":["#ffffff","#ece6ff","#cbbcf2","#9c88d6"],"eye":"#33294d","rim":"#ffffff","shine":0.9,"shade":0.2,"antenna":["#ffffff","#ddd3fb","#9c88d6"]},"lemon":{"base":["#fffef0","#fff2a8","#f5d757","#c9a21d"],"eye":"#3d3510","rim":"#fffbe0","shine":0.9,"shade":0.22,"antenna":["#ffffff","#fbe58a","#c9a21d"]},"sky":{"base":["#ffffff","#dff1ff","#a9d6f7","#5ea4d8"],"eye":"#1d3a52","rim":"#ffffff","shine":0.9,"shade":0.22,"antenna":["#ffffff","#c7e6fb","#5ea4d8"]},"mint":{"base":["#f5fffb","#cdf3e5","#93dcc3","#52ad90"],"eye":"#1f3f36","rim":"#f2fffa","shine":0.85,"shade":0.24,"antenna":["#ffffff","#b5ead6","#4fa88b"]},"obsidian":{"base":["#7b8796","#313a47","#101722","#05080e"],"eye":"#f0f7ff","rim":"#c1d5f4","shine":0.57,"shade":0.68,"antenna":["#c3cfdf","#384452","#080e19"]},"midnight":{"base":["#7f98d4","#2c4381","#111e4a","#060b22"],"eye":"#eaf2ff","rim":"#a9c2ff","shine":0.55,"shade":0.62,"antenna":["#c9d7ff","#33498a","#070d26"]},"jade":{"base":["#7fb5a3","#2f6d5b","#123e33","#06201a"],"eye":"#ecfff7","rim":"#aee8d3","shine":0.5,"shade":0.6,"antenna":["#c8f0e2","#2f6d5b","#05201a"]},"amber":{"base":["#ffe2a6","#f2a73c","#c46812","#6b3005"],"eye":"#fff7e8","rim":"#ffdba0","shine":0.6,"shade":0.5,"antenna":["#fff0cc","#e08c22","#6b3005"]},"ruby":{"base":["#ff8a9a","#d0243f","#7a0d22","#3a0410"],"eye":"#fff0f2","rim":"#ffb3bf","shine":0.7,"shade":0.6,"antenna":["#ffd0d8","#d0243f","#3a0410"]},"sapphire":{"base":["#8fc0ff","#2a6fd6","#103f8c","#071d44"],"eye":"#eef6ff","rim":"#bcd8ff","shine":0.7,"shade":0.6,"antenna":["#d4e7ff","#2a6fd6","#071d44"]},"emerald":{"base":["#8ff0c0","#1fae74","#0b6a45","#033321"],"eye":"#effff7","rim":"#b8f7d9","shine":0.7,"shade":0.55,"antenna":["#d2fbe6","#1fae74","#033321"]},"soccer-grooves":{"base":["#4a4d55","#24262b","#131417","#060607"],"ball":true,"eye":"#ffffff","rim":"#e8eef8","shine":0.7,"shade":0.5,"antenna":["#4a4d55","#24262b","#060607"],"pattern":{"kind":"grooves","colors":["#c6ff2e","#000000"]}},"basketball":{"base":["#ffb066","#f07a1e","#c95a0e","#7a3305"],"ball":true,"eye":"#fff3e6","ring":"#2a1408","rim":"#ffffff","shine":0.55,"shade":0.45,"antenna":["#ffb066","#f07a1e","#7a3305"],"pattern":{"kind":"basketball","colors":["#2a1408","#7a3305"]}},"football":{"base":["#c07a4a","#8f4a22","#6a3112","#3a1606"],"ball":true,"eye":"#fff3e6","ring":"#2a1004","rim":"#e8eef8","shine":0.5,"shade":0.5,"antenna":["#c07a4a","#8f4a22","#3a1606"],"pattern":{"kind":"football","colors":["#ffffff","#3a1606","#2a1004"]}},"tennis":{"base":["#f4ff8a","#d7f43a","#aacb10","#66800a"],"ball":true,"eye":"#2f3a08","rim":"#ffffff","shine":0.6,"shade":0.3,"antenna":["#f4ff8a","#d7f43a","#66800a"],"pattern":{"kind":"tennis","colors":["#ffffff","#6a8a00"]}},"baseball":{"base":["#fffdf7","#f6f1e6","#e2d9c7","#b5a98f"],"ball":true,"eye":"#2a2a2e","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#fffdf7","#f6f1e6","#b5a98f"],"pattern":{"kind":"baseball","colors":["#c9a9a0","#d6333a"]}},"softball":{"base":["#fbff9a","#eef55a","#cfd61f","#8a8f0a"],"ball":true,"eye":"#3a3a10","rim":"#ffffff","shine":0.75,"shade":0.3,"antenna":["#fbff9a","#eef55a","#8a8f0a"],"pattern":{"kind":"baseball","colors":["#b8a640","#d6333a"]}},"cricket":{"base":["#e05a4f","#b52a22","#851812","#470806"],"ball":true,"eye":"#fff3ee","rim":"#e8eef8","shine":0.6,"shade":0.5,"antenna":["#e05a4f","#b52a22","#470806"],"pattern":{"kind":"cricket","colors":["#5a0c08","#f6ead6"]}},"golf":{"base":["#ffffff","#f6f6f4","#e2e2de","#acaca6"],"ball":true,"eye":"#2a2f36","rim":"#ffffff","shine":0.95,"shade":0.25,"antenna":["#ffffff","#f6f6f4","#acaca6"],"pattern":{"kind":"golf","colors":["#c3c9d2","#ffffff"]}},"tartan":{"base":["#d04848","#a82d30","#7d1c20","#4a0e12"],"eye":"#fff6e8","ring":"#2a0b0e","rim":"#e8eef8","shine":0.5,"shade":0.55,"antenna":["#d04848","#a82d30","#4a0e12"],"pattern":{"kind":"tartan","colors":["#1b2a4a","#f2d36b","#0f3d2a"]}},"marble":{"base":["#ffffff","#f6f6f4","#e6e6e2","#bcbcb6"],"eye":"#2a2a2e","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#ffffff","#f6f6f4","#bcbcb6"],"pattern":{"kind":"marble","colors":["#8d8d93","#c7a76b"]}},"black-marble":{"base":["#4a4a4f","#25252a","#141417","#050506"],"eye":"#f7f2e6","rim":"#e8eef8","shine":0.5,"shade":0.55,"antenna":["#4a4a4f","#25252a","#050506"],"pattern":{"kind":"marble","colors":["#d9b46a","#f2f2f2"],"seed":33}},"leaves":{"base":["#f0fbe6","#cfeeb2","#97d37b","#4f9a45"],"eye":"#173a17","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#f0fbe6","#cfeeb2","#4f9a45"],"pattern":{"kind":"scatter","shapes":["leaf"],"colors":["#3e8a3a","#7cc46a"],"count":18,"k":[6,10]}},"blossoms":{"base":["#fffafd","#ffeaf2","#ffd0e0","#f0a3c0"],"eye":"#4b2032","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#fffafd","#ffeaf2","#f0a3c0"],"pattern":{"kind":"scatter","shapes":["blossom"],"colors":["#ff9fbf","#ffe1ec"],"count":12,"k":[6,9]}},"neon":{"base":["#5b3df5","#2a1673","#120a3a","#06041a"],"eye":"#7ff9ff","rim":"#7ff9ff","shine":0.45,"shade":0.6,"antenna":["#c9fbff","#5b3df5","#06041a"]},"polka":{"base":["#ff9db2","#ff5d84","#e03a64","#9b1c3e"],"eye":"#ffffff","ring":"#7a1430","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#ff9db2","#ff5d84","#9b1c3e"],"pattern":{"kind":"dots","colors":["#ffffff"],"r":6,"size":30,"opacity":0.9}},"confetti":{"base":["#ffffff","#fbfaf7","#efece6","#c9c4bb"],"eye":"#2a2a35","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#ffffff","#fbfaf7","#c9c4bb"],"pattern":{"kind":"confetti","colors":["#ff5d8a","#3da9fc","#ffd23f","#2cb67d","#7f5af0"]}},"halftone":{"base":["#ffe6ee","#ffb3c7","#ff7aa0","#d6406c"],"eye":"#4a1428","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#ffe6ee","#ffb3c7","#d6406c"],"pattern":{"kind":"halftone","colors":["#ffffff"]}},"terrazzo":{"base":["#ffffff","#fbfaf7","#efece6","#c9c4bb"],"eye":"#2d2a26","rim":"#ffffff","shine":0.8,"shade":0.28,"antenna":["#ffffff","#fbfaf7","#c9c4bb"],"pattern":{"kind":"terrazzo","colors":["#e46a4f","#2e7d6b","#f2b33d","#3d5aa8","#9aa0a6"]}},"pixel":{"base":["#3a3a4a","#24242f","#16161d","#0a0a10"],"eye":"#ffffff","ring":"#16161a","rim":"#e8eef8","shine":0.5,"shade":0.55,"antenna":["#3a3a4a","#24242f","#0a0a10"],"pattern":{"kind":"pixel","colors":["#7f5af0","#2cb67d","#ff8906","#f25f4c","#3da9fc"]}},"clear-red-fade":{"base":["#ff3366","#ff1744","#e60039","#d9043d"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ff809f","shine":0,"shade":0,"antenna":["#ffccd8","#e17590","#f0759a"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":389,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#ff1f5a","spec":"#ffbe55","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.81,0.518,0.178,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#ff2e63","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#ff1744","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.11,"antennaHighlightY":0.24,"antennaLight":"#ffccd8","antennaMid":"#e17590","antennaDark":"#f0759a","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-orange-fade":{"base":["#ff822e","#ff6600","#eb5e00","#db5800"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffab73","shine":0,"shade":0,"antenna":["#ffe0cc","#f3bca0","#fec7a9"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":397,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#fe5016","spec":"#ffda0a","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.81,0.518,0.178,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#ff7214","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#ff6600","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.16,"antennaHighlightY":0.24,"antennaLight":"#ffe0cc","antennaMid":"#f3bca0","antennaDark":"#fec7a9","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-gold-fade":{"base":["#ffd22e","#ffc800","#ebb800","#dbac00"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ffe173","shine":0,"shade":0,"antenna":["#ffffff","#f5d584","#ffe59e"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":401,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#ffa200","spec":"#ff8800","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#ffcc14","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#ffc800","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.15,"antennaHighlightY":0.24,"antennaLight":"#ffffff","antennaMid":"#f5d584","antennaDark":"#ffe59e","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-emerald-fade":{"base":["#2ee699","#00c875","#00b065","#009957"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#80f2c2","shine":0,"shade":0,"antenna":["#ccf7e4","#6eddaf","#acfbd9"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":409,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#7cff26","spec":"#ffe96b","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#14d482","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#00b86b","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.15,"antennaHighlightY":0.24,"antennaLight":"#ccf7e4","antennaMid":"#6eddaf","antennaDark":"#acfbd9","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-aqua-fade":{"base":["#2eb7c9","#00a7bd","#009aae","#0090a3"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#73cfdb","shine":0,"shade":0,"antenna":["#ccf6fc","#63c6d6","#6cd8ea"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":419,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#01d5e4","spec":"#ff99e6","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#14aec2","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#00a7bd","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.14,"antennaHighlightY":0.24,"antennaLight":"#ccf6fc","antennaMid":"#63c6d6","antennaDark":"#6cd8ea","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-cobalt-fade":{"base":["#2e50ff","#002aff","#0027eb","#0024db"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#738aff","shine":0,"shade":0,"antenna":["#d4e3ff","#80a8ff","#9fbffe"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":421,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#00d9ff","spec":"#ffb066","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#143bff","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#002aff","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.2,"antennaHighlightY":0.24,"antennaLight":"#d4e3ff","antennaMid":"#80a8ff","antennaDark":"#9fbffe","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-violet-fade":{"base":["#822eff","#6600ff","#5e00eb","#5800db"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ab73ff","shine":0,"shade":0,"antenna":["#e6d6ff","#a57ce6","#d7bdff"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":431,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#e205ff","spec":"#ff9659","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#7214ff","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#6600ff","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.2,"antennaHighlightY":0.24,"antennaLight":"#e6d6ff","antennaMid":"#a57ce6","antennaDark":"#d7bdff","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-rose-fade":{"base":["#ff54e8","#ff2ee3","#eb2ad1","#db28c3"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#ff8cf0","shine":0,"shade":0,"antenna":["#ffd4ea","#e67ab0","#feb4da"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":433,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#ff14b8","spec":"#ffd066","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#ff3fe5","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#ff2ee3","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.2,"antennaHighlightY":0.24,"antennaLight":"#ffd4ea","antennaMid":"#e67ab0","antennaDark":"#feb4da","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-ice-fade":{"base":["#4979ae","#215c9c","#1e5590","#1c4f86"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#85a5c9","shine":0,"shade":0,"antenna":["#ebf5ff","#a0bddb","#adcdf0"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":439,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#2196c4","spec":"#ffd6f0","peak":"#ffffff"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#3369a4","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#215c9c","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.2,"antennaHighlightY":0.24,"antennaLight":"#ebf5ff","antennaMid":"#a0bddb","antennaDark":"#adcdf0","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9}},"clear-blackgold-fade":{"base":["#2e2e2e","#000000","#000000","#000000"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#ffffff","rim":"#737373","shine":0,"shade":0,"antenna":["#f7f7f7","#a1a1a1","#d1d1d1"],"pattern":{"kind":"aventurine-flakes","slim":"bucket","seed":389,"density":234,"sizeScale":1.5,"sizeSpread":0.6,"irregularity":0,"colors":{"base":"#825312","spec":"#dea145","peak":"#f7e7c5"}},"fixedTune":{"stopOpacities":[0.8,0.512,0.176,0],"depth":0,"faceGlow":0.48,"faceX":0.3,"faceY":0.04,"faceSize":0.72,"bandWidth":24,"bandLight":0.45,"bandOpacity":0.62,"bandMiddle":0.45,"lineOpacity":0.78,"lineInset":0.89,"lineWidth":2.2,"lineBlur":1.2,"lineAngle":225,"glintWidth":3.8,"glintLower":0.72,"glintInset":0.94,"glintBlur":0.7,"glintAngle":58,"glintDash":0,"rimColor":"#141414","rimWidth":1.8,"rimOpacity":0.55,"eyeTint":0,"eyeLitPart":1,"eyeRimColor":"#000000","eyeRimWidth":1.2,"eyeRimOpacity":0.24,"angle":90,"stopMid":0.42,"stopEdge":0.82,"depthStart":0.54,"bandBlur":4.5,"topGloss":0.88,"topReach":0.36,"topBlur":4.8,"eyeHighlightSize":22,"eyeHighlightSoft":0.96,"eyeHighlightX":-2,"eyeHighlightY":-8,"eyeHighlightFollow":10,"eyeSparkSize":3,"eyeSparkX":7,"eyeSparkY":8,"antennaHighlight":0.92,"antennaHighlightSize":0.11,"antennaHighlightY":0.24,"antennaLight":"#f7f7f7","antennaMid":"#a1a1a1","antennaDark":"#d1d1d1","antennaRimOpacity":0,"shadowDistance":5,"shadowBlur":1.9,"antennaOpacity":1}}};

// Retro terminal (series 19): a dark screen in the phosphor's own tint, eyes in
// the phosphor colour with a bloom that stays inside the screen, scanlines over
// the whole head, and on the grille versions faint vertical lines as well.
// Settings tuned by the user in the crt-skin prototype (2026-12-05).
const CRT_BASE = Object.freeze({ gap: 7.5, lineDark: .71, lineRatio: .53, glow: 1.05, glowSize: 1, screenLight: .22, vignette: 1, glass: .1 });
const CRT_PHOSPHORS = { green: ['#3dff77', '#041208'], amber: ['#ffb020', '#150d03'], cyan: ['#5cf3ff', '#03121a'], white: ['#e6f0ff', '#0a0c10'] };
for (const [name, [eye, screen]] of Object.entries(CRT_PHOSPHORS)) {
  for (const grille of [false, true]) {
    SKINS[`crt-${name}${grille ? '-grille' : ''}`] = {
      base: [screen, screen, screen, screen], eye, rim: eye, shine: 0, shade: 0, plain: true,
      // The antenna is the screen's own black, like the head.
      antenna: [screen, screen, screen], crt: { grille },
    };
  }
}
// Oscilloscope series (20, 2001–2008): the "phosphor-scope" skin the user brought
// from another AI (acrylic screen, green glow under the eyes; its grid left out),
// with the terminal scanlines and the user's tune (2026-12-05). Amber and cyan take the green's lightness
// and saturation at their own hue; white is a cool grey with its own eye and glow.
{
  const scope = {"base":["#265942","#103323","#071c12","#030d08"],"sheen":"slab","acrylic":true,"faithful":true,"plain":true,"eye":"#9effca","rim":"#8affc4","shine":0,"shade":0,"antenna":["#265942","#071c12","#030d08"],"fixedTune":{"depth":0.72,"faceGlow":0.18,"faceX":0.32,"faceY":0.05,"faceSize":0.7,"bandWidth":20,"bandLight":0.24,"bandOpacity":0.44,"bandMiddle":0.22,"lineOpacity":0.4,"lineInset":0.905,"lineWidth":1.6,"lineBlur":1.6,"lineAngle":218,"glintWidth":3,"glintUpper":0.82,"glintLower":0.38,"glintInset":0.948,"glintBlur":0.8,"glintAngle":48,"glintDash":0,"eyeColor":"#9effca","eyeTint":0.14,"eyeLitPart":0.68,"eyeRimWidth":0,"shadowDistance":0,"shadowSpread":1.8,"shadowBlur":6.5,"shadowOpacity":0.88,"shadowColor":"#00e676","shadowFollow":false,"gradient":"radial","centerX":0.34,"centerY":0.16,"radius":0.9,"stopMid":0.35,"stopEdge":0.8,"depthStart":0.5,"bandBlur":4.5,"topGloss":0.64,"topReach":0.34,"topBlur":4.5,"sideThickness":0,"eyeHighlight":0.42,"eyeHighlightSize":10,"eyeHighlightSoft":0.9,"eyeHighlightX":-4,"eyeHighlightY":-6,"eyeHighlightFollow":4,"eyeSpark":0,"antennaHighlight":0.9,"antennaHighlightSize":0.22,"antennaLight":"#265942","antennaMid":"#071c12","antennaDark":"#030d08"}};
  const lit = '#9effb6';
  const tune = { ...scope.fixedTune, colors: scope.base.map(c => mixHex(c, '#000000', .23)), eyeColor: lit,
    shadowOpacity: .65, eyeHighlight: 0, topGloss: .52 };
  // The glow is the terminal bloom, not the original's green shadow: the bloom
  // lies over the lined eyes and fills their dark gaps with light, the way a
  // scanned phosphor screen glows; the shadow sat under the eyes and left the
  // lines looking like blinds in front of them.
  const crt = { glassOver: true, eyeShadow: false,
    tune: { gap: 8, lineDark: .62, lineRatio: .5, glow: 1.05, glowSize: 2.5, screenLight: .5, vignette: .91, glass: 0 } };
  const recolor = {
    green: { paint: c => c },
    amber: { paint: c => atHue(c, 38) },
    cyan: { paint: c => atHue(c, 188) },
    white: { paint: c => atHue(c, 215, .16), eye: '#eaf2ff', glow: '#a8c6ff' },
  };
  for (const [name, { paint, eye = paint(lit), glow = paint(scope.fixedTune.shadowColor) }] of Object.entries(recolor)) {
    for (const grille of [false, true]) {
      SKINS[`crt-scope${name === 'green' ? '' : '-' + name}${grille ? '-grille' : ''}`] = {
        ...scope, base: scope.base.map(paint), eye, rim: paint(scope.rim), antenna: scope.antenna.map(paint),
        crt: { ...crt, grille },
        fixedTune: { ...tune, colors: tune.colors.map(paint), eyeColor: eye, shadowColor: glow,
          antennaLight: paint(tune.antennaLight), antennaMid: paint(tune.antennaMid), antennaDark: paint(tune.antennaDark) },
      };
    }
  }
}
// A colour at another hue, keeping its lightness (and its saturation, times sat).
function atHue(hex, hue, sat = 1) {
  const [r, g, b] = [0, 1, 2].map(i => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1)) * sat;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((hue / 60) % 2 - 1)), m = l - c / 2;
  const [R, G, B] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(v => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0')).join('');
}
// Pets and fruit (series 21–24).
Object.assign(SKINS, FRUIT_PET_LOOKS);
Object.assign(SKINS, HARDWARE_LOOKS);
const SHEENS = Object.freeze({
  gloss: { top: .78, reach: .36, bottom: .3 },
  slab: { top: .26, reach: .3, bottom: 0, slab: true },
});


// Settings for the faithful acrylic. Each skin overrides them with its fixedTune.
const ACRYLIC_DEFAULTS = Object.freeze({
  colors: null,          // [top, middle, edge, shadow] to override the skin's own colours
  vertical: false,       // colour runs top to bottom instead of corner to corner
  depth: 0.8,              // darkening toward the edge
  faceGlow: 0.67,         // soft light on the face
  faceX: 0.25, faceY: 0.03, faceSize: 0.66,
  bandWidth: 20,         // width of the bevel band along the edge
  bandLight: 0,        // how much lighter the bevel is than the colour
  bandOpacity: 1,       // bevel strength at the top and bottom
  bandMiddle: 0.98,       // bevel strength along the sides
  edgeBlur: 0.6,          // softness of the bevel and glints
  lineOpacity: 0.41,        // inner bevel line
  glintWidth: 12,       // white glint lines
  glintUpper: 1,       // glint on the upper right
  glintLower: 0.21,        // glint along the bottom
  eyeTint: 0.37,           // colour picked up by the eyes' shaded side
  eyeSoftness: 0,       // blur of the eyes seen through the acrylic
  shadowDistance: 6,
  shadowBlur: 0.6,
  shadowOpacity: 0.8,
  shadowDarkness: 0.25,   // 0 = middle colour, 1 = the shadow colour
  // Finer controls, applied by applyAcrylicTuning() after the skin is painted.
  gradient: 'linear',      // 'auto' keeps the skin's own; 'radial' or 'linear'
  angle: 80,             // linear direction in degrees, 90 = top to bottom
  centerX: 0.75, centerY: 0.46, radius: 1.11,
  stopMid: 0.71, stopEdge: 0.96,
  // Opacity at the four colour stops (null = solid), all scaled by baseOpacity.
  stopOpacities: null, baseOpacity: 1,
  depthStart: 0.59,       // where the edge darkening begins, 0..1 from the middle
  bandColor: '',         // bevel colour; empty = a lighter version of the top colour
  bandBlur: 6.2,
  lineInset: 0.855, lineWidth: 4.4, lineBlur: 0, lineAngle: 250, lineOffsetX: 0, lineOffsetY: 0,
  // Five colour stops along the inner line; an empty colour is a light tint of
  // the skin, never a dark one.
  line1Pos: 0.64, line1Color: '#ffffff', line1Opacity: 0.29,
  line2Pos: 0.36, line2Color: '', line2Opacity: 0,
  line3Pos: 0.43, line3Color: '', line3Opacity: 0.67,
  line4Pos: 0.51, line4Color: '', line4Opacity: 0.95,
  line5Pos: 0.68, line5Color: '', line5Opacity: 0,
  lineFollow: false,     // turn the line's bright end toward the light
  glintInset: 0.82, glintBlur: 0, glintColor: '#ffffff', glintAngle: 40, glintFollow: 0,
  glintOffsetX: 0, glintOffsetY: 0, glintDash: 30.5, glintGap: 14.5,
  upperStart: 0, upperEnd: 0.19, lowerStart: 0.81, lowerEnd: 1,
  glintMiddle: 0, middleStart: 1, middleEnd: 0.02,
  rimOpacity: 0, rimWidth: 0, rimColor: '#ffffff',
  topGloss: 0, topReach: 0.32, topBlur: 3.4,
  // sideTone: positive lightens the side wall, negative darkens it.
  sideThickness: 0, sideTone: 0.45, sideOpacity: 0.75, sideColor: '',
  // sideLineTone: 1 = white, 0 = the skin colour, -1 = the darkest tone.
  sideLine: 0.85, sideLineTone: 1, sideLineColor: '', sideLineWidth: 2.4,
  // The edge line is a copy of the head outline: scale and move it freely,
  // choose where along the edge it shows, and fade its ends.
  sideLineScaleX: 1, sideLineScaleY: 1, sideLineX: 0, sideLineY: 0,
  sideLineFrom: .7, sideLineTo: 1, sideLineFade: .12, sideLineSideFade: 0,
  sideLineBlur: 0, sideLineDash: 0, sideLineGap: 0, sideLineCap: 'round',
  eyeColor: '#ffffff', eyeOpacity: 1, eyeLitPart: 0.34, eyeRimWidth: 0, eyeRimOpacity: 1, eyeRimColor: '#ffffff',
  shadowColor: '', shadowSpread: 0.3, shadowFollow: true, shadowAngle: 135,
  // Antenna sphere.
  antennaLight: '', antennaMid: '', antennaDark: '',   // empty = from the skin colours
  antennaHighlight: .9, antennaHighlightSize: .22,     // white spot on the sphere
  antennaHighlightX: .3, antennaHighlightY: .25, antennaFollow: true,
  antennaOpacity: 1, antennaSize: 1,
  antennaRimColor: '#ffffff', antennaRimWidth: 0, antennaRimOpacity: .6,
  // Highlight on the eyes, in each eye's own units (the eye is about 54 wide).
  // Eyes stay plain unless a look adds its own highlight.
  eyeHighlight: 0, eyeHighlightSize: 7, eyeHighlightSoft: .75,
  eyeHighlightX: -9, eyeHighlightY: -10, eyeHighlightFollow: 6,
  eyeSpark: 0, eyeSparkSize: 3.5, eyeSparkX: 8, eyeSparkY: 9,
});
function tunedAcrylic(look, own) {
  // An avatar with its own tuning is fixed: the page-wide config (the tuner's
  // live sliders) never reaches it, so editing one look leaves the others alone.
  const tune = { ...ACRYLIC_DEFAULTS, ...own };
  const base = Array.isArray(tune.colors) && tune.colors.length === 4 ? tune.colors : look.base;
  return { ...look, base, antenna: [base[0], base[1], base[3]], linear: tune.vertical ? 'vertical' : look.linear, shade: tune.depth, tune };
}

// Applies the fine acrylic controls on top of the painted skin.
function applyAcrylicTuning(skin, look) {
  const t = look.tune, base = look.base, p = skin.sheenParts, defs = skin.defs;
  const white = '#ffffff';
  const replace = (id, tag, attrs, stops) => {
    defs.querySelector(`#${id}`)?.remove();
    return gradient(defs, tag, id, attrs, stops.sort((a, b) => a[0] - b[0]).map(([o, c, a]) => [Math.min(1, Math.max(0, o)), c, a]));
  };
  // Layers and filters that would not change the picture are left out, so a
  // look only pays for what it actually uses.
  const softly = (node, id, std) => {
    defs.querySelector(`#${id}`)?.remove();
    if (!(std > 0)) { node.removeAttribute('filter'); return; }
    defs.insertAdjacentHTML('beforeend', `<filter id="${id}" filterUnits="userSpaceOnUse" x="-30" y="-30" width="300" height="300"><feGaussianBlur stdDeviation="${std}"/></filter>`);
    node.setAttribute('filter', `url(#${id})`);
  };
  const show = (node, on) => { node.style.display = on ? '' : 'none'; };
  const inset = k => `translate(${120 * (1 - k)} ${120 * (1 - k)}) scale(${k}) ${skin.headTransform}`;

  // Body colour.
  if (t.gradient !== 'auto') {
    const alpha = i => (Array.isArray(t.stopOpacities) ? t.stopOpacities[i] ?? 1 : 1) * t.baseOpacity;
    const stops = [[0, base[0], alpha(0)], [t.stopMid, base[1], alpha(1)], [t.stopEdge, base[2], alpha(2)], [1, base[2], alpha(3)]];
    if (t.gradient === 'linear') {
      const a = t.angle * Math.PI / 180, dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
      skin.parts.base = replace('skin-base', 'linearGradient', { x1: .5 - dx, y1: .5 - dy, x2: .5 + dx, y2: .5 + dy }, stops);
    } else {
      skin.parts.base = replace('skin-base', 'radialGradient', { cx: t.centerX, cy: t.centerY, r: t.radius }, stops);
    }
    skin.tunedBase = true;
  }
  skin.parts.volume = replace('skin-volume', 'radialGradient', { cx: '.43', cy: '.30', r: '.76' },
    [[0, base[3], 0], [t.depthStart, base[3], 0], [1, base[3], t.depth]]);
  show(skin.layers.children[1], t.depth > 0);
  show(p.face, t.faceGlow > 0);
  // A following glint also drags the face glow a little toward the light.
  skin.faceGradient = defs.querySelector('#skin-sheen-face');
  skin.faceOrigin = { x: t.faceX, y: t.faceY };

  // Bevel band.
  const [band, line, glint] = p.bevel.children;
  const bandColor = t.bandColor || mixHex(base[0], white, t.bandLight);
  const bandTop = t.bandColor || mixHex(base[0], white, Math.min(1, t.bandLight * 2));
  replace('skin-sheen-band', 'linearGradient', { x1: '0', y1: '0', x2: '0', y2: '1' },
    [[0, bandTop, t.bandOpacity * 1.2], [.06, bandColor, t.bandOpacity], [.5, bandColor, t.bandMiddle], [.94, bandColor, t.bandOpacity], [1, bandTop, t.bandOpacity * 1.3]]);
  p.bevel.removeAttribute('filter');
  band.setAttribute('stroke-width', String(t.bandWidth));
  softly(band, 'skin-band-blur', t.bandBlur);
  show(band, t.bandWidth > 0 && (t.bandOpacity > 0 || t.bandMiddle > 0));

  // Inner bevel line.
  // A gradient axis through the middle of the head at the given angle; k keeps
  // 135 degrees running exactly from the top-right corner to the bottom-left.
  const axis = degrees => {
    const a = degrees * Math.PI / 180, k = Math.SQRT1_2;
    return { x1: .5 - Math.cos(a) * k, y1: .5 - Math.sin(a) * k, x2: .5 + Math.cos(a) * k, y2: .5 + Math.sin(a) * k };
  };
  const tint = mixHex(base[0], white, .5);
  skin.lineGradient = replace('skin-sheen-line', 'linearGradient', axis(t.lineAngle),
    [1, 2, 3, 4, 5].map(i => [t[`line${i}Pos`], t[`line${i}Color`] || tint, t[`line${i}Opacity`]]));
  skin.lineFollow = t.lineFollow;
  line.style.display = t.lineOpacity > 0 ? '' : 'none';
  line.setAttribute('transform', `translate(${t.lineOffsetX} ${t.lineOffsetY}) ${inset(t.lineInset)}`);
  line.setAttribute('stroke-width', String(t.lineWidth));
  line.setAttribute('opacity', String(t.lineOpacity));
  softly(line, 'skin-line-blur', t.lineBlur);
  if (t.lineWidth <= 0 || [1, 2, 3, 4, 5].every(i => !(t[`line${i}Opacity`] > 0))) show(line, false);

  // White glints: one stretch on the upper right, one along the bottom.
  // Up to three stretches of glint along the gradient axis: upper, middle, lower.
  const g = t.glintColor;
  const stretch = (start, end, bright) => bright > 0 && end > start
    ? [[start, g, 0], [Math.min(end, start + .06), g, bright], [Math.max(start + .06, end - .06), g, bright * .9], [end, g, 0]]
    : [];
  skin.glintAngle = t.glintAngle;
  skin.glintGradient = replace('skin-sheen-glint', 'linearGradient', axis(t.glintAngle), [
    [0, g, 0], ...stretch(t.upperStart, t.upperEnd, t.glintUpper), ...stretch(t.middleStart, t.middleEnd, t.glintMiddle),
    ...stretch(t.lowerStart, t.lowerEnd, t.glintLower), [1, g, 0],
  ]);
  skin.glintTransform = `translate(${t.glintOffsetX} ${t.glintOffsetY}) ${inset(t.glintInset)}`;
  skin.glintFollow = t.glintFollow;
  glint.setAttribute('transform', skin.glintTransform);
  glint.setAttribute('stroke-width', String(t.glintWidth));
  softly(glint, 'skin-glint-blur', t.glintBlur);
  show(glint, t.glintWidth > 0 && (t.glintUpper > 0 || t.glintMiddle > 0 || t.glintLower > 0));
  if (t.glintDash > 0) glint.setAttribute('stroke-dasharray', `${t.glintDash} ${t.glintGap}`);
  else glint.removeAttribute('stroke-dasharray');

  // Outer rim line.
  const rim = skin.layers.children[3];
  rim.style.display = t.rimOpacity > 0 ? '' : 'none';
  rim.setAttribute('stroke', t.rimColor);
  rim.setAttribute('stroke-width', String(t.rimWidth));
  rim.setAttribute('opacity', String(t.rimOpacity));

  // Gloss band across the top.
  p.top.style.display = t.topGloss > 0 ? '' : 'none';
  replace('skin-sheen-top', 'linearGradient', { x1: '0', y1: '0', x2: '0', y2: '1' },
    [[0, white, t.topGloss], [t.topReach * .5, white, t.topGloss * .45], [t.topReach, white, 0], [1, white, 0]]);
  softly(p.top, 'skin-top-blur', t.topBlur);

  // Side wall along the bottom.
  p.side.style.display = t.sideThickness > 0 ? '' : 'none';
  const lifted = `translate(0 ${-t.sideThickness}) ${skin.headTransform}`;
  skin.sideMaskShape.setAttribute('transform', lifted);
  // Scale the line about the head centre, then move it.
  const sx = t.sideLineScaleX, sy = t.sideLineScaleY;
  skin.sideLine.setAttribute('transform', `translate(${t.sideLineX} ${t.sideLineY - t.sideThickness}) translate(${120 * (1 - sx)} ${120 * (1 - sy)}) scale(${sx} ${sy}) ${skin.headTransform}`);
  skin.sideLine.setAttribute('stroke-width', String(t.sideLineWidth / Math.sqrt(sx * sy)));
  skin.sideLine.setAttribute('stroke-linecap', t.sideLineCap);
  if (t.sideLineDash > 0) skin.sideLine.setAttribute('stroke-dasharray', `${t.sideLineDash} ${t.sideLineGap}`);
  else skin.sideLine.removeAttribute('stroke-dasharray');
  softly(skin.sideLine, 'skin-sideline-blur', t.sideLineBlur);
  show(skin.sideLine, t.sideLine > 0 && t.sideLineWidth > 0);
  const black = '#000000';
  // Older saved looks used sideLight (always lighter).
  const tone = t.sideTone ?? t.sideLight ?? .45;
  const shade = (color, k) => tone >= 0 ? mixHex(color, white, tone * k) : mixHex(color, black, -tone * k);
  const wall = t.sideColor ? [t.sideColor, t.sideColor, t.sideColor] : [shade(base[0], 1), shade(base[2], 1), shade(base[3], .8)];
  replace('skin-side-fill', 'linearGradient', { x1: '0', y1: '0', x2: '1', y2: '0' },
    [[0, wall[0], t.sideOpacity], [.5, wall[1], t.sideOpacity * .93], [1, wall[2], Math.min(1, t.sideOpacity * 1.07)]]);
  const lt = t.sideLineTone;
  const lineColor = t.sideLineColor || (lt >= 0 ? mixHex(base[1], white, lt) : mixHex(base[1], mixHex(base[3], black, .4), -lt));
  // Vertical range: visible from sideLineFrom to sideLineTo (0 = top, 1 = bottom),
  // fading in over sideLineFade.
  const from = Math.min(t.sideLineFrom, t.sideLineTo), to = Math.max(t.sideLineFrom, t.sideLineTo);
  const fade = Math.min(t.sideLineFade, (to - from) / 2);
  replace('skin-side-line', 'linearGradient', { x1: '0', y1: '0', x2: '0', y2: '1' },
    [[0, lineColor, 0], [from, lineColor, 0], [from + fade, lineColor, t.sideLine], [to - fade, lineColor, t.sideLine], [to, lineColor, 0], [1, lineColor, 0]]);
  // Fade toward the left and right sides with a mask.
  defs.querySelector('#skin-sideline-mask')?.remove();
  defs.querySelector('#skin-sideline-mask-grad')?.remove();
  skin.sideLine.removeAttribute('mask');

  // Eyes.
  skin.parts.eyeGlass = replace('skin-eye-glass', 'linearGradient', { x1: '1', y1: '0', x2: '0', y2: '1' },
    [[0, t.eyeColor], [t.eyeLitPart, t.eyeColor], [1, mixHex(t.eyeColor, base[1], t.eyeTint)]]);
  skin.style.textContent += `
    #leftBase,#rightBase,#leftInputBase,#rightInputBase{fill-opacity:${t.eyeOpacity};${t.eyeRimWidth > 0 ? `stroke:${t.eyeRimColor};stroke-opacity:${t.eyeRimOpacity};stroke-width:${t.eyeRimWidth}px;` : ''}}`;
  skin.eyePaint.opacity = t.eyeOpacity;
  skin.eyePaint.outline = t.eyeRimWidth > 0 ? { color: t.eyeRimColor, width: t.eyeRimWidth, opacity: t.eyeRimOpacity } : null;

  // Eye shadow.
  defs.querySelector('#skin-eye-sink')?.remove();
  const shadowColor = t.shadowColor || mixHex(base[2], base[3], t.shadowDarkness);
  defs.insertAdjacentHTML('beforeend', `<filter id="skin-eye-sink" filterUnits="userSpaceOnUse" x="-90" y="-90" width="180" height="180">`
    + `<feMorphology in="SourceAlpha" operator="dilate" radius="${t.shadowSpread}" result="m"/>`
    + `<feOffset id="skin-eye-sink-offset" in="m" dx="0" dy="0" result="o"/><feGaussianBlur in="o" stdDeviation="${t.shadowBlur}" result="b"/>`
    + `<feFlood flood-color="${shadowColor}" flood-opacity="${t.shadowOpacity}"/><feComposite in2="b" operator="in" result="s"/>`
    + `<feGaussianBlur in="SourceGraphic" stdDeviation="${t.eyeSoftness}" result="g"/><feMerge><feMergeNode in="s"/><feMergeNode in="g"/></feMerge></filter>`);
  skin.parts.eyeSink = defs.querySelector('#skin-eye-sink-offset');
  skin.fixedShadowAngle = t.shadowFollow ? null : t.shadowAngle;
  skin.shadowDistance = t.shadowDistance;

  // Eye highlight and a smaller spark, both drifting toward the light.
  const showHighlight = t.eyeHighlight > 0 || t.eyeSpark > 0;
  for (const layer of skin.eyeHighlights) layer.style.display = showHighlight ? '' : 'none';
  if (showHighlight) {
    const highlight = replace('skin-eye-hl', 'radialGradient', { gradientUnits: 'userSpaceOnUse', cx: t.eyeHighlightX, cy: t.eyeHighlightY, r: t.eyeHighlightSize },
      [[0, white, t.eyeHighlight], [t.eyeHighlightSoft, white, t.eyeHighlight], [1, white, 0]]);
    const spark = replace('skin-eye-spark', 'radialGradient', { gradientUnits: 'userSpaceOnUse', cx: t.eyeSparkX, cy: t.eyeSparkY, r: t.eyeSparkSize },
      [[0, white, t.eyeSpark], [.4, white, t.eyeSpark], [1, white, 0]]);
    skin.eyeHighlight = { highlight, spark, t };
  }

  // Antenna sphere.
  const sphere = [t.antennaLight || base[0], t.antennaMid || base[1], t.antennaDark || base[3]];
  skin.parts.antenna = replace('skin-antenna', 'radialGradient', { cx: t.antennaHighlightX, cy: t.antennaHighlightY, r: '.85' },
    // No highlight (a matte antenna): the centre takes the lit colour, never a see-through spot.
    [t.antennaHighlight > 0 ? [0, white, t.antennaHighlight] : [0, sphere[0], 1], [t.antennaHighlightSize * .5, mixHex(sphere[0], white, t.antennaHighlight * .6), 1], [t.antennaHighlightSize, sphere[0], 1], [.5, sphere[1], 1], [1, sphere[2], 1]]);
  skin.antennaFixed = !t.antennaFollow;
  skin.style.textContent += `
    #antennaDot{fill:url(#skin-antenna);fill-opacity:${t.antennaOpacity};${t.antennaRimWidth > 0 ? `stroke:${t.antennaRimColor};stroke-width:${t.antennaRimWidth}px;stroke-opacity:${t.antennaRimOpacity};` : 'stroke:none;'}${t.antennaSize !== 1 ? `transform-box:fill-box;transform-origin:center;scale:${t.antennaSize};` : ''}}`;
}

// Mixes two #rrggbb colours; t = 0 keeps the first.
function mixHex(a, b, t) {
  const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map(i => Math.round(channel(a, i) * (1 - t) + channel(b, i) * t).toString(16).padStart(2, '0')).join('');
}
function saturation(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(...c), min = Math.min(...c);
  return max === 0 ? 0 : (max - min) / max;
}
const REST_LIGHT = Object.freeze({ x: -0.5, y: -0.5 });

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function svg(tag, attributes = {}, parent) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  parent?.append(element);
  return element;
}

function gradient(parent, tag, id, attributes, stops) {
  const element = svg(tag, { id, ...attributes }, parent);
  for (const [offset, color, opacity = 1] of stops) {
    svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, element);
  }
  return element;
}

function build(instance) {
  const root = instance.shadowRoot;
  const head = root?.getElementById('head');
  const drag = root?.getElementById('dragMotion');
  if (!head || !drag) return null;
  maskEyelids(instance);

  const defs = svg('g', { id: 'skinDefs' });
  root.querySelector('defs').append(defs);
  const layers = svg('g', { 'pointer-events': 'none', 'aria-hidden': 'true' });
  const shape = { href: '#headShape', transform: head.getAttribute('transform') };
  // A printed pattern sits on the base paint, under the shine and shading.
  const pattern = svg('use', { ...shape, fill: 'url(#skin-pattern)', 'pointer-events': 'none' });
  head.after(pattern, layers);
  for (const paint of ['shine', 'volume', 'edge']) svg('use', { ...shape, fill: `url(#skin-${paint})` }, layers);
  svg('use', { ...shape, fill: 'none', stroke: 'url(#skin-rim)', 'stroke-width': 1.25 }, layers);
  // Balls get extra round shading: darker toward the edge and a small hot spot.
  const ball = svg('g', {}, layers);
  for (const paint of ['ball-shade', 'ball-hot']) svg('use', { ...shape, fill: `url(#skin-${paint})` }, ball);
  // Glossy sheen: copies of the head outline drawn a little inside it, faded so
  // only a band under the top edge and a faint one above the bottom remain. They
  // are the head's own shape, so they bend with every squeeze and drag.
  const sheen = svg('g', { 'clip-path': 'url(#headClip)' }, layers);
  const inset = scale => `translate(${120 * (1 - scale)} ${120 * (1 - scale)}) scale(${scale}) ${shape.transform}`;
  const glow = svg('use', { href: '#headShape', transform: shape.transform, fill: 'url(#skin-sheen-glow)' }, sheen);
  const face = svg('use', { href: '#headShape', transform: shape.transform, fill: 'url(#skin-sheen-face)' }, sheen);
  // Slab bevel: a light band just inside the edge, a bevel line, and glints.
  const bevel = svg('g', {}, sheen);
  svg('use', { href: '#headShape', transform: shape.transform, fill: 'none', stroke: 'url(#skin-sheen-band)', 'stroke-width': 26 }, bevel);
  const bevelLine = svg('use', { href: '#headShape', transform: inset(.865), fill: 'none', stroke: 'url(#skin-sheen-line)', 'stroke-width': 1.6 }, bevel);
  svg('use', { href: '#headShape', transform: inset(.955), fill: 'none', stroke: 'url(#skin-sheen-glint)', 'stroke-width': 3.2, 'stroke-linecap': 'round' }, bevel);
  // Side wall of a thick slab: the strip between the head outline and the same
  // outline lifted a little, so its upper edge follows the curve of the face.
  const lifted = `translate(0 -13) ${shape.transform}`;
  const sideMask = svg('mask', { id: 'skin-side-mask', maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: -20, y: -20, width: 280, height: 280 }, root.querySelector('defs'));
  svg('rect', { x: -20, y: -20, width: 280, height: 280, fill: '#fff' }, sideMask);
  const sideMaskShape = svg('use', { href: '#headShape', transform: lifted, fill: '#000' }, sideMask);
  const side = svg('g', {}, sheen);
  svg('use', { href: '#headShape', transform: shape.transform, fill: 'url(#skin-side-fill)', mask: 'url(#skin-side-mask)' }, side);
  const sideLine = svg('use', { href: '#headShape', transform: lifted, fill: 'none', stroke: 'url(#skin-side-line)', 'stroke-width': 2.4 }, side);
  // The reflections drift with the light inside the head's clip.
  const moving = svg('g', {}, sheen);
  const sheenParts = {
    glow,
    face,
    bevel,
    bevelLine,
    side,
    moving,
    top: svg('use', { href: '#headShape', transform: inset(.9), fill: 'url(#skin-sheen-top)' }, moving),
    bottom: svg('use', { href: '#headShape', transform: inset(.93), fill: 'url(#skin-sheen-bottom)' }, moving),
  };

  const style = document.createElement('style');
  root.append(style);

  // The sink shadow goes on the whole eye group, outside the eyelid mask, so
  // the lids never cut it off.
  const eyeGroups = ['left', 'right'].map(side => root.getElementById(`${side}Eye`)).filter(Boolean);
  // Eye highlights: a highlight layer cut to each eye's own shape, so it follows
  // blinks and expressions and the eyelids still close over it.
  const eyeHighlights = ['left', 'right'].map(side => {
    const paint = root.querySelector(`[mask="url(#skin-${side}-lids)"]`);
    const mask = svg('mask', { id: `skin-${side}-eye-shape`, maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: -90, y: -90, width: 180, height: 180, style: 'mask-type:alpha' }, root.querySelector('defs'));
    svg('use', { href: `#${side}Base` }, mask);
    const layer = svg('g', { mask: `url(#skin-${side}-eye-shape)`, 'pointer-events': 'none' }, paint);
    svg('rect', { x: -90, y: -90, width: 180, height: 180, fill: 'url(#skin-eye-hl)' }, layer);
    svg('rect', { x: -90, y: -90, width: 180, height: 180, fill: 'url(#skin-eye-spark)' }, layer);
    layer.style.display = 'none';
    return layer;
  });
  // Tuned looks restyle these shared layers; every paint starts from this state.
  const pristine = [pattern, layers, sideMask, ...eyeHighlights].flatMap(node => [node, ...node.querySelectorAll('*')])
    .map(node => [node, [...node.attributes].map(({ name, value }) => [name, value])]);
  return { instance, defs, layers, pattern, ball, sheen, sheenParts, sideMaskShape, sideLine, headTransform: shape.transform, eyeGroups, eyeHighlights, style, pristine, name: null, parts: null, light: { ...REST_LIGHT }, shown: {}, nodes: {}, offsets: {} };
}

// The terminal layers lie over the eyes, so the scanlines run through them too.
// They are built on first use and only shown while a terminal skin is on.
function crtLayers(skin) {
  if (skin.crt) return skin.crt;
  const head = skin.instance._head;
  const over = svg('g', { 'clip-path': 'url(#headClip)', 'pointer-events': 'none', 'aria-hidden': 'true' }, head.parentNode);
  const shape = fill => svg('use', { href: '#headShape', transform: skin.headTransform, fill }, over);
  // Faint phosphor light in the middle of the screen; over the eyes, since the
  // eyelids would hide it in blocks underneath.
  shape('url(#skin-crt-light)').style.mixBlendMode = 'screen';
  svg('rect', { x: -10, y: -10, width: 260, height: 260, fill: 'url(#skin-crt-lines)' }, over);
  const grille = svg('rect', { x: -10, y: -10, width: 260, height: 260, fill: 'url(#skin-crt-grille)' }, over);
  shape('url(#skin-crt-vignette)');
  shape('url(#skin-crt-glass)');
  over.style.display = 'none';
  // The bloom is made from the finished eyes (lids included) in one group, so a
  // lid never cuts it off with a straight edge.
  // The 3D view lifts each eye onto its own plate, away from the screen's lines,
  // so there the eyes are filled with a lined paint of their own (marked here,
  // applied only by the 3D view; the flat view's screen lines cross the eyes).
  // A paint, not a masked layer: a mask drawn on a 3D plate can come out a
  // little smaller than the eye and leave a bright unlined ring.
  const eyeFills = ['left', 'right'].flatMap(side => [`${side}Base`, `${side}InputBase`]).map(id => skin.instance.shadowRoot.getElementById(id)).filter(Boolean);
  skin.crt = { over, grille, eyeFills, eyes: skin.eyeGroups[0]?.parentElement, on: false, size: 0, watch: null };
  return skin.crt;
}

// Scanlines thinner than about 2.4 screen pixels shimmer, so small avatars get
// fewer, thicker lines.
function crtLines(skin) {
  const crt = skin.crt, CRT = crt.tune || CRT_BASE;
  const size = skin.instance.getBoundingClientRect().width || 112;
  crt.size = size;
  const unit = size / 240;
  const gap = Math.max(CRT.gap, 2.4 / unit);
  const dark = Math.max(gap * CRT.lineRatio, 1 / unit);
  const column = gap * .66, line = Math.max(column * .3, .7 / unit);
  skin.defs.querySelector('#skin-crt-lines')?.remove();
  skin.defs.querySelector('#skin-crt-grille')?.remove();
  skin.defs.querySelector('#skin-crt-eyefill')?.remove();
  // One tile holds both: a lines period tall and, with the grille, a column wide.
  const tileW = crt.grilleOn ? column : 240;
  const eyeTile = `<rect width="${tileW.toFixed(3)}" height="${gap.toFixed(3)}" fill="${crt.eye}"/><rect width="${tileW.toFixed(3)}" height="${dark.toFixed(3)}" fill="#000" opacity="${CRT.lineDark}"/>`
    + (crt.grilleOn ? `<rect width="${line.toFixed(3)}" height="${gap.toFixed(3)}" fill="#000" opacity="${(CRT.lineDark * .45).toFixed(3)}"/>` : '');
  skin.defs.insertAdjacentHTML('beforeend',
    `<pattern id="skin-crt-lines" patternUnits="userSpaceOnUse" width="240" height="${gap.toFixed(3)}"><rect width="240" height="${dark.toFixed(3)}" fill="#000" opacity="${CRT.lineDark}"/></pattern>`
    + `<pattern id="skin-crt-grille" patternUnits="userSpaceOnUse" width="${column.toFixed(3)}" height="240"><rect width="${line.toFixed(3)}" height="240" fill="#000" opacity="${(CRT.lineDark * .45).toFixed(3)}"/></pattern>`
    + `<pattern id="skin-crt-eyefill" patternUnits="userSpaceOnUse" width="${tileW.toFixed(3)}" height="${gap.toFixed(3)}">${eyeTile}</pattern>`);
}

function paintCrt(skin, look) {
  const crt = crtLayers(skin);
  const CRT = { ...CRT_BASE, ...look.crt.tune };
  crt.tune = CRT;
  crt.eye = look.eye;
  crt.grilleOn = !!look.crt.grille;
  const eye = look.eye, b = CRT.glowSize;
  skin.defs.insertAdjacentHTML('beforeend', `
    <radialGradient id="skin-crt-light" cx=".5" cy=".55" r=".55"><stop offset="0" stop-color="${eye}" stop-opacity="${CRT.screenLight}"/><stop offset=".6" stop-color="${eye}" stop-opacity="${(CRT.screenLight * .35).toFixed(3)}"/><stop offset="1" stop-color="${eye}" stop-opacity="0"/></radialGradient>
    <radialGradient id="skin-crt-vignette" cx=".5" cy=".52" r=".62"><stop offset="0" stop-opacity="0"/><stop offset=".62" stop-opacity="0"/><stop offset=".9" stop-opacity="${CRT.vignette * .55}"/><stop offset="1" stop-opacity="${CRT.vignette}"/></radialGradient>
    <radialGradient id="skin-crt-glass" cx=".3" cy=".16" r=".55" gradientTransform="translate(.3 .16) scale(1 .62) rotate(-18) translate(-.3 -.16)"><stop offset="0" stop-color="#fff" stop-opacity="${CRT.glass}"/><stop offset=".55" stop-color="#fff" stop-opacity="${(CRT.glass * .35).toFixed(3)}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <filter id="skin-crt-glow" filterUnits="userSpaceOnUse" x="-20" y="-20" width="280" height="280" color-interpolation-filters="sRGB">
      <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  .5 .8 .3 0 -.2" result="lit"/>
      <feGaussianBlur in="lit" stdDeviation="${b}" result="b1"/><feGaussianBlur in="lit" stdDeviation="${(b * 2.6).toFixed(2)}" result="b2"/>
      <feComponentTransfer in="b1" result="g1"><feFuncA type="linear" slope="${(CRT.glow * 2).toFixed(3)}"/></feComponentTransfer>
      <feComponentTransfer in="b2" result="g2"><feFuncA type="linear" slope="${(CRT.glow * 1.4).toFixed(3)}"/></feComponentTransfer>
      <feMerge result="g"><feMergeNode in="g2"/><feMergeNode in="g1"/></feMerge>
      <feBlend in="g" in2="SourceGraphic" mode="screen"/>
    </filter>`);
  crtLines(skin);
  crt.grille.style.display = look.crt.grille ? '' : 'none';
  for (const node of crt.eyeFills) node.setAttribute('data-skin-3d-fill', 'url(#skin-crt-eyefill)');
  crt.over.style.display = '';
  crt.on = true;
  // On acrylic, the glass (bevel, glints, gloss) lies in front of the screen.
  if (look.crt.glassOver) crt.over.after(skin.layers);
  if (look.acrylic && !look.crt.eyeShadow) for (const group of skin.eyeGroups) group.removeAttribute('filter');
  if (CRT.glow > 0) {
    crt.eyes?.setAttribute('filter', 'url(#skin-crt-glow)');
    skin.joined?.group.setAttribute('filter', 'url(#skin-crt-glow)');
  } else {
    crt.eyes?.removeAttribute('filter');
    skin.joined?.group.removeAttribute('filter');
  }
  // The line thickness depends on the size on screen.
  if (!crt.watch && typeof ResizeObserver !== 'undefined') {
    crt.watch = new ResizeObserver(() => {
      if (!crt.on) return;
      const size = skin.instance.getBoundingClientRect().width;
      if (size && Math.abs(size - crt.size) > .5) crtLines(skin);
    });
    crt.watch.observe(skin.instance);
  }
}

function crtOff(skin) {
  const crt = skin.crt;
  if (!crt?.on) return;
  crt.on = false;
  crt.over.style.display = 'none';
  for (const node of crt.eyeFills) node.removeAttribute('data-skin-3d-fill');
  skin.pattern.after(skin.layers);
  crt.eyes?.removeAttribute('filter');
  skin.joined?.group.removeAttribute('filter');
}

function restorePristine(skin) {
  for (const [node, attributes] of skin.pristine) {
    for (const name of node.getAttributeNames()) if (!attributes.some(([n]) => n === name)) node.removeAttribute(name);
    for (const [name, value] of attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
}

function paintSkin(skin, name) {
  const look = SKINS[name].faithful ? tunedAcrylic(SKINS[name], SKINS[name].fixedTune) : SKINS[name];
  const tune = look.tune;
  joinEyes(skin, false);
  restorePristine(skin);
  crtOff(skin);
  skin.defs.replaceChildren();
  // Balls shade and reflect in their own colours, so a warm ball never picks up
  // a cool grey cast at its edge.
  const dark = look.ball || look.sheen ? look.base[3] : '#091126';
  const reflect = look.ball ? look.base[0] : look.rim;
  skin.parts = {
    base: gradient(skin.defs, look.linear ? 'linearGradient' : 'radialGradient', 'skin-base',
      look.linear === 'vertical' ? { x1: '0', y1: '0', x2: '0', y2: '1' } : look.linear ? { x1: '.05', y1: '.05', x2: '.85', y2: '.98' } : { cx: '.32', cy: '.17', r: '.95' },
      // Faithful acrylic keeps its colour clear right to the edge; the darkest
      // tone is only used for the eye shadow, so the bevel never turns muddy.
      (look.faithful ? [...look.base.slice(0, 3), look.base[2]] : look.base).map((color, index) => [index / 3, color])),
    // A glossy skin narrows the shine into a small, bright specular spot; it is
    // still a fill of the head, so it bends and squashes with it.
    shine: look.spec
      ? gradient(skin.defs, 'radialGradient', 'skin-shine', { cx: '.30', cy: '.12', r: String(look.spec) },
        [[0, '#fff', 1], [.22, '#fff', .9], [.5, '#fff', .28], [.78, '#fff', .05], [1, '#fff', 0]])
      : gradient(skin.defs, 'radialGradient', 'skin-shine', { cx: '.30', cy: '.12', r: '.70' },
        [[0, '#fff', look.shine], [.23, '#fff', look.shine * .30], [.65, '#fff', .035], [1, '#fff', 0]]),
    volume: gradient(skin.defs, 'radialGradient', 'skin-volume', { cx: '.43', cy: '.30', r: '.76' },
      [[0, dark, 0], [.58, dark, 0], [.82, dark, look.shade * .27], [1, dark, look.shade]]),
    rim: gradient(skin.defs, 'linearGradient', 'skin-rim', { x1: '0', y1: '0', x2: '1', y2: '1' },
      [[0, '#fff', .95], [.28, look.rim, .60], [.52, look.rim, .06], [.82, look.rim, .13], [1, look.rim, .65]]),
    edge: gradient(skin.defs, 'radialGradient', 'skin-edge', { cx: '.88', cy: '.83', r: '.5' },
      [[0, reflect, look.spec ? .7 : .5], [.45, reflect, look.spec ? .24 : .16], [1, reflect, 0]]),
    antenna: gradient(skin.defs, 'radialGradient', 'skin-antenna', { cx: '.28', cy: '.20', r: '.85' },
      [[0, look.antenna[0]], [.43, look.antenna[1]], [1, look.antenna[2]]]),
  };
  if (look.ball) {
    gradient(skin.defs, 'radialGradient', 'skin-ball-shade', { cx: '.46', cy: '.4', r: '.74' },
      [[0, dark, 0], [.55, dark, 0], [.84, dark, .2], [1, dark, .5]]);
    skin.parts.hot = gradient(skin.defs, 'radialGradient', 'skin-ball-hot', { cx: '.32', cy: '.22', r: '.2' },
      [[0, '#ffffff', .62], [.45, '#ffffff', .22], [1, '#ffffff', 0]]);
  }
  skin.ball.style.display = look.ball ? '' : 'none';
  // A plain skin keeps only the base paint and its shading, with no highlight,
  // reflection or rim, as a clean starting point for hand-drawn highlights.
  const [shineLayer, , edgeLayer, rimLayer] = skin.layers.children;
  for (const node of [shineLayer, edgeLayer, rimLayer]) node.style.display = look.plain ? 'none' : '';
  if (look.plain && skin.parts.hot) skin.ball.lastElementChild.style.display = 'none';
  else if (skin.ball.lastElementChild) skin.ball.lastElementChild.style.display = '';

  const sheen = look.sheen ? SHEENS[look.sheen] : null;
  if (sheen) {
    // Pure white over a strong colour washes it toward grey, so coloured skins
    // reflect a light tint of their own colour; neutral ones stay white.
    const tinted = saturation(look.base[1]) > .35;
    const light = tinted ? mixHex('#ffffff', look.base[0], .28) : '#ffffff';
    const topAlpha = look.wet ? .62 : look.bright ? .5 : sheen.top;
    const bounce = tinted ? mixHex('#ffffff', look.base[0], .5) : '#ffffff';
    gradient(skin.defs, 'linearGradient', 'skin-sheen-top', { x1: '0', y1: '0', x2: '0', y2: '1' },
      [[0, light, topAlpha], [sheen.reach * .6, light, topAlpha * .45], [sheen.reach * .93, light, topAlpha * .2], [sheen.reach, light, 0], [1, light, 0]]);
    gradient(skin.defs, 'linearGradient', 'skin-sheen-bottom', { x1: '0', y1: '0', x2: '0', y2: '1' },
      [[0, bounce, 0], [.8, bounce, 0], [.94, bounce, sheen.bottom * .6], [1, bounce, sheen.bottom]]);
    if (sheen.slab) {
      // The bevel is lighter at the top and bottom, where the edge turns toward
      // the light and toward the bright floor; glints sit on the upper left and
      // the right side.
      const edge = look.metal ? '#ffffff' : mixHex('#ffffff', look.base[0], .45);
      // Metal is a mirror: the top of the bevel catches the sky, the lower bevel
      // falls into a dark band, and its very lip reflects the bright floor.
      gradient(skin.defs, 'linearGradient', 'skin-sheen-band', { x1: '0', y1: '0', x2: '0', y2: '1' }, look.metal
        ? [[0, '#ffffff', .95], [.07, '#ffffff', .7], [.16, '#ffffff', .12], [.5, '#ffffff', 0], [.8, look.base[3], .2], [.9, look.base[3], .75], [.955, look.base[3], .5], [.985, '#ffffff', .9], [1, '#ffffff', .95]]
        : [[0, edge, .55], [.3, edge, .22], [.7, edge, .16], [1, edge, .48]]);
      if (look.acrylic) {
        // Acrylic: a deep colour whose edges are lit through the material, with a
        // bright lip along the bottom; the middle sits a little darker.
        const lit = mixHex('#ffffff', look.base[0], .4);
        gradient(skin.defs, 'linearGradient', 'skin-sheen-band', { x1: '0', y1: '0', x2: '0', y2: '1' },
          look.faithful
            // Pale white over a strong colour reads as grey, so the bevel is lit
            // with a lighter, still saturated version of the colour itself.
            ? [[0, mixHex(look.base[0], '#ffffff', tune.bandLight * 2), tune.bandOpacity * 1.2], [.06, mixHex(look.base[0], '#ffffff', tune.bandLight), tune.bandOpacity], [.5, mixHex(look.base[0], '#ffffff', tune.bandLight * .8), tune.bandMiddle], [.94, mixHex(look.base[0], '#ffffff', tune.bandLight), tune.bandOpacity], [1, mixHex(look.base[0], '#ffffff', tune.bandLight * 2), tune.bandOpacity * 1.3]]
            : look.wet
              ? [[0, mixHex(look.base[0], '#ffffff', .6), .75], [.15, mixHex(look.base[0], '#ffffff', .45), .55], [.5, mixHex(look.base[1], '#ffffff', .4), .45], [.85, mixHex(look.base[2], '#ffffff', .45), .55], [1, mixHex(look.base[3], '#ffffff', .6), .8]]
              : look.bright
              ? [[0, '#ffffff', .75], [.1, lit, .5], [.3, lit, .22], [.7, lit, .26], [.9, '#ffffff', .75], [1, '#ffffff', .95]]
              : [[0, lit, .55], [.12, lit, .25], [.5, lit, .08], [.8, lit, .16], [.93, lit, .7], [1, lit, .9]]);
        if (look.faithful) {
          gradient(skin.defs, 'radialGradient', 'skin-sheen-face', { cx: String(tune.faceX), cy: String(tune.faceY), r: String(tune.faceSize) },
            [[0, '#ffffff', tune.faceGlow], [1, '#ffffff', 0]]);
        } else {
          gradient(skin.defs, 'radialGradient', 'skin-sheen-face', { cx: '.5', cy: '.48', r: '.6' },
            [[0, look.base[3], .14], [.7, look.base[3], .05], [1, look.base[3], 0]]);
        }
        // The eyes sit under the acrylic: a soft coloured shadow falls to the
        // lower left, and their lower edge picks up a tint of the colour.
        skin.parts.eyeGlass = gradient(skin.defs, 'linearGradient', 'skin-eye-glass', { x1: '1', y1: '0', x2: '0', y2: '1' },
          look.wet
            ? [[0, '#ffffff'], [.3, mixHex('#ffffff', look.base[1], .1)], [.75, mixHex('#ffffff', look.base[1], .32)], [1, mixHex('#ffffff', look.base[1], .5)]]
            : look.faithful
            ? [[0, '#ffffff'], [.55, '#ffffff'], [1, mixHex('#ffffff', look.base[1], tune.eyeTint)]]
            : [[0, '#ffffff'], [.38, '#ffffff'], [.72, mixHex('#ffffff', look.base[1], .25)], [1, mixHex('#ffffff', look.base[1], .6)]]);
        skin.defs.insertAdjacentHTML('beforeend', `<filter id="skin-soft-edge" filterUnits="userSpaceOnUse" x="-20" y="-20" width="280" height="280"><feGaussianBlur stdDeviation="${look.wet ? 6 : look.faithful ? tune.edgeBlur : look.bright ? 1.1 : 2.6}"/></filter>`);
        skin.defs.insertAdjacentHTML('beforeend', '<filter id="skin-soft-top" filterUnits="userSpaceOnUse" x="-20" y="-20" width="280" height="280"><feGaussianBlur stdDeviation="4"/></filter>');
        skin.defs.insertAdjacentHTML('beforeend', `<filter id="skin-eye-sink" filterUnits="userSpaceOnUse" x="-90" y="-90" width="180" height="180"><feOffset id="skin-eye-sink-offset" in="SourceAlpha" dx="-6" dy="8" result="o"/><feGaussianBlur in="o" stdDeviation="${look.faithful ? tune.shadowBlur : look.wet ? 3 : 6}" result="b"/><feFlood flood-color="${look.faithful ? mixHex(look.base[2], look.base[3], tune.shadowDarkness) : look.base[3]}" flood-opacity="${look.faithful ? tune.shadowOpacity : look.wet ? .45 : .8}"/><feComposite in2="b" operator="in" result="s"/><feGaussianBlur in="SourceGraphic" stdDeviation="${look.faithful ? tune.eyeSoftness : 0}" result="g"/><feMerge><feMergeNode in="s"/><feMergeNode in="g"/></feMerge></filter>`);
        skin.parts.eyeSink = skin.defs.querySelector('#skin-eye-sink-offset');
      }
      gradient(skin.defs, 'linearGradient', 'skin-sheen-line', { x1: '0', y1: '0', x2: '0', y2: '1' },
        [[0, '#ffffff', .55], [.5, look.faithful ? look.base[2] : look.base[3], .25], [1, look.faithful ? mixHex(look.base[0], '#ffffff', .5) : '#ffffff', .35]]);
      gradient(skin.defs, 'linearGradient', 'skin-sheen-glint', look.wet ? { x1: '0', y1: '0', x2: '1', y2: '1' } : look.faithful ? { x1: '1', y1: '0', x2: '0', y2: '1' } : { x1: '0', y1: '0', x2: '1', y2: '1' }, look.wet
        ? [[0, '#ffffff', 1], [.3, '#ffffff', .95], [.44, '#ffffff', .5], [.52, '#ffffff', 0], [.8, '#ffffff', 0], [.9, '#ffffff', .7], [1, '#ffffff', .95]]
        : look.faithful
        ? [[0, '#ffffff', 0], [.05, '#ffffff', tune.glintUpper], [.3, '#ffffff', tune.glintUpper * .9], [.4, '#ffffff', 0], [.55, '#ffffff', 0], [.65, '#ffffff', tune.glintLower], [.85, '#ffffff', tune.glintLower * .85], [.95, '#ffffff', 0], [1, '#ffffff', 0]]
        : [[0, '#ffffff', 0], [.08, '#ffffff', .95], [.3, '#ffffff', .9], [.42, '#ffffff', 0], [.6, '#ffffff', 0], [.72, '#ffffff', .85], [.82, '#ffffff', 0], [1, '#ffffff', 0]]);
    }
    const p = skin.sheenParts;
    p.bottom.style.display = sheen.bottom ? '' : 'none';
    p.bevel.style.display = sheen.slab ? '' : 'none';
    // Acrylic has no crisp edges: its rim light is soft and has no bevel line.
    p.bevelLine.style.display = look.acrylic && !look.faithful ? 'none' : '';
    p.top.style.display = look.faithful ? 'none' : '';
    const [band] = p.bevel.children;
    band.removeAttribute('filter');
    band.setAttribute('stroke-width', String(look.faithful ? tune.bandWidth : 26));
    p.bevel.children[2].setAttribute('stroke-width', String(look.faithful ? tune.glintWidth : 3.2));
    p.bevelLine.setAttribute('opacity', String(look.faithful ? tune.lineOpacity : 1));
    p.top.removeAttribute('filter');
    if (look.acrylic) p.bevel.setAttribute('filter', 'url(#skin-soft-edge)');
    else p.bevel.removeAttribute('filter');
    p.glow.style.display = sheen.slab && look.glow ? '' : 'none';
    p.face.style.display = sheen.slab && (look.metal || (look.acrylic && !look.bright)) ? '' : 'none';
    p.side.style.display = 'none';

  }
  skin.sheen.style.display = sheen ? '' : 'none';
  skin.shadowDistance = look.faithful ? tune.shadowDistance : 8;
  if (look.pattern) skin.defs.insertAdjacentHTML('beforeend', patternMarkup('skin-pattern', look.pattern));
  skin.pattern.style.display = look.pattern ? '' : 'none';
  skin.flakes = look.pattern?.kind === 'aventurine-flakes' ? flakeNodes(skin.defs) : null;
  // Fruit and pet patterns: layers that shift with the light (data-parallax) and
  // round highlights that slide over the peel (data-peel-light). Any change inside
  // a pattern redraws the whole pattern, so a heavy one can be held still
  // (look.stillPattern): drawn once at the resting light, the rest of the skin
  // still follows the light.
  skin.parallax = look.pattern ? [...skin.defs.querySelectorAll('[data-parallax]')].map(node => ({ node, depth: Number(node.getAttribute('data-parallax')) || 0, last: '' })) : [];
  skin.peelLights = look.pattern ? [...skin.defs.querySelectorAll('[data-peel-light]')].map((node, i) => ({
    node, key: `peelLight${i}`, mode: node.getAttribute('data-peel-light'),
    cx: Number(node.getAttribute('data-cx') ?? node.getAttribute('cx')) || .30,
    cy: Number(node.getAttribute('data-cy') ?? node.getAttribute('cy')) || .26,
  })) : [];
  skin.shown = {};
  skin.nodes = {};
  skin.offsets = {};
  if (look.bakePattern) bakePattern(skin, name);
  // On busy patterns a thin ring keeps the eyes readable.
  const ring = look.ring ? `stroke:${look.ring};stroke-width:3px;` : '';
  // The sink shadow goes on each eye's group: WebKit clips a filter set on the
  // eye shape itself to a rectangle.
  for (const group of skin.eyeGroups) {
    if (look.acrylic) group.setAttribute('filter', 'url(#skin-eye-sink)');
    else group.removeAttribute('filter');
  }
  skin.tunedBase = false;
  skin.fixedShadowAngle = null;
  skin.glintFollow = 0;
  skin.lineFollow = false;
  skin.antennaFixed = false;
  skin.eyeHighlight = null;
  for (const layer of skin.eyeHighlights) layer.style.display = 'none';
  skin.eyePaint = {
    gradient: look.acrylic, color: look.eye, opacity: look.wet ? .8 : 1,
    outline: look.ring ? { color: look.ring, width: 3, opacity: 1 } : look.wet ? { color: '#ffffff', width: 1.6, opacity: .95 } : null,
  };
  skin.style.textContent = `
    #leftBase,#rightBase,#leftInputBase,#rightInputBase{fill:${look.acrylic ? 'url(#skin-eye-glass)' : look.eye};${ring}${look.wet ? 'fill-opacity:.8;stroke:rgba(255,255,255,.95);stroke-width:1.6px;' : ''}}
    #antennaDot{fill:url(#skin-antenna);${look.plain ? '' : `stroke:${look.rim};stroke-width:.7px`}}`;
  if (look.faithful) applyAcrylicTuning(skin, look);
  if (look.crt) paintCrt(skin, look);
}

// Light-driven attributes are written only when they change. A tuned skin can
// shift any of them by a fixed amount (skin.offsets), which then moves with the
// light instead of being overwritten by it.
function set(skin, node, key, attribute, value) {
  const id = `${key}.${attribute}`;
  skin.nodes[id] = node;
  const text = (value + (skin.offsets[id] || 0)).toFixed(3);
  if (skin.shown[id] === text) return;
  skin.shown[id] = text;
  node.setAttribute(attribute, text);
}

// Pattern layers that follow the light: parallax shifts and peel highlights.
function lightPattern(skin, x, y) {
  for (const p of skin.parallax || []) {
    const tr = `translate(${(x * p.depth).toFixed(2)} ${(y * p.depth).toFixed(2)})`;
    if (p.last !== tr) { p.last = tr; p.node.setAttribute('transform', tr); }
  }
  for (const pl of skin.peelLights || []) {
    const [cx, cy] = peelSpot(pl, x, y);
    if (pl.baked) {
      // A baked highlight is a picture of the highlight at the resting light; it
      // slides by as much as the gradient centre would have moved.
      const tr = `translate(${((cx - pl.restX) * pl.w).toFixed(2)} ${((cy - pl.restY) * pl.h).toFixed(2)})`;
      if (pl.last !== tr) { pl.last = tr; pl.node.setAttribute('transform', tr); }
      continue;
    }
    set(skin, pl.node, pl.key, 'cx', cx);
    set(skin, pl.node, pl.key, 'cy', cy);
  }
}

function peelSpot(pl, x, y) {
  return pl.mode === 'key' ? [clamp(.50 + x * .24, .18, .82), clamp(.32 + y * .15, .14, .62)]
    : pl.mode === 'bounce' ? [clamp(.50 - x * .30, .14, .86), clamp(.68 - y * .14, .38, .86)]
    : [clamp(pl.cx + (x - REST_LIGHT.x) * .28, .14, .86), clamp(pl.cy + (y - REST_LIGHT.y) * .20, .10, .68)];
}

// Heavy fruit patterns (filters, noise, masks) would be redrawn on every light
// change, because any change inside a pattern redraws the whole pattern. Baking
// turns them into pictures once per skin: the still parts become one picture,
// each highlight becomes a picture drawn at the resting light that slides with
// the light, and each mask becomes a picture too. Per frame the browser then
// only moves pictures. Until the pictures are ready the live pattern is shown.
const baked = new Map();
const BAKE_SCALE = 3;
const NS_SVG = 'http://www.w3.org/2000/svg';
function bakePattern(skin, name) {
  const pattern = skin.defs.querySelector('#skin-pattern');
  if (!pattern || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return;
  const tex = 'skin-pattern-texture';
  const lights = new Map(skin.peelLights.map(pl => [pl.node.id, pl]));
  const job = baked.get(name) || bakeJob(skin, pattern, tex, lights);
  baked.set(name, job);
  job.then(result => {
    // Another skin may have been chosen meanwhile.
    if (!result || skin.name !== name || !pattern.isConnected) return;
    applyBaked(skin, pattern, tex, result);
  }, () => {});
}

function bakeJob(skin, pattern, tex, lights) {
  // Bake with the highlights at the resting light.
  for (const pl of lights.values()) {
    const [cx, cy] = peelSpot(pl, REST_LIGHT.x, REST_LIGHT.y);
    pl.node.setAttribute('cx', cx); pl.node.setAttribute('cy', cy);
  }
  const defs = [...skin.defs.children].filter(el => el.id?.startsWith(tex)).map(el => el.outerHTML).join('');
  const box = 'x="-16" y="-16" width="272" height="272"';
  // Each picture is drawn once into a bitmap (three pixels per unit, sharp up to
  // about 340 px on a 2x screen): an SVG picture would be redrawn, filters and
  // all, on every frame.
  const picture = markup => {
    const svgUrl = URL.createObjectURL(new Blob([
      `<svg xmlns="${NS_SVG}" viewBox="-16 -16 272 272" width="272" height="272"><defs>${defs}</defs>${markup}</svg>`,
    ], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = svgUrl;
    return img.decode().then(() => new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 272 * BAKE_SCALE;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(svgUrl);
      canvas.toBlob(blob => blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('bake')), 'image/png');
    }));
  };
  const holder = pattern.querySelector('[data-parallax]') || pattern;
  const layers = [];
  let run = '';
  const lightOf = el => [el, ...el.querySelectorAll('*')].map(n => /url\(#([^)]+)\)/.exec(n.getAttribute('fill') || '')?.[1]).find(id => id && lights.has(id));
  for (const el of holder.children) {
    const light = lightOf(el);
    if (!light) { run += el.outerHTML; continue; }
    if (run) { layers.push({ url: picture(run) }); run = ''; }
    const maskId = /url\(#([^)]+)\)/.exec(el.getAttribute('mask') || '')?.[1];
    const mask = maskId && skin.defs.querySelector(`#${maskId}`);
    const target = [...el.querySelectorAll('*')].find(n => (n.getAttribute('fill') || '').includes(light));
    layers.push({
      url: picture(el.innerHTML), light, opacity: el.getAttribute('opacity'),
      mask: mask ? picture(`<rect ${box} fill="#000"/>${mask.innerHTML}`) : null,
      w: Number(target?.getAttribute('width')) || 272, h: Number(target?.getAttribute('height')) || 272,
    });
  }
  if (run) layers.push({ url: picture(run) });
  // Wait for every bitmap, then decode them before swapping, so nothing flickers.
  return Promise.all(layers.map(async l => {
    l.url = await l.url;
    if (l.mask) l.mask = await l.mask;
    await Promise.all([l.url, l.mask].filter(Boolean).map(src => { const img = new Image(); img.src = src; return img.decode(); }));
  })).then(() => layers);
}

function applyBaked(skin, pattern, tex, layers) {
  const holder = pattern.querySelector('[data-parallax]') || pattern;
  const image = url => { const im = document.createElementNS(NS_SVG, 'image'); for (const [k, v] of [['href', url], ['x', -16], ['y', -16], ['width', 272], ['height', 272], ['preserveAspectRatio', 'none']]) im.setAttribute(k, v); return im; };
  const lights = new Map(skin.peelLights.map(pl => [pl.node.id, pl]));
  const peel = [];
  holder.replaceChildren(...layers.map((layer, i) => {
    if (!layer.light) return image(layer.url);
    const g = document.createElementNS(NS_SVG, 'g');
    if (layer.opacity != null) g.setAttribute('opacity', layer.opacity);
    if (layer.mask) {
      const mask = document.createElementNS(NS_SVG, 'mask');
      for (const [k, v] of [['id', `skin-bake-mask-${i}`], ['maskUnits', 'userSpaceOnUse'], ['x', -16], ['y', -16], ['width', 272], ['height', 272]]) mask.setAttribute(k, v);
      mask.append(image(layer.mask));
      skin.defs.querySelector(`#skin-bake-mask-${i}`)?.remove();
      skin.defs.append(mask);
      g.setAttribute('mask', `url(#skin-bake-mask-${i})`);
    }
    const pic = image(layer.url);
    g.append(pic);
    const pl = lights.get(layer.light);
    if (pl) {
      const [restX, restY] = peelSpot(pl, REST_LIGHT.x, REST_LIGHT.y);
      peel.push({ ...pl, node: pic, baked: true, restX, restY, w: layer.w, h: layer.h, last: '' });
    }
    return g;
  }));
  // The live pattern's own definitions are no longer used.
  for (const el of [...skin.defs.children]) if (el.id?.startsWith(tex)) el.remove();
  skin.peelLights = peel;
  lightPattern(skin, skin.light.x, skin.light.y);
}

function applyLight(skin, x, y) {
  const { parts } = skin;
  const cx = .5 + x * .30;
  const cy = .30 + y * .17;
  if (!SKINS[skin.name].linear && !skin.tunedBase) {
    set(skin, parts.base, 'base', 'cx', cx);
    set(skin, parts.base, 'base', 'cy', cy);
  }
  set(skin, parts.shine, 'shine', 'cx', cx);
  set(skin, parts.shine, 'shine', 'cy', cy - .10);
  set(skin, parts.volume, 'volume', 'cx', .5 + x * .12);
  set(skin, parts.volume, 'volume', 'cy', .35 + y * .08);
  set(skin, parts.edge, 'edge', 'cx', .5 - x * .42);
  set(skin, parts.edge, 'edge', 'cy', .75 - y * .12);
  set(skin, parts.rim, 'rim', 'x1', .5 + x * .5);
  set(skin, parts.rim, 'rim', 'x2', .5 - x * .5);
  if (!skin.antennaFixed) {
    set(skin, parts.antenna, 'antenna', 'cx', cx);
    set(skin, parts.antenna, 'antenna', 'cy', Math.max(.1, cy));
  }
  // Eyes set into acrylic: the lit side faces the light and the shaded side and
  // the shadow fall opposite it, so they turn as the pointer moves around.
  if (parts.eyeGlass) {
    // Direction only; how far the pointer is changes nothing. A fixed shadow
    // angle points the shadow one way regardless of the light.
    const len = Math.hypot(x, y) || 1;
    const fixed = skin.fixedShadowAngle;
    const ux = fixed == null ? x / len : -Math.cos(fixed * Math.PI / 180);
    const uy = fixed == null ? y / len : -Math.sin(fixed * Math.PI / 180);
    set(skin, parts.eyeGlass, 'eyeGlass', 'x1', .5 + ux * .5);
    set(skin, parts.eyeGlass, 'eyeGlass', 'y1', .5 + uy * .5);
    set(skin, parts.eyeGlass, 'eyeGlass', 'x2', .5 - ux * .5);
    set(skin, parts.eyeGlass, 'eyeGlass', 'y2', .5 - uy * .5);
    if (parts.eyeSink) {
      set(skin, parts.eyeSink, 'eyeSink', 'dx', -ux * (skin.shadowDistance ?? 8));
      set(skin, parts.eyeSink, 'eyeSink', 'dy', -uy * (skin.shadowDistance ?? 8));
    }
  }
  // Eye highlights slide toward the light; the spark sits opposite.
  if (skin.eyeHighlight) {
    const { highlight, spark, t } = skin.eyeHighlight;
    const dx = (x - REST_LIGHT.x) * t.eyeHighlightFollow, dy = (y - REST_LIGHT.y) * t.eyeHighlightFollow;
    set(skin, highlight, 'eyeHl', 'cx', t.eyeHighlightX + dx);
    set(skin, highlight, 'eyeHl', 'cy', t.eyeHighlightY + dy);
    set(skin, spark, 'eyeSpark', 'cx', t.eyeSparkX - dx);
    set(skin, spark, 'eyeSpark', 'cy', t.eyeSparkY - dy);
  }
  // A following inner line keeps its bright end toward the light.
  // Tuned glints can slide toward the light.
  if ((skin.lineFollow && skin.lineGradient) || (skin.glintFollow && skin.glintGradient)) {
    const a0 = (skin.glintAngle || 55) * Math.PI / 180;
    const lx = -Math.cos(a0) + (x - REST_LIGHT.x) * .78;
    const ly = Math.min(-.18, -Math.sin(a0) + (y - REST_LIGHT.y) * .42);
    const len = Math.hypot(lx, ly) || 1, ux = lx / len, uy = ly / len, k = Math.SQRT1_2;
    const turn = (grad, key) => {
      set(skin, grad, key, 'x1', .5 + ux * k); set(skin, grad, key, 'y1', .5 + uy * k);
      set(skin, grad, key, 'x2', .5 - ux * k); set(skin, grad, key, 'y2', .5 - uy * k);
    };
    if (skin.lineFollow && skin.lineGradient) turn(skin.lineGradient, 'line');
    if (skin.glintFollow && skin.glintGradient) {
      turn(skin.glintGradient, 'glint');
      if (skin.faceGradient && skin.faceOrigin) {
        set(skin, skin.faceGradient, 'faceGlow', 'cx', clamp(skin.faceOrigin.x + (x - REST_LIGHT.x) * .24, .08, .92));
        set(skin, skin.faceGradient, 'faceGlow', 'cy', clamp(skin.faceOrigin.y + (y - REST_LIGHT.y) * .14, -.05, .42));
      }
    }
  }
  lightPattern(skin, x, y);
  // The sheen drifts a little with the light.
  if (SKINS[skin.name].sheen) {
    const t = `translate(${((x - REST_LIGHT.x) * 7).toFixed(2)} ${((y - REST_LIGHT.y) * 4).toFixed(2)})`;
    if (skin.shown.sheen !== t) { skin.shown.sheen = t; skin.sheenParts.moving.setAttribute('transform', t); }
  }
  // Glass flakes flash as they line up with the light.
  if (skin.flakes) lightFlakes(skin.flakes, x, y);
  // The hot spot sits in the middle of the shine, so the two read as one highlight.
  if (parts.hot) {
    set(skin, parts.hot, 'hot', 'cx', cx);
    set(skin, parts.hot, 'hot', 'cy', cy - .10);
  }
}

// Shows the named skin, or none, on an avatar. The layers are built on first use
// and kept, so switching skins only repaints them.
export function showNative(instance, name) {
  if (!name && !instance._nativeSkin) return null;
  if (!instance._nativeSkin) instance._nativeSkin = build(instance);
  const skin = instance._nativeSkin;
  if (!skin || skin.name === name) return skin;
  skin.name = name;
  const head = instance._head;
  if (name) {
    paintSkin(skin, name);
    head.setAttribute('fill', 'url(#skin-base)');
    skin.layers.style.display = '';
    applyLight(skin, skin.light.x, skin.light.y);
  } else {
    joinEyes(skin, false);
    crtOff(skin);
    skin.style.textContent = '';
    for (const group of skin.eyeGroups) group.removeAttribute('filter');
    for (const layer of skin.eyeHighlights) layer.style.display = 'none';
    skin.eyeHighlight = null;
    skin.layers.style.display = 'none';
    skin.pattern.style.display = 'none';
    baseApplyColor.call(instance, instance.getAttribute('color'));
  }
  return skin;
}

// Love slides the two eyes into one heart. Each eye has its own shadow, rim and
// gradient, so where they overlap one would show on top of the other. While
// they overlap, both are hidden and their union is painted once instead.
function eyeBox(eye, parent) {
  const box = eye.getBBox();
  const m = parent.getCTM().inverse().multiply(eye.getCTM());
  const xs = [], ys = [];
  for (const [x, y] of [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

function joinedSurface(skin) {
  if (skin.joined) return skin.joined;
  const root = skin.instance.shadowRoot;
  const defs = root.querySelector('defs');
  const parent = skin.eyeGroups[0].parentElement;
  const mask = svg('mask', { id: 'skin-joined-eyes', maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: 0, y: 0, width: 240, height: 240, style: 'mask-type:alpha' }, defs);
  for (const side of ['left', 'right']) svg('use', { href: `#${side}Eye` }, mask);
  const outline = svg('filter', { id: 'skin-joined-outline', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
  const dilate = svg('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 1, result: 'grown' }, outline);
  const flood = svg('feFlood', {}, outline);
  svg('feComposite', { in2: 'grown', operator: 'in' }, outline);
  const gradientNode = svg('linearGradient', { id: 'skin-eye-joined', gradientUnits: 'userSpaceOnUse' }, defs);
  const group = svg('g', { 'pointer-events': 'none', 'aria-hidden': 'true', 'clip-path': parent.getAttribute('clip-path') || 'none' });
  parent.after(group);
  if (skin.crt?.on && skin.crt.tune.glow > 0) group.setAttribute('filter', 'url(#skin-crt-glow)');
  const ring = svg('g', { filter: 'url(#skin-joined-outline)' }, group);
  for (const side of ['left', 'right']) svg('use', { href: `#${side}Eye` }, ring);
  const surface = svg('g', {}, group);
  const paint = svg('rect', { x: 0, y: 0, width: 240, height: 240, mask: 'url(#skin-joined-eyes)' }, surface);
  group.style.display = 'none';
  skin.joined = { parent, group, ring, surface, paint, gradient: gradientNode, dilate, flood, on: false, opacity: parent.style.opacity };
  return skin.joined;
}

function joinEyes(skin, on) {
  const joined = on ? joinedSurface(skin) : skin.joined;
  if (!joined || joined.on === on) return;
  joined.on = on;
  joined.parent.style.opacity = on ? '0' : joined.opacity;
  joined.group.style.display = on ? '' : 'none';
  // The copies in the mask must not carry each eye's own shadow.
  for (const group of skin.eyeGroups) {
    if (on) {
      skin.eyeFilter = group.getAttribute('filter');
      group.removeAttribute('filter');
    } else if (skin.eyeFilter) group.setAttribute('filter', skin.eyeFilter);
  }
  if (!on) { skin.eyeFilter = null; return; }
  const paint = skin.eyePaint || { color: '#ffffff', opacity: 1, outline: null };
  // The eye filter's region is set in one eye's own units; the joined copy
  // covers the whole face instead.
  const root = skin.instance.shadowRoot;
  root.getElementById('skin-eye-sink-joined')?.remove();
  joined.offset = null;
  const source = skin.eyeFilter && root.getElementById('skin-eye-sink');
  if (source) {
    const copy = source.cloneNode(true);
    copy.id = 'skin-eye-sink-joined';
    for (const [name, value] of [['x', 0], ['y', 0], ['width', 240], ['height', 240]]) copy.setAttribute(name, value);
    joined.offset = copy.querySelector('#skin-eye-sink-offset');
    joined.offset?.removeAttribute('id');
    source.after(copy);
    joined.surface.setAttribute('filter', 'url(#skin-eye-sink-joined)');
  } else joined.surface.removeAttribute('filter');
  if (paint.gradient) {
    const source = skin.instance.shadowRoot.getElementById('skin-eye-glass');
    joined.gradient.replaceChildren(...[...(source?.children || [])].map(stop => stop.cloneNode()));
    joined.paint.setAttribute('fill', 'url(#skin-eye-joined)');
  } else joined.paint.setAttribute('fill', paint.color);
  joined.paint.setAttribute('fill-opacity', String(paint.opacity));
  joined.ring.style.display = paint.outline ? '' : 'none';
  if (paint.outline) {
    joined.dilate.setAttribute('radius', String(paint.outline.width / 2));
    joined.flood.setAttribute('flood-color', paint.outline.color);
    joined.flood.setAttribute('flood-opacity', String(paint.outline.opacity));
  }
}

export function separateNativeEyes(instance) {
  if (instance._nativeSkin) joinEyes(instance._nativeSkin, false);
}

// Called every frame: joins the eyes while they overlap and keeps the joined
// gradient spanning both, the way each eye's gradient spans that eye.
export function joinNativeEyes(instance) {
  const skin = instance._nativeSkin;
  if (!skin?.name) return;
  const [left, right] = skin.eyeGroups;
  if (!left || !right || !(instance._eyesAsOne ? instance._eyesAsOne() : instance._loveFx)) { joinEyes(skin, false); return; }
  const parent = left.parentElement;
  const a = eyeBox(left, parent), b = eyeBox(right, parent);
  const overlap = a.x1 > b.x0 && b.x1 > a.x0 && a.y1 > b.y0 && b.y1 > a.y0;
  joinEyes(skin, overlap);
  if (!overlap) return;
  const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), x1 = Math.max(a.x1, b.x1), y1 = Math.max(a.y1, b.y1);
  // The shadow keeps following the light.
  const offset = skin.joined.offset, live = skin.parts?.eyeSink;
  if (offset && live) for (const name of ['dx', 'dy']) offset.setAttribute(name, live.getAttribute(name));
  const g = skin.joined.gradient;
  g.setAttribute('x1', x1.toFixed(2)); g.setAttribute('y1', y0.toFixed(2));
  g.setAttribute('x2', x0.toFixed(2)); g.setAttribute('y2', y1.toFixed(2));
}

export function lightNative(instance, x, y) {
  const skin = instance._nativeSkin;
  if (!skin?.name) return;
  skin.light.x = x;
  skin.light.y = y;
  applyLight(skin, x, y);
}

export { SKINS as NATIVE_SKINS };
// Series 22 / 23 (homepage glass, 0.10): built on the acrylic look the
// homepage face always used (501, gleam-blue), each with its tuned look.
import { HOME_GLASS } from './home-glass.js';
for (const [name, g] of Object.entries(HOME_GLASS)) SKINS[name] = { ...SKINS['gleam-blue'], base: g.colors, antenna: [g.colors[0], g.colors[1], g.colors[3]], fixedTune: g.tune };
