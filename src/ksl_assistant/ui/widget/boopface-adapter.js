/*
 * BoopFace avatar for the KSL chat widget: skin 915 ("Metal · Teal"), flat view.
 * BoopFace v0.10.2, MIT licence, copied into widget/vendor/boopface/ so it loads from our own server (no CDN).
 *
 * The widget waits for KSLBoopFace.ready, then calls KSLBoopFace.create(element, sizePx) and avatar.setState(state).
 * States and the faces they show (BoopFace's own "connectAgent" helper plays them):
 *   idle      waiting for a question
 *   thinking  searching the docs, before the answer starts   -> think
 *   replying  the answer is being written (streaming)        -> speaking
 *   done      the answer is complete                         -> affirm (a nod)
 *   refused   the question is not covered by the KSL docs    -> refuse
 *   error     something went wrong                           -> failure
 * BoopFace itself respects the visitor's "reduce motion" setting. If it cannot load (old browser, blocked by the
 * page), the widget keeps its own simple face.
 */
(function () {
  "use strict";
  var SKIN = "915";
  var ACTIONS = { thinking: "think", replying: "speaking", done: "affirm", refused: "refuse", error: "failure" };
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
    face.setAttribute("wake-on", "interaction");
    el.textContent = "";
    el.appendChild(face);
    var agent = null;
    try { agent = lib && lib.connectAgent ? lib.connectAgent(face, { actions: ACTIONS }) : null; } catch (e) { agent = null; }
    return {
      setState: function (state) {
        try {
          if (agent) agent.handle(state);
          else if (state === "thinking") face.startWaiting();
          else face.reset();
        } catch (e) { /* keep the current look */ }
      }
    };
  }

  window.KSLBoopFace = { ready: ready, create: create };
})();
