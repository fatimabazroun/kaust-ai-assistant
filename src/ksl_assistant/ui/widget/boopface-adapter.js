/*
 * BoopFace avatar for the KSL chat widget (Exa): skin 1920 ("Oscilloscope · Grid Blue"), flat view.
 * BoopFace v0.10.2, MIT licence, copied into widget/vendor/boopface/ so it loads from our own server (no CDN).
 *
 * The widget waits for KSLBoopFace.ready, then calls KSLBoopFace.create(element, sizePx) and avatar.setState(state).
 * States and the faces they show (BoopFace's own "connectAgent" helper plays them):
 *   idle      waiting for a question
 *   thinking  searching the docs, before the answer starts   -> waiting-cross (looping)
 *   replying  the answer is being written (streaming)        -> speaking
 *   done      the answer is complete                         -> affirm (a nod)
 *   refused   the question is not covered by the KSL docs    -> refuse
 *   error     something went wrong                           -> failure
 *   nudge     "Are you still there?" after a quiet while     -> puppy-eyes (played directly: not a connectAgent state)
 *   ended     the quiet chat was ended                        -> doze
 * BoopFace itself respects the visitor's "reduce motion" setting. If it cannot load (old browser, blocked by the
 * page), the widget keeps its own simple face.
 */
(function () {
  "use strict";
  var SKIN = "1920";
  var EYES = "";                   // the skin's own glowing eyes (it keeps them; an eye-color would be ignored)
  // States BoopFace's connectAgent knows (it rejects the whole list if one name is unknown) ...
  var ACTIONS = { thinking: "waiting-cross", replying: "speaking", done: "affirm", refused: "refuse", error: "failure" };
  // ... and the widget's own states, played directly on the face.
  var OWN = { nudge: "puppy-eyes", ended: "doze" };
  var here = (document.currentScript && document.currentScript.src) || window.location.href;
  var moduleUrl = new URL("vendor/boopface/boopface.js", here).href;

  var lib = null;
  var ready = import(moduleUrl).then(function (m) {
    lib = m;
    return customElements.whenDefined("boop-face");
  });

  function create(el, size) {
    var face = document.createElement("boop-face");
    face.setAttribute("size", String(size));
    face.setAttribute("skin", SKIN);
    if (EYES) face.setAttribute("eye-color", EYES);
    face.setAttribute("wake-on", "interaction");
    el.textContent = "";
    el.appendChild(face);
    var agent = null;
    try {
      agent = lib && lib.connectAgent ? lib.connectAgent(face, { actions: ACTIONS }) : null;
    } catch (e) {
      agent = null;
      if (window.console) console.warn("KSL chat: BoopFace states not set up, using the basic face:", e);
    }
    return {
      setState: function (state) {
        try {
          if (OWN[state]) { if (agent) agent.handle("idle"); face.play(OWN[state]); }
          else if (agent) agent.handle(state);
          else if (state === "thinking") face.startWaiting({ variant: "cross" });
          else if (state === "replying" && face.startSpeaking) face.startSpeaking();
          else face.reset();
        } catch (e) { /* keep the current look */ }
      }
    };
  }

  window.KSLBoopFace = { ready: ready, create: create, skin: SKIN, eyes: EYES };
})();
