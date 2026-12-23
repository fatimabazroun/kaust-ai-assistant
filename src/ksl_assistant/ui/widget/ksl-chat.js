/*
 * Exa, the KSL Documentation Assistant – chat widget for docs.hpc.kaust.edu.sa
 *
 * The docs site adds two lines (see README):
 *   <script src="https://<chatbot-host>/widget/boopface-adapter.js" defer></script>
 *   <script src="https://<chatbot-host>/widget/ksl-chat.js" defer></script>
 *   <script>window.addEventListener("load", () => KSLChat.init({ apiUrl: "https://<chatbot-host>" }));</script>
 *
 * What it does:
 *   - The avatar (BoopFace, skin 1920 Oscilloscope Grid Blue) sits at the bottom right. A few seconds after the
 *     page opens a small teaser says "Hi, I'm Exa. Ask me anything." (once per visit; not on phones).
 *   - The panel: a navy header with the avatar and the name, the KAUST colour line (it glows while Exa answers),
 *     the Chat and Popular tabs, and the message box.
 *   - A new chat shows "Popular this month" (the list KSL approved, GET /faq) or, without one, starter questions.
 *     Clicking one asks it.
 *   - Questions go to POST /chat/stream: the avatar thinks while the docs are searched, then talks while the answer
 *     appears word by word (shown as plain text). The finished answer from the server, checked for safety, then
 *     replaces it with formatting, source cards and the helpdesk line. If streaming is not possible, POST /chat.
 *   - Partial answers and refusals get a "Draft an email to the helpdesk" button (POST /email-draft, mailto:); the
 *     Popular tab has "Draft an email" too. The form starts with "Send to": the Ibex team, the Shaheen III team or
 *     general KSL support, each shown with its address.
 *   - After 2 quiet minutes it asks "Are you still there?"; after 5 more it ends the chat. Closing the chat (X) also
 *     ends it: the conversation is deleted from the browser. While open, it survives moving between docs pages
 *     (sessionStorage, this tab only).
 *   - Dark by default, with a light/dark switch in the header (remembered in this browser).
 *
 * Options for KSLChat.init: apiUrl (required), theme ("dark" | "light"), suggestions (starter questions),
 * teaser (text, or false for none), thinkMs (least time the thinking face shows, 1500), idleAskMs, idleEndMs.
 *
 * No libraries: plain JavaScript; everything is drawn inside a shadow root so the docs site's CSS and the widget's
 * CSS never affect each other. Only text the server checked is ever shown as HTML; streamed text is plain text.
 */
(function () {
  "use strict";

  var STORE_KEY = "ksl-chat-history";
  var THEME_KEY = "ksl-chat-theme";
  var TEASER_KEY = "ksl-chat-teaser-off";
  var NAME = "Exa";
  var SUBTITLE = "KAUST Supercomputing Lab";
  var WELCOME = "Hi, I'm Exa, the KAUST Supercomputing Lab assistant. How can I help you today?";
  var DEFAULT_SUGGESTIONS = [                         // "New here?": first steps
    "How do I log in to Ibex?",
    "How do I submit a job on Shaheen III?",
    "Where should I install my conda environments?"
  ];

  // ---------- links: only KSL/KAUST pages and the KSL GitHub are clickable (the server filters too) ----------
  var LINK_ALLOW = ["kaust.edu.sa", "github.com/kaust-rccl", "app.slack.com/client/T5CEBNQBA"];
  // The Ibex Slack channel, as the KSL docs give it (Contact us): for quick questions, next to the email form
  var IBEX_SLACK = "https://app.slack.com/client/T5CEBNQBA/C5CEBNS0Y";
  function linkAllowed(url) {
    var u;
    try { u = new URL(url); } catch (e) { return false; }
    if (u.protocol !== "https:") return false;
    var host = u.hostname.toLowerCase(), path = u.pathname.toLowerCase();
    return LINK_ALLOW.some(function (rule) {
      var i = rule.indexOf("/"), rh = i < 0 ? rule : rule.slice(0, i), rp = i < 0 ? "" : rule.slice(i);
      return (host === rh || host.slice(-(rh.length + 1)) === "." + rh) && (!rp || path.indexOf(rp) === 0);
    });
  }
  function link(url, text) {
    return linkAllowed(url) ? '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + text + "</a>" : text;
  }

  // ---------- safe markdown: escape everything, then allow a few patterns ----------
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = esc(s);
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, function (_, t, u) { return link(u, t); });
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, function (_, pre, u) { return pre + link(u, u); });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + esc(codes[+i]) + "</code>"; });
    return s;
  }
  // Shell commands get a "$ " prompt in front of each command line (CSS draws it, so Copy takes only the commands).
  // Jobscripts (#!/bin/bash, #SBATCH), program code and output stay as they are.
  var SHELL_LANGS = ["bash", "sh", "shell", "console", "zsh"];
  function isShell(lines, lang) {
    lang = (lang || "").toLowerCase();
    var real = lines.filter(function (l) { return l.trim(); });
    if (!real.length || real.some(function (l) { return /^\s*#(!|SBATCH)/.test(l); })) return false;
    if (SHELL_LANGS.indexOf(lang) >= 0) return true;
    if (lang) return false;
    // no language given: short blocks whose lines start like commands (scancel 123, module load x, ./run.sh)
    return real.length <= 6 && real.every(function (l, i) {
      if (i > 0 && /\\\s*$/.test(real[i - 1])) return true;               // continues the line before
      return /^(?:#\s|\.?\/|[a-z][\w.+-]*(?:\s|$))/.test(l) && !/^[a-z][\w.-]*\s*[:=]/.test(l);
    });
  }
  function codeHtml(lines, lang) {
    if (!isShell(lines, lang)) return esc(lines.join("\n"));
    return lines.map(function (l, i) {
      var cont = i > 0 && /\\\s*$/.test(lines[i - 1]);
      if (!l.trim() || cont || /^\s*(#|\$|>)/.test(l)) return esc(l);
      return '<span class="cmd">' + esc(l) + "</span>";
    }).join("\n");
  }
  function render(md) {
    var out = [], lines = md.replace(/\r/g, "").split("\n"), i = 0, list = null, para = [];
    function flushPara() { if (para.length) { out.push("<p>" + para.map(inline).join("<br>") + "</p>"); para = []; } }
    function flushList() { if (list) { out.push("</" + list + ">"); list = null; } }
    while (i < lines.length) {
      var line = lines[i];
      var fence = line.match(/^\s*```(\w*)/);
      if (fence) {
        flushPara(); flushList();
        var code = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); i++; }
        out.push('<div class="code"><button class="copy" type="button" aria-label="Copy" title="Copy">' + ICON.copy +
                 "</button><pre><code>" + codeHtml(code, fence[1]) + "</code></pre></div>");
        i++; continue;
      }
      // "On Ibex:" / "On Shaheen III:" on its own line: a system tag heading (answers that cover both systems)
      var sys = line.match(/^\s*\**\s*(?:on\s+)?(ibex|shaheen\s*(?:iii|3))\s*:?\s*\**\s*:?\s*$/i);
      if (sys) {
        flushPara(); flushList();
        out.push('<div class="sys"><span class="sys-tag">' + (/^ibex$/i.test(sys[1]) ? "Ibex" : "Shaheen III") +
                 "</span></div>");
        i++; continue;
      }
      var ol = line.match(/^\s*\d+\.\s+(.*)/), ul = line.match(/^\s*[-*]\s+(.*)/);
      if (ol || ul) {
        flushPara();
        var kind = ol ? "ol" : "ul";
        if (list !== kind) { flushList(); out.push("<" + kind + ">"); list = kind; }
        out.push("<li>" + inline((ol || ul)[1]) + "</li>");
      } else if (!line.trim()) {
        flushPara(); flushList();
      } else {
        flushList(); para.push(line);
      }
      i++;
    }
    flushPara(); flushList();
    return out.join("");
  }

  // Answers end with "Source(s): [title](url) ..." lines; with source cards those lines are not shown again.
  var SOURCE_LINE = /^\s*\**sources?\**\s*:/i, LINK_ONLY = /^\s*(?:[-*]\s*)?(?:\[[^\]]+\]\([^)\s]+\)[\s,;]*)+$/;
  function withoutSources(md) {
    var lines = md.split("\n"), out = [], skipping = false;
    for (var i = 0; i < lines.length; i++) {
      if (SOURCE_LINE.test(lines[i])) { skipping = true; continue; }
      if (skipping && LINK_ONLY.test(lines[i])) continue;
      skipping = false;
      out.push(lines[i]);
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function streamedText(raw) {           // while streaming: the text so far, without the Source(s) part
    var m = raw.search(/\n\s*\**sources?\**\s*:/i);
    return m >= 0 ? raw.slice(0, m) : raw;
  }

  function storage(kind) { try { return window[kind]; } catch (e) { return null; } }
  function get(kind, key) { try { var s = storage(kind); return s ? s.getItem(key) : null; } catch (e) { return null; } }
  function put(kind, key, value) { try { var s = storage(kind); if (s) s.setItem(key, value); } catch (e) { /* private mode */ } }
  function drop(kind, key) { try { var s = storage(kind); if (s) s.removeItem(key); } catch (e) { /* ignore */ } }

  // ---------- avatar ----------
  function builtinAvatar(el) {
    // A simple teal face until BoopFace has loaded (or if it cannot load).
    el.innerHTML =
      '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">' +
      '<circle cx="32" cy="6" r="4" fill="#5b6773"/>' +
      '<rect x="6" y="12" width="52" height="46" rx="18" fill="#1a1e22" stroke="#4a5560" stroke-width="3"/>' +
      '<ellipse cx="24" cy="35" rx="6" ry="7" fill="#8fd4f5"/><ellipse cx="40" cy="35" rx="6" ry="7" fill="#8fd4f5"/></svg>';
    return { setState: function (state) { el.setAttribute("data-state", state); } };
  }
  function makeAvatar(el, size) {
    // BoopFace (3D); the simple flat face only if BoopFace cannot load. Keeps the state set while loading.
    var state = "idle", current = { setState: function () {} };
    el.setAttribute("data-face", "1");
    if (window.KSLBoopFace && window.KSLBoopFace.ready) {
      window.KSLBoopFace.ready.then(function () {
        var a = window.KSLBoopFace.create(el, size);
        if (a) { current = a; a.setState(state); }
      }).catch(function () { current = builtinAvatar(el); });
    } else {
      current = builtinAvatar(el);
    }
    return { setState: function (s) { state = s; current.setState(s); } };
  }

  // ---------- design: change the look here. ----------
  // Exa's look: a navy header with a faint grid (the same in both modes), dark slate panels with a light blue accent
  // in dark mode, white panels with a deeper blue in light mode, and the KAUST logo colours in the thin line under
  // the header (teal #00a6aa, lime #cdce00, gold #f0b500, orange #f18f00, warm grey #80715d).
  var CSS = [
    ":host{all:initial}",
    ".root{--gold:#f0b500;--radius:24px;--panel-w:400px;--panel-h:640px;",
    "  --font:-apple-system,BlinkMacSystemFont,'Segoe UI Variable Text','Segoe UI','Inter','Noto Sans','Roboto',",
    "  'Liberation Sans',sans-serif;--mono:ui-monospace,'Cascadia Code','Source Code Pro',Menlo,Consolas,monospace}",
    ".root[data-theme=dark]{--bg:#151b24;--surface:#222a36;--surface-2:#2a3341;--text:#e6edf3;--muted:#9aa6b4;",
    "  --border:#2a3341;--border-strong:#3a4656;--accent:#8fd4f5;--on-accent:#0c1a26;--accent-text:#8fd4f5;",
    "  --accent-bg:#13324a;--label:#9aa6b4;--inline-code:#f3c7ee;--code-bg:#0e141c;--code-text:#e6edf3;",
    "  --user-bg:#a9ddf6;--user-text:#0c1a26;--card-bg:#0e141c;--input-border:rgba(143,212,245,.45);",
    "  --shadow:0 16px 48px rgba(0,0,0,.55)}",
    ".root[data-theme=light]{--bg:#ffffff;--surface:#eef2f6;--surface-2:#e3e9ef;--text:#1b2430;--muted:#5a6676;",
    "  --border:#dbe1e8;--border-strong:#b4bec9;--accent:#0a6fa3;--on-accent:#ffffff;--accent-text:#0a6fa3;",
    "  --accent-bg:#dcf0fb;--label:#5a6676;--inline-code:#912583;--code-bg:#f4f6f9;--code-text:#1b2430;",
    "  --user-bg:#cfeaf9;--user-text:#0c2233;--card-bg:#f7f9fb;--input-border:rgba(10,111,163,.4);",
    "  --shadow:0 16px 48px rgba(0,0,0,.16)}",
    "*{box-sizing:border-box;font-family:var(--font)}",
    "button{font:inherit}",
    ".launcher{position:fixed;right:20px;bottom:20px;width:64px;height:64px;border:none;background:none;padding:0;",
    "  cursor:pointer;z-index:2147483000;border-radius:20px}",
    ".launcher:focus-visible,.icon:focus-visible,.starter:focus-visible,.send:focus-visible,.card:focus-visible",
    "  {outline:3px solid var(--accent);outline-offset:2px}",
    ".teaser{position:fixed;right:96px;bottom:34px;max-width:280px;white-space:nowrap;background:var(--bg);color:var(--text);",
    "  border:1px solid var(--border);border-radius:18px 18px 4px 18px;padding:10px 30px 10px 14px;font-size:14px;",
    "  line-height:1.4;box-shadow:var(--shadow);z-index:2147483000;cursor:pointer;opacity:0;transform:translateY(6px);",
    "  transition:opacity .25s,transform .25s;pointer-events:none}",
    ".teaser.show{opacity:1;transform:none;pointer-events:auto}",
    ".teaser .tclose{position:absolute;top:6px;right:6px;border:none;background:none;color:var(--muted);",
    "  cursor:pointer;font-size:16px;line-height:1;padding:2px 4px;border-radius:6px}",
    ".panel{position:fixed;right:20px;bottom:96px;width:var(--panel-w);max-width:calc(100vw - 24px);",
    "  height:var(--panel-h);max-height:calc(100vh - 120px);background:var(--bg);color:var(--text);",
    "  border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);display:flex;",
    "  flex-direction:column;overflow:hidden;z-index:2147483000;font-size:14px;",
    "  opacity:0;transform:translateY(12px) scale(.98);transform-origin:bottom right;visibility:hidden;",
    "  transition:opacity .2s,transform .2s,visibility 0s .2s}",
    ".panel.open{opacity:1;transform:none;visibility:visible;transition:opacity .2s,transform .2s}",
    // the header: navy with a faint grid, in both modes
    ".head{display:flex;align-items:center;gap:14px;padding:18px 14px 18px 18px;color:#ffffff;",
    "  background-color:#142a42;background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),",
    "  linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(135deg,#1f3d5c,#10233a);",
    "  background-size:24px 24px,24px 24px,auto}",
    ".head .hface{width:56px;height:56px;flex:none}",
    ".head .title{font-weight:700;font-size:24px;line-height:1.15;letter-spacing:-.01em}",
    ".head .sub{font-size:13px;color:#c5d3e1;margin-top:2px}",
    ".head .actions{margin-left:auto;display:flex;gap:4px;align-self:flex-start}",
    ".head .icon{color:#e6eef6}.head .icon:hover{background:rgba(255,255,255,.12);color:#ffffff}",
    ".icon{border:none;background:none;cursor:pointer;color:var(--muted);width:32px;height:32px;border-radius:10px;",
    "  display:flex;align-items:center;justify-content:center}",
    ".icon:hover{background:var(--surface);color:var(--text)}",
    ".icon svg{width:18px;height:18px}",
    ".strip{display:flex;height:3px;flex:none;position:relative;z-index:1}",
    // the KAUST colour line glows in its own colours, and pulses while the assistant is thinking or answering
    ".strip i{flex:1;background:currentColor;box-shadow:0 0 6px 0 currentColor,0 2px 16px 1px currentColor;",
    "  opacity:.95;transition:opacity .3s}",
    ".root[data-theme=light] .strip i{box-shadow:0 0 4px 0 currentColor,0 2px 10px 0 currentColor}",
    ".root.busy .strip i{animation:glow 1.6s ease-in-out infinite}",
    ".root.busy .strip i:nth-child(2){animation-delay:.15s}.root.busy .strip i:nth-child(3){animation-delay:.3s}",
    ".root.busy .strip i:nth-child(4){animation-delay:.45s}.root.busy .strip i:nth-child(5){animation-delay:.6s}",
    "@keyframes glow{0%,100%{opacity:.75;box-shadow:0 0 4px 0 currentColor,0 2px 10px 0 currentColor}",
    "  50%{opacity:1;box-shadow:0 0 10px 1px currentColor,0 3px 26px 3px currentColor}}",
    ".msgs{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:12px}",
    ".tabs{display:flex;gap:28px;padding:0 20px;border-bottom:1px solid var(--border);flex:none}",
    ".tab{background:none;border:none;border-bottom:2px solid transparent;color:var(--muted);font:inherit;",
    "  font-size:15px;padding:13px 0 11px;cursor:pointer;margin-bottom:-1px}",
    ".tab:hover{color:var(--text)}.tab.on{color:var(--accent-text);border-bottom-color:var(--accent);font-weight:600}",
    ".pop{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px}",
    ".pop[hidden],.msgs[hidden]{display:none}",
    ".pop .empty{color:var(--muted);font-size:13.5px;line-height:1.5;margin:2px 2px 6px}",
    ".row{display:flex}.row.user{justify-content:flex-end}",
    ".bubble{max-width:84%;padding:11px 15px;border-radius:20px;line-height:1.55;overflow-wrap:anywhere}",
    ".user .bubble{background:var(--user-bg);color:var(--user-text);border-bottom-right-radius:8px}",
    ".bot .bubble{background:var(--surface);border-bottom-left-radius:8px}",
    ".row.bot{gap:10px;align-items:flex-start}",
    ".row.bot .who{width:34px;height:34px;flex:none;margin-top:2px}",
    ".row.bot .who.still:empty{visibility:hidden}",
    ".bubble.streaming{white-space:pre-wrap}",
    ".bubble p{margin:0 0 8px}.bubble p:last-child{margin-bottom:0}",
    ".bubble ol,.bubble ul{margin:4px 0 8px;padding-left:20px}",
    ".bubble a{color:var(--accent-text)}",
    ".bubble code{color:var(--inline-code);border-radius:5px;padding:1px 4px;font-family:var(--mono);font-size:12.5px}",
    ".code{position:relative;margin:8px 0}",
    ".code pre{background:var(--code-bg);color:var(--code-text);border:1px solid var(--border-strong);",
    "  padding:12px 46px 12px 14px;border-radius:12px;overflow-x:auto;margin:0;font-size:13px;line-height:1.55}",
    ".code pre code{font-family:var(--mono);font-size:13px}",
    // shell commands get a "$ " prompt in front (drawn by CSS, so Copy takes the command only)
    ".code .cmd::before{content:'$ ';color:var(--accent-text)}",
    ".code pre code{background:none;color:inherit;padding:0}",
    ".draft pre{white-space:pre-wrap}",
    ".copy{position:absolute;top:7px;right:7px;width:30px;height:30px;border:none;border-radius:8px;padding:0;",
    "  cursor:pointer;background:none;color:var(--muted);display:flex;align-items:center;justify-content:center}",
    ".copy:hover{color:var(--text);background:var(--surface)}.copy svg{width:17px;height:17px}",
    ".copy.done{color:var(--accent-text)}",
    ".typing{color:var(--muted)}",
    ".typing::after{content:'';display:inline-block;width:1.2em;text-align:left;animation:dots 1.2s steps(4) infinite}",
    "@keyframes dots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}",
    ".label{font-size:12px;font-weight:600;color:var(--label);margin:4px 2px 0;display:flex;align-items:center;gap:6px}",
    ".label svg{width:14px;height:14px;flex:none}",
    ".starters .label + .starter{margin-top:-2px}.starters .starter + .label{margin-top:6px}",
    ".starters{display:flex;flex-direction:column;gap:8px}",
    ".starter{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left;",
    "  border:1px solid var(--border-strong);background:none;color:var(--accent-text);border-radius:12px;",
    "  padding:10px 12px;cursor:pointer;font-size:13.5px}",
    ".starter:hover{background:var(--accent-bg);border-color:var(--accent)}",
    ".starter svg{width:16px;height:16px;flex:none}",
    ".starter.email-start{color:var(--muted);border-style:dashed}",
    ".form .err{color:#e5534b;font-size:12.5px}",
    ".sys{margin:12px 0 4px}.bubble > .sys:first-child{margin-top:0}",
    ".sys-tag{display:inline-block;font-size:12px;font-weight:600;padding:1px 10px;border-radius:999px;",
    "  color:var(--accent-text);border:1px solid var(--border-strong)}",
    ".fb{display:flex;align-items:center;gap:4px;margin-top:8px;padding-top:6px;border-top:1px solid var(--border);",
    "  font-size:12.5px;color:var(--muted);flex-wrap:wrap}",
    ".fb-q{margin-right:4px}",
    ".fb-b{background:none;border:1px solid transparent;border-radius:8px;color:var(--muted);cursor:pointer;padding:4px;",
    "  display:inline-flex}",
    ".fb-b:hover{color:var(--accent-text);border-color:var(--border)}.fb-b svg{width:16px;height:16px}",
    ".fb-why{display:flex;flex-direction:column;gap:4px;width:100%}",
    ".fb-why input{font:inherit;font-size:13px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);",
    "  background:var(--bg);color:var(--text)}",
    ".fb-go{display:flex;gap:6px;margin-top:6px}",
    ".fb-send,.fb-skip{font:inherit;font-size:12.5px;border-radius:8px;padding:4px 10px;cursor:pointer}",
    ".fb-send{background:var(--accent);color:var(--on-accent);border:none}",
    ".fb-skip{background:none;color:var(--muted);border:1px solid var(--border)}",
    ".cards{display:flex;flex-direction:column;gap:6px;margin-top:10px}",
    ".card{display:flex;gap:12px;align-items:center;text-decoration:none;color:var(--text);background:var(--card-bg);",
    "  border:1px solid var(--border-strong);border-left:4px solid var(--gold);border-radius:14px;",
    "  padding:10px 12px;font-size:12.5px;line-height:1.4}",
    ".card:hover{border-color:var(--accent);border-left-color:var(--gold)}",
    ".card svg{width:20px;height:20px;flex:none;color:var(--muted)}",
    ".card .body{flex:1;min-width:0}",
    ".card .t{font-weight:600;font-size:13.5px;color:var(--accent-text)}.card .s{color:var(--muted)}",
    ".card .go-ico{width:16px;height:16px;color:var(--accent-text)}",
    ".tag{display:inline-block;white-space:nowrap;font-size:11px;padding:0 7px;border-radius:999px;margin-left:8px;",
    "  border:1px solid var(--border-strong);color:var(--accent-text);font-weight:500}",
    ".followup .bubble{font-size:13px;color:var(--muted);background:none;border:1px solid var(--border);padding:7px 12px}",
    ".nudge .bubble{border:1px dashed var(--border);background:none;color:var(--muted)}",
    ".draft-btn{margin-top:10px;border:1px solid var(--accent);background:none;color:var(--accent-text);",
    "  border-radius:12px;padding:7px 12px;cursor:pointer;font-size:13px;display:inline-flex;align-items:center;gap:6px}",
    ".draft-btn svg{width:15px;height:15px;flex:none}",
    ".form .slack{margin:2px 0 6px;font-size:12.5px;opacity:.85}",
    ".form .to{font-size:12.5px;color:var(--text);margin:-2px 2px 4px}.form .to b{color:var(--accent-text);font-weight:600}",
    ".ico-inline{display:inline-flex;vertical-align:-3px}.ico-inline svg{width:15px;height:15px}",
    ".form{display:flex;flex-direction:column;gap:6px;margin-top:8px}",
    ".form label{font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:3px}",
    ".form input,.form select,.form textarea{width:100%;border:1px solid var(--border);border-radius:10px;",
    "  padding:7px 9px;font-size:13px;background:var(--bg);color:var(--text)}",
    ".form .go,.mail,.bubble a.mail{align-self:flex-start;border:none;background:var(--accent);color:var(--on-accent);",
    "  border-radius:12px;padding:8px 13px;cursor:pointer;font-weight:600;text-decoration:none;display:inline-block}",
    ".foot{display:flex;align-items:center;gap:8px;margin:4px 14px 14px;padding:6px 6px 6px 18px;",
    "  border:1px solid var(--input-border);border-radius:28px;background:var(--surface)}",
    ".foot:focus-within{border-color:var(--accent)}",
    ".foot textarea{flex:1;resize:none;border:none;outline:none;background:none;color:var(--text);font-size:15px;",
    "  padding:9px 0;height:42px;max-height:120px;line-height:1.5}",
    ".foot textarea::placeholder{color:var(--muted)}",
    ".send{flex:none;width:44px;height:44px;border:none;border-radius:50%;background:var(--accent);color:var(--on-accent);",
    "  cursor:pointer;display:flex;align-items:center;justify-content:center}",
    ".send svg{width:20px;height:20px}",
    ".send:disabled{opacity:.5;cursor:default}",
    ".working{display:inline-flex;align-items:center;gap:8px;color:var(--muted)}",
    ".dots{display:inline-flex;gap:4px}.dots i{width:6px;height:6px;border-radius:50%;background:currentColor;",
    "  animation:kdot 1.2s infinite;opacity:.3}.dots i:nth-child(2){animation-delay:.2s}.dots i:nth-child(3){animation-delay:.4s}",
    "@keyframes kdot{0%,80%,100%{opacity:.25}40%{opacity:1}}",
    ".stopped{color:var(--muted);font-size:12.5px;margin:6px 0 0}",
    ".note{font-size:11px;color:var(--muted);text-align:center;padding:8px 12px 10px}",
    "@media (max-width:480px){.panel{right:8px;left:8px;width:auto;bottom:88px;height:calc(100vh - 104px)}",
    "  .teaser{display:none}}",
    "@media (prefers-reduced-motion:reduce){.panel,.teaser{transition:none}.root.busy .strip i{animation:none}.typing::after{animation:none;content:'...'}.dots i{animation:none;opacity:.7}}"
  ].join("\n");

  var ICON = {
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
    thumbUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3"/></svg>',
    thumbDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 13V5a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h3a4 4 0 0 1 4 4v1a2 2 0 0 0 4 0v-5h3a2 2 0 0 0 2-2l-1-5a2 3 0 0 0-2-2h-7a3 3 0 0 0-3 3"/></svg>',
    trending: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>',
    rocket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3-5a9 9 0 0 0 6-8a3 3 0 0 0-3-3a9 9 0 0 0-8 6a6 6 0 0 0-5 3"/><path d="M7 14a6 6 0 0 0-3 6a6 6 0 0 0 6-3"/><circle cx="15" cy="9" r="1"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v5h5"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M8 7h9v9"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>'
  };

  // ---------- widget ----------
  function init(opts) {
    opts = opts || {};
    var api = (opts.apiUrl || "").replace(/\/$/, "");
    if (!api) { console.error("KSLChat: apiUrl is required"); return; }
    if (document.getElementById("ksl-chat-root")) return;
    var suggestions = (Array.isArray(opts.suggestions) ? opts.suggestions : DEFAULT_SUGGESTIONS)
      .filter(function (q) { return typeof q === "string" && q.trim(); })
      .slice(0, 6).map(function (q) { return q.trim().slice(0, 200); });
    var teaserText = opts.teaser === false ? "" : (typeof opts.teaser === "string" ? opts.teaser : "Hi, I'm " + NAME + ". Ask me anything.");
    // shown (with moving dots) while the docs are searched, before the answer starts
    var THINK_MS = typeof opts.thinkMs === "number" ? opts.thinkMs : 1500;
    var SPEAK_MS = 900;
    var STAGE_TEXT = { thinking: "Thinking", searching: "Checking the KSL documents", answering: "Checking the KSL documents",
                       waiting: "Lots of questions right now, one moment" };
    var LONG_CHAT = 8;                 // after this many questions: "This chat is getting long…" (once per chat)
    var longNoted = false, stopCurrent = null;
    function setSendMode(mode) {       // the send button (↑) becomes stop (■) while an answer is on its way
      var stopping = mode === "stop";
      send.innerHTML = stopping ? ICON.stop : ICON.up;
      send.setAttribute("aria-label", stopping ? "Stop" : "Send");
      send.classList.toggle("is-stop", stopping);
      send.disabled = false;
    }
    var IDLE_ASK = opts.idleAskMs || 2 * 60 * 1000, IDLE_END = opts.idleEndMs || 5 * 60 * 1000;

    var host = document.createElement("div");
    host.id = "ksl-chat-root";
    document.body.appendChild(host);
    var shadow = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
    var root = document.createElement("div");
    root.className = "root";
    // Light or dark: the visitor's own choice (the switch in the header), otherwise the docs site's current mode
    // (pydata-sphinx-theme sets <html data-theme="dark|light">, and the widget follows when it changes), otherwise
    // opts.theme, otherwise dark.
    function siteTheme() {
      var t = document.documentElement.getAttribute("data-theme");
      return t === "dark" || t === "light" ? t : null;
    }
    var chosen = get("localStorage", THEME_KEY);
    root.setAttribute("data-theme", chosen || siteTheme() || (opts.theme === "light" ? "light" : "dark"));
    shadow.appendChild(root);
    root.innerHTML =
      '<button class="launcher" type="button" aria-label="Open the ' + NAME + ' chat" aria-expanded="false"></button>' +
      '<div class="teaser" role="status"><span class="ttext"></span>' +
      '<button class="tclose" type="button" aria-label="Hide this message">&times;</button></div>' +
      '<section class="panel" role="dialog" aria-label="' + NAME + '" aria-hidden="true">' +
      '  <div class="head">' +
      '    <div class="hface" aria-hidden="true"></div>' +
      '    <div><div class="title">' + NAME + '</div><div class="sub">' + SUBTITLE + '</div></div>' +
      '    <div class="actions">' +
      '      <button class="icon theme" type="button"></button>' +
      '      <button class="icon new" type="button" aria-label="Start a new chat" title="New chat">' + ICON.restart + '</button>' +
      '      <button class="icon close" type="button" aria-label="Close and end the chat" title="Close">' + ICON.close + '</button>' +
      '    </div></div>' +
      '  <div class="strip" aria-hidden="true"><i style="color:#00a6aa"></i><i style="color:#cdce00"></i>' +
      '<i style="color:#f0b500"></i><i style="color:#f18f00"></i><i style="color:#80715d"></i></div>' +
      '  <div class="tabs" role="tablist">' +
      '    <button class="tab on" type="button" role="tab" aria-selected="true" data-tab="chat">Chat</button>' +
      '    <button class="tab" type="button" role="tab" aria-selected="false" data-tab="popular">Popular</button></div>' +
      '  <div class="msgs" role="tabpanel" aria-live="polite"></div>' +
      '  <div class="pop" role="tabpanel" hidden></div>' +
      '  <div class="foot"><textarea rows="1" placeholder="Message ' + NAME + '…" aria-label="Your question"></textarea>' +
      '  <button class="send" type="button" aria-label="Send">' + ICON.up + '</button></div>' +
      "</section>";

    var $ = function (sel) { return root.querySelector(sel); };
    var launcher = $(".launcher"), panel = $(".panel"), msgs = $(".msgs"), input = $("textarea"), send = $(".send");
    var teaser = $(".teaser"), themeBtn = $(".theme"), pop = $(".pop");
    var launcherFace = makeAvatar(launcher, 64);
    var headFace = makeAvatar($(".hface"), 56);           // Exa in the header, with the same faces as the replies
    var liveFace = null, liveWho = null;
    var history = load();
    var busy = false, faqPromise = null, timers = [], doneTimer = null;

    function setFace(s) {
      launcherFace.setState(s);
      headFace.setState(s);
      if (liveFace) liveFace.setState(s);
      root.classList.toggle("busy", s === "thinking" || s === "replying");   // the colour line pulses
    }
    function load() { try { return JSON.parse(get("sessionStorage", STORE_KEY) || "[]"); } catch (e) { return []; } }
    function save() { put("sessionStorage", STORE_KEY, JSON.stringify(history.slice(-40))); }
    function scroll() { msgs.scrollTop = msgs.scrollHeight; }
    function isOpen() { return panel.classList.contains("open"); }

    // ----- light / dark -----
    function showTheme() {
      var dark = root.getAttribute("data-theme") === "dark";
      themeBtn.innerHTML = dark ? ICON.sun : ICON.moon;
      themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      themeBtn.title = dark ? "Light mode" : "Dark mode";
    }
    if (window.MutationObserver) {
      new MutationObserver(function () {
        if (!get("localStorage", THEME_KEY) && siteTheme()) { root.setAttribute("data-theme", siteTheme()); showTheme(); }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
    themeBtn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      put("localStorage", THEME_KEY, next);
      showTheme();
    });
    showTheme();

    // ----- messages -----
    function wireCopy(el) {
      el.querySelectorAll(".copy").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var code = btn.parentNode.querySelector("code").textContent;
          (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(
            function () {
              btn.innerHTML = ICON.check; btn.classList.add("done"); btn.setAttribute("aria-label", "Copied");
              setTimeout(function () { btn.innerHTML = ICON.copy; btn.classList.remove("done"); btn.setAttribute("aria-label", "Copy"); }, 1500);
            },
            function () { btn.title = "Select the text and copy it"; });
        });
      });
    }
    function stillFace(who) {
      // Earlier replies keep the same 3D BoopFace, standing still (motion="reduce": no blinking or moving).
      // Rows without a face keep the same spacing.
      who.classList.add("still");
      if (who.getAttribute("data-face") !== "1") { who.textContent = ""; return; }
      if (!window.KSLBoopFace || who.querySelector("svg")) return;     // BoopFace unavailable: keep the flat face
      var face = document.createElement("boop-face");
      face.setAttribute("size", "34");
      face.setAttribute("skin", window.KSLBoopFace.skin || "1920");
      if (window.KSLBoopFace.eyes) face.setAttribute("eye-color", window.KSLBoopFace.eyes);
      face.setAttribute("motion", "reduce");
      face.setAttribute("wake-on", "manual");
      who.replaceChildren(face);
    }
    function addRow(role, html, extraClass, live) {
      var row = document.createElement("div");
      row.className = "row " + role + (extraClass ? " " + extraClass : "");
      if (role === "bot") {
        // The assistant's face beside its reply: animated (BoopFace) next to the answer being written,
        // a still face next to earlier replies.
        var who = document.createElement("div");
        who.className = "who";
        who.setAttribute("aria-hidden", "true");
        row.appendChild(who);
        if (live) {
          if (liveWho) stillFace(liveWho);            // the previous answer's face becomes still
          liveWho = who;
          liveFace = makeAvatar(who, 34);
        } else {
          // earlier replies, and the short notes ("Still not working?", "This chat is getting long"), have a still face
          who.setAttribute("data-face", "1");
          stillFace(who);
        }
      }
      var b = document.createElement("div");
      b.className = "bubble";
      b.innerHTML = html;
      row.appendChild(b);
      msgs.appendChild(row);
      wireCopy(b);
      scroll();
      return b;
    }
    function sourceCards(list) {
      var box = document.createElement("div");
      box.className = "cards";
      (list || []).forEach(function (s) {
        if (!s || !linkAllowed(s.url)) return;             // only KSL / KAUST pages become cards
        var a = document.createElement("a");
        a.className = "card"; a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
        a.innerHTML = ICON.book + '<span class="body"><span class="t"></span><br><span class="s"></span>' +
                      '<span class="tagbox"></span></span>' + ICON.out.replace("<svg ", '<svg class="go-ico" ');
        a.querySelector(".t").textContent = s.title || "Documentation page";
        var where = s.section ? s.section : new URL(s.url).hostname;
        a.querySelector(".s").textContent = where;
        if (s.system && s.system !== "general") {
          var tag = document.createElement("span");
          tag.className = "tag";
          tag.textContent = s.system === "Shaheen III and Ibex" ? "Both systems" : s.system;
          a.querySelector(".tagbox").appendChild(tag);
        }
        box.appendChild(a);
      });
      return box.children.length ? box : null;
    }
    function showReply(bubble, reply, sources) {
      bubble.classList.remove("streaming");
      var cards = sourceCards(sources);
      bubble.innerHTML = render(cards ? withoutSources(reply) : reply);
      if (cards) bubble.appendChild(cards);
      wireCopy(bubble);
    }

    // ----- the month's popular questions (GET /faq: approved by KSL) -----
    function loadFaq() {
      if (!faqPromise) {
        faqPromise = fetch(api + "/faq").then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (j) {
            var qs = (Array.isArray(j.questions) ? j.questions : [])
              .filter(function (q) { return typeof q === "string" && q.trim(); });
            // the server's starter questions ("New here?", set by KSL), unless the page passed its own
            var st = (Array.isArray(j.starters) ? j.starters : []).filter(function (q) { return typeof q === "string" && q.trim(); });
            if (!Array.isArray(opts.suggestions) && st.length) suggestions = st.slice(0, 3).map(function (q) { return q.trim().slice(0, 200); });
            return { month: typeof j.month === "string" ? j.month : "", questions: qs.slice(0, 8) };
          })
          .catch(function () { return { month: "", questions: [] }; });
      }
      return faqPromise;
    }
    function monthName(m) {                                // "2026-12" -> "December"
      var parts = /^(\d{4})-(\d{2})$/.exec(m || "");
      if (!parts) return "";
      try { return new Date(+parts[1], +parts[2] - 1, 1).toLocaleString("en", { month: "long" }); } catch (e) { return ""; }
    }
    function questionButton(q, onPick) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "starter";
      var t = document.createElement("span");
      t.textContent = q.slice(0, 200);                      // textContent: never read as HTML
      b.appendChild(t);
      b.insertAdjacentHTML("beforeend", ICON.arrow);
      b.addEventListener("click", function () { if (!busy) onPick(q); });
      return b;
    }
    function askNow(q) {
      // A clicked popular or starter question: its KSL-approved ready answer at once (POST /ready, no search and no
      // model). Without one (not approved yet, or the docs changed under it), it is asked the normal way.
      setTab("chat");
      if (busy) return;
      busy = true;
      fetch(api + "/ready", { method: "POST", headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ question: q }) })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (j) {
          busy = false;
          if (!j || !j.reply) { input.value = q; ask(); return; }
          busy = true;
          clearTimers();
          root.querySelectorAll(".starters, .nudge").forEach(function (el) { if (el.contains(liveWho)) liveWho = null; el.remove(); });
          addRow("user", esc(q));
          var bubble = addRow("bot", "", "", true);
          setFace("replying");                                // speaks briefly, then the answer is there
          setTimeout(function () {
            finishAnswer(bubble, q, j);
            busy = false;
            input.focus(); scroll(); startIdle();
          }, SPEAK_MS);
        });
    }
    function showPopular() {
      pop.innerHTML = "";
      loadFaq().then(function (faq) {
        pop.innerHTML = "";
        var label = document.createElement("div");
        label.className = "label";
        label.innerHTML = ICON.trending;
        if (faq.questions.length) {
          var month = monthName(faq.month);
          label.appendChild(document.createTextNode(month ? "Most asked in " + month : "Most asked this month"));
          pop.appendChild(label);
          faq.questions.forEach(function (q) { pop.appendChild(questionButton(q, askNow)); });
          pop.appendChild(emailButton());
        } else {
          label.appendChild(document.createTextNode("Popular this month"));
          pop.appendChild(label);
          var empty = document.createElement("p");
          empty.className = "empty";
          empty.textContent = "The month's most asked questions show here once the KSL team has checked them. " +
                              "Until then, try one of these:";
          pop.appendChild(empty);
          suggestions.forEach(function (q) { if (typeof q === "string" && q.trim()) pop.appendChild(questionButton(q, askNow)); });
          pop.appendChild(emailButton());
        }
      });
    }
    function setTab(name) {
      var popular = name === "popular";
      root.querySelectorAll(".tab").forEach(function (t) {
        var on = t.getAttribute("data-tab") === name;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      pop.hidden = !popular;
      msgs.hidden = popular;
      if (popular) showPopular(); else scroll();
    }
    root.querySelectorAll(".tab").forEach(function (t) {
      t.addEventListener("click", function () { setTab(t.getAttribute("data-tab")); });
    });

    function showStarters() {
      // The welcome: "New here?" starter questions, a link to the Popular tab (when KSL has approved a list),
      // and "Email the KSL team".
      var box = document.createElement("div");
      box.className = "starters";
      msgs.appendChild(box);
      loadFaq().then(function (faq) {
        var label = document.createElement("div");
        label.className = "label";
        label.innerHTML = ICON.rocket;
        label.appendChild(document.createTextNode("New here?"));
        box.appendChild(label);
        suggestions.forEach(function (q) { if (typeof q === "string" && q.trim()) box.appendChild(questionButton(q, askNow)); });
        if (faq.questions.length) {
          var more = document.createElement("button");
          more.type = "button"; more.className = "starter email-start";
          more.innerHTML = "<span>See what others asked this month</span>" + ICON.trending;
          more.addEventListener("click", function () { setTab("popular"); });
          box.appendChild(more);
        }
        var mail = document.createElement("button");
        mail.type = "button"; mail.className = "starter email-start";
        mail.innerHTML = "<span>Email the KSL team</span>" + ICON.mail;
        mail.addEventListener("click", openEmail);
        box.appendChild(mail);
        scroll();
      });
    }



    function openEmail() {
      // "Email the KSL team" (welcome) and "Draft an email" (Popular tab): the email form in the chat, empty
      if (busy) return;
      setTab("chat");
      var bubble = addRow("bot", render("Sure. Choose who to send it to and add what you can below, and the draft " +
                                        "opens in your email app. Nothing is sent until you press send there."), "", false);
      emailForm(bubble, true);
      scroll();
    }
    function emailButton() {
      var b = document.createElement("button");
      b.type = "button"; b.className = "starter email-start";
      b.innerHTML = "<span>Draft an email</span>" + ICON.mail;
      b.addEventListener("click", openEmail);
      return b;
    }

    function showHistory() {
      msgs.innerHTML = "";
      if (!history.length) {
        addRow("bot", render(WELCOME), "", true);   // the face says hi
        showStarters();
      }
      history.forEach(function (t) {
        if (t.role === "user") addRow("user", esc(t.content));
        else showReply(addRow("bot", ""), t.content, t.sources);
      });
    }

    // ----- quiet chats: ask once, then end -----
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function startIdle() {
      clearTimers();
      if (!history.length) return;
      timers.push(setTimeout(function () {
        if (!isOpen() || busy) return;
        addRow("bot", render("Are you still there? Ask another question, or close the chat when you're done."), "nudge", true);
        setFace("nudge");
        timers.push(setTimeout(function () {
          if (!isOpen() || busy) return;
          endChat();
          addRow("bot", render("This chat ended because it was quiet for a while. Ask a new question any time."), "nudge", true);
          setFace("ended");
        }, IDLE_END));
      }, IDLE_ASK));
    }
    function endChat() {
      clearTimers();
      liveFace = null; liveWho = null;
      history = []; longNoted = false;
      drop("sessionStorage", STORE_KEY);
      msgs.innerHTML = "";
    }

    function realQuestions() {
      // the visitor's real questions (answered or refused), not "yes", "mmm" or "thanks"
      var out = [];
      for (var i = 0; i + 1 < history.length; i++) {
        var q = history[i], a = history[i + 1];
        if (q.role === "user" && a.role === "assistant" && /^(answer|partial|refusal)$/.test(a.kind || "answer")) {
          out.push({ role: "user", content: q.content }, { role: "assistant", content: a.content, sig: a.sig || "" });
        }
      }
      return out.slice(-20);
    }
    function emailForm(bubble, opened, prefill) {
      var btn = document.createElement("button");
      btn.className = "draft-btn"; btn.type = "button"; btn.textContent = "Draft an email to the helpdesk";
      bubble.appendChild(btn);
      if (opened) build(); else btn.addEventListener("click", build);
      function build() {
        btn.remove();
        var asked = realQuestions().filter(function (t) { return t.role === "user"; });
        var f = document.createElement("div");
        f.className = "form";
        // "Send to" first: the team and its address (the server picks the same address from the choice)
        f.innerHTML =
          '<label>Send to<select name="system">' +
          '<option value="Ibex">Ibex team</option>' +
          '<option value="Shaheen III">Shaheen III team</option>' +
          '<option value="">General KSL support</option></select></label>' +
          '<p class="to">To: <b></b></p>' +
          '<p class="slack" hidden>Quick question? Ask on the <a href="' + IBEX_SLACK + '" target="_blank" rel="noopener noreferrer">Ibex Slack channel</a>.</p>' +
          '<label>What do you need help with?<textarea name="problem" rows="2" maxlength="1000"></textarea></label>' +
          '<label>Partition or filesystem<input name="where" maxlength="200"></label>' +
          '<label>Job ID<input name="job_id" maxlength="50"></label>' +
          '<label>Exact error message<textarea name="error" rows="2" maxlength="2000"></textarea></label>' +
          '<label>Modules loaded<input name="modules" maxlength="500"></label>' +
          '<label>What you already tried<input name="tried" maxlength="1000"></label>' +
          '<button class="go" type="button">Create the draft</button>';
        bubble.appendChild(f);
        // Under a refusal or partial answer, the question it could not answer is the problem: filled in.
        // Opened on request ("contact KSL", the welcome button): empty, the visitor writes what they need, and the
        // draft holds only what they typed (earlier questions may have been answered already).
        var problem = f.querySelector("[name=problem]");
        if (prefill && prefill.problem) problem.value = String(prefill.problem).slice(0, 1000);
        else if (!opened && asked.length) problem.value = asked[asked.length - 1].content.slice(0, 1000);
        else problem.placeholder = "Describe what you need help with";
        var sys = f.querySelector("[name=system]"), slack = f.querySelector(".slack"), to = f.querySelector(".to b");
        sys.value = prefill && (prefill.system === "Ibex" || prefill.system === "Shaheen III") ? prefill.system : "";
        function showTo() {
          to.textContent = sys.value === "Ibex" ? "ibex@hpc.kaust.edu.sa" : "help@hpc.kaust.edu.sa";
          slack.hidden = sys.value !== "Ibex";                 // Ibex users can also ask on Slack
        }
        sys.addEventListener("change", showTo);
        showTo();
        problem.addEventListener("input", function () { var e = f.querySelector(".err"); if (e) e.remove(); });
        scroll();
        f.querySelector(".go").addEventListener("click", function () {
          if (!problem.value.trim()) {
            if (!f.querySelector(".err")) problem.insertAdjacentHTML("afterend", '<span class="err">Write what you need help with first.</span>');
            problem.focus();
            return;
          }
          var body = { history: opened && !(prefill && prefill.problem) ? [] : realQuestions() };
          f.querySelectorAll("input,select,textarea").forEach(function (el) { body[el.name] = el.value; });
          fetch(api + "/email-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (d) {
              if (!/^mailto:(ibex|help)@hpc\.kaust\.edu\.sa\?/.test(d.mailto)) throw new Error("bad draft");
              f.innerHTML = "<p><strong>To:</strong> " + esc(d.to) + "<br><strong>Subject:</strong> " + esc(d.subject) + "</p>" +
                '<div class="code draft"><pre><code>' + esc(d.body) + "</code></pre></div>" +
                '<a class="mail" href="' + esc(d.mailto) + '">Open in my email app</a>' +
                "<p>" + (/jobscript is attached/.test(d.body) ? "Attach your jobscript before sending. " : "") +
                "Nothing is sent until you press send in your email app.</p>";
              scroll();
            })
            .catch(function () { f.insertAdjacentHTML("beforeend", "<p>Could not create the draft. Please email the helpdesk directly.</p>"); });
        });
      }
    }

    // ----- asking: stream the answer, fall back to one reply -----
    function finishAnswer(bubble, text, j) {
      showReply(bubble, j.reply, j.sources);
      if (j.kind === "email")                               // "draft an email to KSL": the form, open at once,
        emailForm(bubble, true, { system: j.system === "Ibex" || j.system === "Shaheen III" ? j.system : "" });
      else if (j.email_tips && j.email_tips.length) emailForm(bubble);
      if (j.request_id) feedbackRow(bubble, j.request_id);
      // "Still stuck?" only when the visitor keeps asking about the same topic: this answer's top docs pages
      // repeat a page from one of the last two answers (and the line was not just shown).
      var pages = j.pages || [], recent = history.filter(function (t) { return t.role === "assistant"; }).slice(-2);
      var repeated = pages.some(function (p) { return recent.some(function (t) { return (t.pages || []).indexOf(p) >= 0; }); });
      var showHelp = j.followup && repeated && !(recent.length && recent[recent.length - 1].helped);
      history.push({ role: "user", content: text },
                   { role: "assistant", content: j.reply, sig: j.sig, sources: j.sources, pages: pages, helped: !!showHelp,
                     kind: j.kind });
      save();
      setFace(j.kind === "refusal" ? "refused" : "done");
      if (!longNoted && history.filter(function (t) { return t.role === "user"; }).length >= LONG_CHAT) {
        longNoted = true;                                     // once per chat
        setTimeout(function () {
          if (isOpen() && history.length) {
            addRow("bot", "<p>This chat is getting long. For a new topic, start a new chat with " +
                   '<span class="ico-inline" aria-label="New chat">' + ICON.restart + "</span>.</p>", "followup");
            scroll();
          }
        }, showHelp ? 2400 : 1200);
      }
      if (showHelp) {
        setTimeout(function () {
          if (!isOpen() || !history.length) return;
          var line = String(j.followup), ibex = /Ibex team/.test(line);
          var b = addRow("bot", render(line), "followup");
          var btn = document.createElement("button");
          btn.className = "draft-btn"; btn.type = "button";
          btn.innerHTML = ICON.mail + "<span>" + (ibex ? "Email the Ibex team" : "Email the KSL support team") + "</span>";
          b.appendChild(btn);
          btn.addEventListener("click", function () {   // the form, with the question they keep asking filled in
            btn.remove();
            emailForm(b, true, { problem: text, system: ibex ? "Ibex" : (j.system === "Shaheen III" ? "Shaheen III" : "") });
          });
          scroll();
        }, 1200);
      }
      clearTimeout(doneTimer);
      doneTimer = setTimeout(function () { setFace("idle"); }, 2500);
    }
    function feedbackRow(bubble, rid) {
      // "Was this helpful?" thumbs up / down under a real answer. Sends only the request ID, the rating and an
      // optional comment (never the question again); each answer can be rated once.
      var row = document.createElement("div");
      row.className = "fb";
      row.innerHTML = '<span class="fb-q">Was this helpful?</span>' +
        '<button type="button" class="fb-b" data-r="up" aria-label="Helpful">' + ICON.thumbUp + '</button>' +
        '<button type="button" class="fb-b" data-r="down" aria-label="Not helpful">' + ICON.thumbDown + '</button>';
      bubble.appendChild(row);
      function send(rating, comment) {
        row.innerHTML = '<span class="fb-q">Thanks for the feedback.</span>';
        fetch(api + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
                                   body: JSON.stringify({ request_id: rid, rating: rating, comment: comment || "" }) })
          .catch(function () { /* feedback is best effort */ });
      }
      row.querySelector('[data-r="up"]').addEventListener("click", function () { send("up"); });
      row.querySelector('[data-r="down"]').addEventListener("click", function () {
        row.innerHTML = '<label class="fb-why">What was wrong? (optional)' +
          '<input type="text" maxlength="300" placeholder="Wrong system, out of date, didn\'t answer my question"></label>' +
          '<div class="fb-go"><button type="button" class="fb-send">Send</button>' +
          '<button type="button" class="fb-skip">Skip</button></div>';
        var box = row.querySelector("input");
        box.focus();
        row.querySelector(".fb-send").addEventListener("click", function () { send("down", box.value.trim()); });
        row.querySelector(".fb-skip").addEventListener("click", function () { send("down"); });
        box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); send("down", box.value.trim()); } });
        scroll();
      });
    }
    function failAnswer(bubble, message) {
      bubble.classList.remove("streaming");
      bubble.innerHTML = "<p>" + esc(String(message || "The assistant is not available right now. Please try again later.")) + "</p>";
      setFace("error");
      clearTimeout(doneTimer);
      doneTimer = setTimeout(function () { setFace("idle"); }, 2500);
    }
    function jsonOrError(r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.detail || "The assistant is not available right now. Please try again later.");
        return j;
      });
    }
    function askOnce(body, signal) {
      return fetch(api + "/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: body,
                                    signal: signal })
        .then(jsonOrError);
    }
    function askStream(body, onDelta, onStage, signal) {
      // Resolves with the final reply JSON. Rejects with {fallback:true} if streaming is not possible at all.
      // signal: pressing stop aborts the request; the server then stops the model (the GPU is free again).
      return fetch(api + "/chat/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: body,
                                           signal: signal })
        .then(function (r) {
          if (!r.ok) return jsonOrError(r);
          if (!r.body || !r.body.getReader || !window.TextDecoder) throw { fallback: true };
          var reader = r.body.getReader(), decoder = new TextDecoder(), buf = "", final = null, failed = null;
          function handle(block) {
            var name = "message", data = "";
            block.split("\n").forEach(function (line) {
              if (line.indexOf("event:") === 0) name = line.slice(6).trim();
              else if (line.indexOf("data:") === 0) data += line.slice(5).trim();
            });
            var j; try { j = JSON.parse(data || "{}"); } catch (e) { return; }
            if (name === "delta" && typeof j.text === "string") onDelta(j.text);
            else if (name === "stage" && typeof j.stage === "string") onStage(j.stage);
            else if (name === "done") final = j;
            else if (name === "error") failed = j.detail;
          }
          function pump() {
            return reader.read().then(function (res) {
              if (res.value) {
                buf += decoder.decode(res.value, { stream: true });
                var parts = buf.split("\n\n");
                buf = parts.pop();
                parts.forEach(handle);
              }
              if (!res.done) return pump();
              if (buf.trim()) handle(buf);
              if (final) return final;
              throw new Error(failed || "The answer was interrupted. Please try again.");
            });
          }
          return pump();
        });
    }

    function ask() {
      var text = input.value.trim();
      if (!text || busy) return;
      if (!pop.hidden) setTab("chat");                    // typed on the Popular tab: the answer shows in Chat
      busy = true; input.value = ""; input.style.height = "";
      clearTimers();
      root.querySelectorAll(".starters, .nudge").forEach(function (el) { if (el.contains(liveWho)) liveWho = null; el.remove(); });
      addRow("user", esc(text));
      // While working: three dots and a short phrase that follows the server's stages
      // ("Thinking" while it decides what the message is, "Checking the docs" while it searches).
      var bubble = addRow("bot", '<span class="working"><span class="dots"><i></i><i></i><i></i></span>' +
                                 '<span class="phrase">' + esc(STAGE_TEXT.thinking) + "</span></span>", "", true);
      function onStage(stage) {
        var ph = bubble.querySelector(".phrase");
        if (ph && STAGE_TEXT[stage]) ph.textContent = STAGE_TEXT[stage];
      }
      setFace("thinking");
      // The send button becomes a stop button while the answer is on its way.
      var ctrl = window.AbortController ? new AbortController() : null, stoppedByUser = false;
      setSendMode("stop");
      stopCurrent = function () {
        if (stoppedByUser) return;
        stoppedByUser = true;
        if (ctrl) ctrl.abort();
      };
      var body = JSON.stringify({ message: text, history: history.slice(-20).map(function (t) {
        return t.role === "user" ? { role: "user", content: t.content } : { role: "assistant", content: t.content, sig: t.sig || "" };
      }), greet: false });
      // The thinking face (eyes crossing) shows for at least THINK_MS, even when the docs are found quickly,
      // so it is seen; the answer text then starts streaming with the speaking face.
      var raw = "", started = false, finished = false, held = null, holdUntil = Date.now() + THINK_MS, drawn = 0;
      function show() {
        held = null;
        if (finished) return;
        if (!started) { started = true; setFace("replying"); }
        // formatted while it arrives (lists, code blocks, bold), redrawn at most every 80 ms
        var now = Date.now();
        if (now - drawn < 80) { held = setTimeout(show, 80 - (now - drawn)); return; }
        drawn = now;
        bubble.innerHTML = render(streamedText(raw));
        scroll();
      }
      askStream(body, function (piece) {
        raw += piece;
        if (held) return;                                   // a redraw is already scheduled
        if (Date.now() >= holdUntil) show();
        else held = setTimeout(show, holdUntil - Date.now());
      }, onStage, ctrl && ctrl.signal)
        .catch(function (e) {
          if (e && e.fallback && !started && !stoppedByUser) return askOnce(body, ctrl && ctrl.signal);
          throw e;
        })
        .then(function (j) {
          var wait = Math.max(0, holdUntil - Date.now());
          return new Promise(function (ok) { setTimeout(ok, wait); }).then(function () {
            finished = true; clearTimeout(held);
            if (started) { finishAnswer(bubble, text, j); return; }
            setFace("replying");                            // a short reply that did not stream: speak it briefly
            return new Promise(function (ok) { setTimeout(ok, SPEAK_MS); }).then(function () { finishAnswer(bubble, text, j); });
          });
        })
        .catch(function (e) {
          finished = true; clearTimeout(held);
          if (stoppedByUser) {
            // Stopped: keep what was written, marked "(stopped)". It is not added to the conversation, and gets no
            // thumbs and no "Still stuck?" (a half answer says nothing useful).
            var so_far = streamedText(raw).trim();
            bubble.innerHTML = (so_far ? render(so_far) : "") +
                               '<p class="stopped">' + (so_far ? "(stopped)" : "Stopped.") + "</p>";
            setFace("idle");
            return;
          }
          failAnswer(bubble, e && e.message);
        })
        .then(function () {
          busy = false; stopCurrent = null; setSendMode("send");
          if (!isOpen()) { endChat(); return; }               // closed while answering: nothing is kept
          input.focus(); scroll(); startIdle();
        });
    }

    // ----- open / close -----
    function hideTeaser(forGood) {
      teaser.classList.remove("show");
      if (forGood) put("sessionStorage", TEASER_KEY, "1");
    }
    function open() {
      hideTeaser(true);
      panel.classList.add("open");
      panel.setAttribute("aria-hidden", "false");
      launcher.setAttribute("aria-expanded", "true");
      launcher.setAttribute("aria-label", "Close the " + NAME + " chat");
      showHistory();
      startIdle();
      input.focus();
    }
    function close() {                                       // closing ends the chat: nothing is kept
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
      launcher.setAttribute("aria-expanded", "false");
      launcher.setAttribute("aria-label", "Open the " + NAME + " chat");
      if (!busy) endChat();
      launcher.focus();
    }
    launcher.addEventListener("click", function () { isOpen() ? close() : open(); });
    $(".close").addEventListener("click", close);
    $(".new").addEventListener("click", function () { if (!busy) { setTab("chat"); endChat(); showHistory(); input.focus(); } });
    send.addEventListener("click", function () { if (busy) { if (stopCurrent) stopCurrent(); } else ask(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); }
      if (e.key === "Escape") close();
    });
    input.addEventListener("input", function () {
      if (history.length && !busy) startIdle();            // typing counts as being there
      input.style.height = "";
      input.style.height = Math.min(input.scrollHeight, 120) + "px";
    });

    // ----- teaser: once per visit, a few seconds after the page opens -----
    if (teaserText && !get("sessionStorage", TEASER_KEY)) {
      $(".ttext").textContent = teaserText;
      setTimeout(function () { if (!isOpen()) teaser.classList.add("show"); }, opts.teaserDelayMs || 4000);
    }
    teaser.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest(".tclose")) { hideTeaser(true); return; }
      open();
    });

    if (history.length) { /* a chat still open from the previous docs page */ open(); }
    setFace("idle");
  }

  window.KSLChat = { init: init, _render: render, _linkAllowed: linkAllowed, _withoutSources: withoutSources };
})();
