/* Femme Soule Theme — content script
   1. Reads your settings and switches the theme on <html> (data-fs="on").
   2. Sets the background picture and how dark it is (CSS variables).
   3. Keeps LeetCode in dark mode while the theme is on.
   4. Adds the corner mascot card and the "Accepted" celebration. */
(function () {
  const root = document.documentElement;
  const url = (p) => chrome.runtime.getURL(p);
  let settings = { ...FS_DEFAULTS };

  const LINES = [
    "no TLE today \u2661",
    "ganbatte~",
    "one more problem?",
    "check the edge cases!",
    "you're doing great \u2661",
    "off-by-one? again?",
    "dp is just recursion with a memory \u2661",
    "hydrate. then code."
  ];

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  /* ---------- apply theme ---------- */
  function apply() {
    if (!settings.enabled) {
      root.removeAttribute("data-fs");
      removeMascot();
      return;
    }
    root.setAttribute("data-fs", "on");
    const bg = fsBgUrl(settings.bg === "random" ? pick(FS_BACKGROUNDS).id : settings.bg);
    root.style.setProperty("--fs-bg", `url("${bg.url}")`);
    root.toggleAttribute("data-fs-tint", bg.tint);
    root.style.setProperty("--fs-dim", String(settings.dim));
    root.style.setProperty("--fs-glass", String(settings.glass));
    forceDark();
    if (settings.mascot) addMascot(); else removeMascot();
    root.toggleAttribute("data-fs-stickers", !!settings.stickers);
    // Gothic UI: the wiki-style fonts, torn frames and brush buttons
    root.toggleAttribute("data-fs-gothic", !!settings.gothic);
    setUiArt();
    if (settings.gothic) loadFonts();
  }

  /* ---------- Gothic UI art (frames, brushes) ----------
     The five textures come from the game wiki. The first time they load we
     keep a copy in chrome.storage.local and use that copy from then on
     (faster, and Gothic UI keeps working if the wiki moves or removes the
     files). The copy is refreshed every two weeks when the wiki answers. */
  const UI_VARS = { dialog: "--fs-ui-dialog", frame: "--fs-ui-frame", brush: "--fs-ui-brush", brushGrey: "--fs-ui-brush-grey", mint: "--fs-ui-mint" };
  const UI_KEY = "fsUiCache", UI_MAX_AGE = 14 * 86400000;
  let uiUrls = null; // blob: URLs made from the saved copy
  function setUiArt() {
    for (const k in UI_VARS) root.style.setProperty(UI_VARS[k], `url("${(uiUrls && uiUrls[k]) || FS_UI[k]}")`);
  }
  async function loadUiArt() {
    const cache = await new Promise((r) => chrome.storage.local.get({ [UI_KEY]: null }, (o) => r(o[UI_KEY])));
    if (cache && cache.files && Object.keys(UI_VARS).every((k) => cache.files[k])) {
      uiUrls = {};
      for (const k in UI_VARS) uiUrls[k] = URL.createObjectURL(await (await fetch(cache.files[k])).blob());
      setUiArt();
      if (Date.now() - cache.t < UI_MAX_AGE) return;
    }
    // (re)download through the wiki's image service, which allows reading the file
    try {
      const files = {};
      for (const k in UI_VARS) {
        const r = await fetch("https://img.wikily.gg/unsafe/" + btoa(FS_UI[k]));
        if (!r.ok) throw new Error("HTTP " + r.status);
        const blob = await r.blob();
        files[k] = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
      }
      chrome.storage.local.set({ [UI_KEY]: { t: Date.now(), files } });
    } catch (e) { console.warn("[Femme Soule] couldn't save the frame art for offline use:", e); }
  }
  loadUiArt();

  // Amarante (headings), Alegreya (titles), Oswald (buttons/nav), Nunito (text)
  function loadFonts() {
    if (document.getElementById("fs-fonts")) return;
    const link = document.createElement("link");
    link.id = "fs-fonts";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Alegreya:wght@500;700;800&family=Amarante&family=Nunito:wght@400;600;700;800&family=Oswald:wght@400;500;600&family=JetBrains+Mono:wght@400;600&display=swap";
    (document.head || document.documentElement).appendChild(link);
  }

  // LeetCode's dark styles hang off a "dark" class on <html>.
  function forceDark() {
    if (settings.enabled && !root.classList.contains("dark")) root.classList.add("dark");
  }
  new MutationObserver(forceDark).observe(root, { attributes: true, attributeFilter: ["class"] });

  /* ---------- leftover solid boxes ----------
     Some LeetCode pages (home, study plans, profile...) paint hard-coded dark
     grays that our CSS rules don't name. This finds any solid dark-gray box
     and tags it, so theme.css can make it see-through:
       data-fs-glass="clear"  big page backgrounds -> fully transparent
       data-fs-glass="panel"  cards and sidebars   -> plum glass
       data-fs-glass="inner"  boxes inside a panel -> faint tint (no stacking) */
  function isSolidGray(cs) {
    const m = cs.backgroundColor.match(/[\d.]+/g);
    if (!m) return false;
    const [r, g, b, a = 1] = m.map(Number);
    return a > 0.5 && r < 80 && Math.abs(r - g) < 8 && Math.abs(g - b) < 8;
  }
  // Floating boxes (surveys, pop-ups, toasts) must stay readable: give them a
  // nearly solid background, whatever colour they had.
  function tagFloating(el, cs) {
    // fixed boxes, or absolute ones layered above the page (menus, dropdowns)
    const z = parseInt(cs.zIndex, 10);
    const floating = cs.position === "fixed" || (cs.position === "absolute" && z >= 10);
    if (!floating) return false;
    // full-screen wrappers behind a dialog (the dimmed backdrop) stay as they are;
    // the dialog box inside them is styled by theme.css
    if ((/(^|\s)inset-0(\s|$)/.test(el.className) || el.classList.contains("z-modal")) && isFullScreen(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 30) return false;                 // tiny badges
    if (r.top <= 8 && r.height < 90) return false;                    // top bars (nav, icon strip)
    if (r.width * r.height > innerWidth * innerHeight * 0.6) return false; // full-screen overlays
    if (!el.textContent.trim()) return false;
    el.setAttribute("data-fs-glass", "popup");
    return true;
  }
  // The nearest fixed layer an element sits in (itself included): pop-ups,
  // drawers, dialogs and their backdrops. Top bars don't count.
  function fixedLayer(el) {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).position !== "fixed") continue;
      const r = a.getBoundingClientRect();
      return r.top <= 8 && r.height < 90 ? null : a;
    }
    return null;
  }
  const isFullScreen = (a) => {
    const r = a.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9;
  };

  /* The one rule: boxes that are part of the page are see-through; anything
     floating above the page (pop-ups, drawers, dialogs, menus, bubbles) is
     solid. Labels are checked again on later scans, because a drawer or
     dialog can be caught half-built (still empty or sliding in). */
  const OWN = "#fs-mascot, #fs-stats, #fs-cheer, #fs-toast, #fs-tip, #fs-pick, #fs-souls";
  function tag(el) {
    const cur = el.getAttribute("data-fs-glass");
    if (cur === "popup" || el.closest(OWN)) return;
    const cs = getComputedStyle(el); // read once per element: this is the costly part
    if (tagFloating(el, cs)) return;
    if (el.closest(".monaco-editor, .cm-editor")) return;
    if (!cur) {
      if (!isSolidGray(cs)) return;
      const r0 = el.getBoundingClientRect();
      if (r0.width < 48 || r0.height < 32) return; // icons, badges, small switches and dividers stay as they are
    }

    // inside a floating layer: the outermost box is the solid pop-up, boxes
    // inside it are subtle inner boxes (buttons get no frame)
    const layer = fixedLayer(el);
    if (layer && !(el === layer && isFullScreen(el))) {
      const inPopup = el.parentElement && el.parentElement.closest('[data-fs-glass="popup"]');
      if (inPopup && layer.contains(inPopup)) {
        el.setAttribute("data-fs-glass", "inner");
      } else if (!el.matches("button, a")) {
        el.setAttribute("data-fs-glass", "popup");
        if (el.offsetWidth >= 220 && el.offsetHeight >= 100) el.setAttribute("data-fs-dialog", "");
      }
      return;
    }
    if (cur) return; // page boxes keep their label

    const r = el.getBoundingClientRect();
    // hover bubbles (like the runtime chart's "x% of solutions used...") sit in
    // an absolute wrapper of the same size: solid like pop-ups
    const p = el.parentElement;
    if (p && r.width < 500 && r.height < 200 && getComputedStyle(p).position === "absolute") {
      const pr = p.getBoundingClientRect();
      if (Math.abs(pr.width - r.width) < 4 && Math.abs(pr.height - r.height) < 4) {
        el.setAttribute("data-fs-glass", "popup");
        return;
      }
    }
    // dialogs that aren't in a fixed layer (rare): marked by role
    const modal = el.closest('[role="dialog"], [role="alertdialog"]');
    if (modal && el.offsetWidth >= 220 && el.offsetHeight >= 100 && !el.matches("button, a") &&
        !(p && p.closest('[data-fs-glass="popup"]'))) {
      el.setAttribute("data-fs-glass", "popup");
      el.setAttribute("data-fs-dialog", "");
      return;
    }
    const big = r.width * r.height > innerWidth * innerHeight * 0.5;
    const inPanel = p && p.closest('[data-fs-glass="panel"], [data-fs-glass="popup"], [data-fs-sheet], .flexlayout__tab');
    el.setAttribute("data-fs-glass", big ? "clear" : inPanel ? "inner" : "panel");
  }
  /* Scanning. Small additions are styled at once (before they paint);
     anything bigger goes on a work list that is worked through in short
     slices while the browser is idle, so a page with thousands of boxes
     never freezes. There is no repeated full-page pass: boxes that change
     colour are caught by watching class/style changes, and labelled boxes
     are re-checked every few seconds (a drawer can be caught half-built). */
  const SCAN_SEL = "div, section, aside, nav, header, main, ul, li, a, button, span";
  let work = [], workAt = 0, working = false;
  const idle = window.requestIdleCallback
    ? (fn) => requestIdleCallback(fn, { timeout: 400 })
    : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 16);
  function queueScan(node) {
    if (node.nodeType !== 1) return;
    work.push(node, ...node.querySelectorAll(SCAN_SEL));
    if (!working) { working = true; idle(drain); }
  }
  function drain(deadline) {
    if (!settings.enabled) { work = []; workAt = 0; working = false; return; }
    while (workAt < work.length && deadline.timeRemaining() > 1) {
      const el = work[workAt++];
      if (el.isConnected) tag(el);
    }
    if (workAt < work.length) { idle(drain); return; }
    work = []; workAt = 0; working = false;
  }
  function scanNow(n) {
    if (!n.isConnected) return;
    tag(n);
    n.querySelectorAll(SCAN_SEL).forEach(tag);
  }
  const SMALL = 60;
  const skipTarget = (n) => n.closest(".monaco-editor, .cm-editor, " + OWN);
  function startScanner() {
    if (!document.body) { document.addEventListener("DOMContentLoaded", startScanner, { once: true }); return; }
    queueScan(document.body);
    new MutationObserver((muts) => {
      if (!settings.enabled) return;
      for (const m of muts) {
        if (m.type === "childList") {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1 || skipTarget(n)) continue;
            if (n.getElementsByTagName("*").length < SMALL) scanNow(n);
            else queueScan(n);
          }
        } else {
          // a box whose class or style changed may have turned grey (or solid)
          const n = m.target;
          if (n.nodeType !== 1 || skipTarget(n)) continue;
          if (n.getElementsByTagName("*").length < SMALL) scanNow(n);
          else queueScan(n);
        }
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    // re-check only boxes that already have a label (a handful, not thousands)
    setInterval(() => {
      if (!settings.enabled) return;
      document.querySelectorAll('[data-fs-glass]:not([data-fs-glass="popup"])').forEach(tag);
    }, 5000);
  }

  /* ---------- mascot ----------
     Drag it anywhere; it remembers where you left it. */
  function addMascot() {
    if (!document.body) { document.addEventListener("DOMContentLoaded", addMascot, { once: true }); return; }
    if (document.getElementById("fs-mascot") || sessionStorage.getItem("fs-mascot-hidden")) return;
    const box = document.createElement("div");
    box.id = "fs-mascot";
    box.innerHTML = `
      <div class="fs-bubble"></div>
      <img alt="" draggable="false" src="${url("images/mascot-" + pick(FS_MASCOTS) + ".webp")}">
      <button class="fs-close" type="button" title="Hide until this tab is closed" aria-label="Hide the mascot until this tab is closed">&times;</button>`;
    const bubble = box.querySelector(".fs-bubble");
    bubble.textContent = pick(LINES);
    box.querySelector(".fs-close").addEventListener("click", () => {
      sessionStorage.setItem("fs-mascot-hidden", "1");
      box.remove();
    });
    chrome.storage.local.get({ mascotPos: null }, ({ mascotPos }) => {
      if (mascotPos) placeMascot(box, mascotPos.x, mascotPos.y);
    });
    makeDraggable(box, () => {
      bubble.textContent = pick(LINES);
      box.classList.remove("fs-wiggle"); void box.offsetWidth; box.classList.add("fs-wiggle");
    });
    document.body.appendChild(box);
  }
  // x, y = fraction of the window (0..1) where the card's centre sits
  function placeMascot(box, x, y) {
    box.style.left = `calc(${x * 100}vw - 48px)`;
    box.style.top = `calc(${y * 100}vh - 48px)`;
    box.style.right = "auto";
    box.style.bottom = "auto";
    box.classList.toggle("fs-left", x < 0.5);
  }
  function makeDraggable(box, onClick) {
    const img = box.querySelector("img");
    img.addEventListener("pointerdown", (e) => {
      const sx = e.clientX, sy = e.clientY;
      let moved = false;
      img.setPointerCapture(e.pointerId);
      const move = (ev) => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        moved = true;
        box.classList.add("fs-dragging");
        placeMascot(box, ev.clientX / innerWidth, ev.clientY / innerHeight);
      };
      const up = (ev) => {
        img.removeEventListener("pointermove", move);
        img.removeEventListener("pointerup", up);
        box.classList.remove("fs-dragging");
        if (moved) {
          const x = Math.min(0.97, Math.max(0.03, ev.clientX / innerWidth));
          const y = Math.min(0.95, Math.max(0.05, ev.clientY / innerHeight));
          placeMascot(box, x, y);
          chrome.storage.local.set({ mascotPos: { x, y } });
        } else onClick();
      };
      img.addEventListener("pointermove", move);
      img.addEventListener("pointerup", up);
    });
  }
  function removeMascot() {
    const m = document.getElementById("fs-mascot");
    if (m) m.remove();
  }

  /* ---------- verdict pop-ups ---------- */
  // Accepted gets the big cheer; the others get a small achievement toast.
  const VERDICTS = [
    { test: /^Wrong Answer/i,          icon: "darling-died", title: "Darling Died",  line: "...D-did I make you drink too much...?" },
    { test: /^Time Limit/i,            icon: "bad-buzz",     title: "Bad Buzz",      line: "Is it hard? Does it hurt?" },
    { test: /^Runtime Error/i,         icon: "cocytus",      title: "Cocytus",       line: "Spit it all out and try again." },
    { test: /^Memory Limit/i,          icon: "99",           title: "99",            line: "This one... isn't it seriously off-limits...?" },
    { test: /^Compile Error/i,         icon: "water",        title: "Water",         line: "There's nothing written on it! Darling, this one's a dud!" },
    { test: /^Output Limit/i,          icon: "pandoras-box", title: "Pandora's Box", line: "Just forget all about it." }
  ];
  let lastCelebrated = 0;
  // The cheer shows at once; the achievements you earned slide in under it a
  // moment later (checking them takes a quick trip to LeetCode).
  function celebrate(slug) {
    const work = slug ? FS_ACH_API.onAccepted(slug).catch((e) => { console.warn("[Femme Soule]", e); return []; }) : Promise.resolve([]);
    if (!settings.enabled || !settings.celebrate) return; // still recorded, just no pop-up
    if (Date.now() - lastCelebrated < 8000) return; // once per submission
    lastCelebrated = Date.now();
    refreshWeek();
    document.getElementById("fs-cheer")?.remove();
    // the Daily: LeetCode's own "Daily Coding Challenge Completed!" pop-up is the
    // celebration (dressed up, with the achievements inside), so no cheer
    if (/envType=daily-question/.test(location.search)) {
      work.then((got) => {
        const show = pickShown(got);
        lastAch = { at: Date.now(), show };
        announce("Accepted. " + show.map((x) => (x.isNew ? "New achievement: " : "") + x.name + ", " + x.line).join(". "));
        const dd = dailyDialog(); if (dd) dressDaily(dd);
      });
      return;
    }
    const pop = document.createElement("div");
    pop.id = "fs-cheer";
    pop.innerHTML = `
      <img alt="" src="${url("images/cheer.webp")}">
      <div class="fs-cheer-text">ACCEPTED \u2661</div>
      <div class="fs-cheer-list"></div>`;
    document.body.appendChild(pop);
    pop.title = "Click or press any key to close";
    // a click, Esc or simply typing again closes it, so it never sits on your code
    const dismiss = () => {
      if (blocked()) return; // that key was for LeetCode's own pop-up
      document.removeEventListener("keydown", dismiss, true);
      if (!pop.isConnected || pop.classList.contains("fs-out")) return;
      pop.classList.add("fs-out"); setTimeout(() => pop.remove(), 600);
    };
    pop.addEventListener("click", dismiss);
    setTimeout(() => document.addEventListener("keydown", dismiss, true), 400);
    // LeetCode's own pop-ups (like "Daily Coding Challenge Completed!") open in
    // the centre too: while one is up, the cheer steps aside to the right so
    // both show at the same time
    let stay = 3600, started = false;
    const tick = setInterval(() => {
      if (!pop.isConnected) return clearInterval(tick);
      pop.classList.toggle("fs-aside", blocked());
      // a Daily solved from elsewhere: once LeetCode's Daily pop-up opens it takes
      // over (with the achievements), and the cheer leaves
      const dd = dailyDialog();
      if (dd) { dressDaily(dd); clearInterval(tick); pop.classList.add("fs-out"); setTimeout(() => pop.remove(), 600); return; }
      if (!started || pop.classList.contains("fs-out")) return;
      stay -= 200;
      if (stay <= 0) { clearInterval(tick); pop.classList.add("fs-out"); setTimeout(() => pop.remove(), 600); }
    }, 200);
    const close = () => { started = true; };
    work.then((got) => {
      const show = pickShown(got);
      const list = pop.querySelector(".fs-cheer-list");
      show.slice(0, 3).forEach((a, i) => {
        const row = document.createElement("div");
        row.className = "fs-cheer-ach" + (a.isNew ? " fs-new" : "");
        row.style.animationDelay = i * 0.25 + "s";
        row.innerHTML = `<img alt=""><span><b></b> \u00b7 <i></i></span>`;
        row.querySelector("img").src = url("images/ach/" + a.id + ".png");
        row.querySelector("b").textContent = (a.isNew ? "NEW \u00b7 " : "") + a.name;
        row.querySelector("i").textContent = a.line;
        list.appendChild(row);
      });
      announce("Accepted. " + show.map((a) => (a.isNew ? "New achievement: " : "") + a.name + ", " + a.line).join(". "));
      if (show.length > 3) {
        const more = document.createElement("div");
        more.className = "fs-cheer-more";
        more.textContent = `+${show.length - 3} more on your profile`;
        list.appendChild(more);
      }
      lastAch = { at: Date.now(), show };
      stay = 3600 + Math.min(show.length, 3) * 700;
      close();
    });
  }
  /* ---- LeetCode's "Daily Coding Challenge Completed!" pop-up, Femme Soule style ----
     We don't know LeetCode's class names for it, so parts are found by their
     text. LeetCode's own text, close button and Friends list keep working; we
     add the plush, Femme's line, the last 7 Dailies as glasses and the
     achievements from this solve. */
  let lastAch = null;
  // First Toast comes with every solve, so only show it when it's alone or new
  function pickShown(got) {
    if (!got.length) got = [FS_ACH.find((a) => a.id === "first-toast")];
    return got.filter((a) => a.id !== "first-toast" || a.isNew || got.length === 1);
  }
  // The pop-up is dressed in the same task LeetCode adds it (a MutationObserver
  // runs before the browser paints), so the old look never shows.
  const DAILY_RE = /Daily Coding Challenge Completed/i;
  function dailyRootFrom(node) {
    if (node.nodeType === 3 ? !node.data.includes("Daily Coding") : node.nodeType !== 1) return null;
    const el = node.nodeType === 3 ? node.parentElement : node;
    // cheap checks first: this runs for every node LeetCode adds
    if (!el || el.getElementsByTagName("*").length > 600 || el.closest(".monaco-editor, " + OWN)) return null;
    if (!(el.textContent || "").includes("Daily Coding Challenge Completed")) return null;
    const t = leafWith(el, DAILY_RE) || el;
    let d = t.closest('dialog, [role="dialog"], [data-fs-dialog]');
    if (!d) for (let a = t; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.position === "fixed" || cs.position === "absolute" && parseInt(cs.zIndex, 10) >= 10) { d = a; break; }
    }
    return d;
  }
  new MutationObserver((muts) => {
    if (!settings.enabled) return;
    for (const m of muts) {
      // something added inside a pop-up we already dressed (e.g. the coin animation loading late)
      const inside = m.target.nodeType === 1 ? m.target.closest("[data-fs-daily]") : m.target.parentElement && m.target.parentElement.closest("[data-fs-daily]");
      if (inside) { hideCoin(inside); continue; }
      const nodes = m.type === "characterData" ? [m.target] : m.addedNodes;
      for (const n of nodes) {
        const d = dailyRootFrom(n);
        if (d) { scanNow(d); dressDaily(d); return; }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  function dailyDialog() {
    for (const d of document.querySelectorAll('dialog[open], [role="dialog"], [data-fs-dialog]')) {
      if (!d.closest(OWN) && /Daily Coding Challenge Completed/i.test(d.textContent) && d.getBoundingClientRect().width > 200) return d;
    }
    return null;
  }
  const leafWith = (root, re) => [...root.querySelectorAll("*")].filter((e) => re.test(e.textContent || "") && ![...e.children].some((c) => re.test(c.textContent || ""))).sort((a, b) => a.textContent.length - b.textContent.length)[0];
  let weekCache = null;
  function refreshWeek() { dailyWeek().then((w) => { weekCache = w; }).catch(() => {}); }
  async function dailyWeek() {
    // the last 7 Daily dates (LeetCode's day is UTC) and whether you solved each
    const all = await new Promise((r) => chrome.storage.local.get(null, r));
    const hist = Object.keys(all).filter((k) => k.startsWith("fsHist_")).map((k) => all[k])[0];
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const slug = hist && hist.daily && hist.daily[d.slice(0, 7)] && hist.daily[d.slice(0, 7)][d];
      const subs = slug && hist.problems[slug] ? hist.problems[slug].subs : [];
      const done = i === 0 || subs.some(([t, c]) => c === "A" && new Date(t * 1000).toISOString().slice(0, 10) === d);
      out.push({ d, done, label: new Date(d + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }) });
    }
    return out;
  }
  // LeetCode's gold coin (a picture or an animation): any big picture that isn't ours
  function hideCoin(dlg) {
    for (const m of dlg.querySelectorAll("img, svg, canvas, video, lottie-player, dotlottie-player")) {
      if (m.closest(".fs-dd-hero, .fs-dd-week, .fs-dd-ach, .fs-dd-hide") || m.classList.contains("fs-dd-icon")) continue;
      const r = m.getBoundingClientRect();
      if (r.width >= 70 && r.height >= 70) m.classList.add("fs-dd-hide");
    }
  }
  function dressDaily(dlg) {
    if (!settings.enabled) return;
    if (dlg.dataset.fsDaily !== "1") {
      dlg.dataset.fsDaily = "1";
      // a coin picture that only gets its size once it has loaded
      dlg.addEventListener("load", () => hideCoin(dlg), true);
      // title: Asmoretto's bottle instead of the green check
      const title = leafWith(dlg, /^\s*Daily Coding Challenge Completed!?\s*$/i);
      if (title) {
        title.classList.add("fs-dd-title");
        const row = title.parentElement;
        row.querySelectorAll(":scope > svg, :scope > img, :scope > div:empty, :scope > span:empty").forEach((x) => { if (!x.contains(title)) x.classList.add("fs-dd-hide"); });
        const ic = document.createElement("img");
        ic.className = "fs-dd-icon"; ic.alt = ""; ic.src = url("images/ach/asmoretto.png");
        title.before(ic);
      }
      // streak: one big number with the plush and Femme's line
      // (on the last Daily of a month LeetCode says "You have been awarded DCC
      // <month>!" instead of the streak; the plush and glasses come either way)
      const streak = leafWith(dlg, /Completion Streak/i);
      const award = !streak && leafWith(dlg, /have been awarded/i);
      const head = streak || award;
      const n = streak && (streak.textContent.match(/\d+/) || [])[0];
      const keep = leafWith(dlg, /Consistency is key/i);
      if (head) {
        let box = head;
        while (box.parentElement && box.parentElement !== dlg && !box.parentElement.contains(keep)) box = box.parentElement;
        const hero = document.createElement("div");
        hero.className = "fs-dd-hero";
        hero.innerHTML = `<img class="fs-dd-plush" alt="" src="${url("images/plush.png")}"><div><div class="fs-dd-num"></div><div class="fs-dd-lab">Dailies in a row</div><div class="fs-dd-line"><b>Femme:</b> \u201cSame time tomorrow, Darling?\u201d</div><div class="fs-dd-sub"></div></div>`;
        if (streak) hero.querySelector(".fs-dd-num").textContent = n || "";
        else {
          // the award line (with LeetCode's coloured badge name) in place of the number
          const a = award.cloneNode(true);
          a.classList.add("fs-dd-award");
          hero.querySelector(".fs-dd-num").replaceWith(a);
          hero.querySelector(".fs-dd-lab").remove();
          hero.querySelector(".fs-dd-line").innerHTML = "<b>Femme:</b> \u201cA whole month with me? See you next month, Darling.\u201d";
        }
        if (keep) hero.querySelector(".fs-dd-sub").textContent = keep.textContent.trim();
        box.before(hero);
        head.classList.add("fs-dd-hide");
        if (keep) keep.classList.add("fs-dd-hide");
        if (streak) hideCoin(dlg);
        // the last 7 Dailies as toast glasses
        const week = document.createElement("div");
        week.className = "fs-dd-week";
        hero.after(week);
        const fill = (days) => {
          week.replaceChildren();
          for (const x of days) {
            const g = document.createElement("div");
            g.className = "fs-dd-gl" + (x.done ? "" : " fs-miss");
            g.title = x.d + (x.done ? ": solved" : ": missed");
            g.innerHTML = `<img alt=""><span></span>`;
            g.querySelector("img").src = url("images/ach/first-toast.png");
            g.querySelector("span").textContent = x.label;
            week.append(g);
          }
        };
        // drawn at once from the cache (no flash), then checked against fresh data
        if (weekCache) fill(weekCache.map((x, i) => (i === 6 ? { ...x, done: true } : x)));
        dailyWeek().then(fill);
      }
      // Time / Streak switch
      for (const b of dlg.querySelectorAll("button, [role=tab], div, span")) {
        if (/^(Time|Streak)$/.test((b.textContent || "").trim()) && !b.children.length) b.classList.add("fs-dd-seg");
      }
    }
    // achievements from this solve, once they're known
    if (!dlg.querySelector(".fs-dd-ach") && lastAch && Date.now() - lastAch.at < 120000) {
      const wrap = document.createElement("div");
      wrap.className = "fs-dd-ach";
      wrap.innerHTML = `<div class="fs-dd-h">Earned with this solve</div>`;
      lastAch.show.slice(0, 3).forEach((a, i) => {
        const row = document.createElement("div");
        row.className = "fs-cheer-ach" + (a.isNew ? " fs-new" : "");
        row.style.animationDelay = i * 0.25 + "s";
        row.innerHTML = `<img alt=""><span><b></b> \u00b7 <i></i></span>`;
        row.querySelector("img").src = url("images/ach/" + a.id + ".png");
        row.querySelector("b").textContent = (a.isNew ? "NEW \u00b7 " : "") + a.name;
        row.querySelector("i").textContent = a.line;
        wrap.append(row);
      });
      if (lastAch.show.length > 3) {
        const more = document.createElement("div");
        more.className = "fs-cheer-more"; more.textContent = `+${lastAch.show.length - 3} more on your profile`;
        wrap.append(more);
      }
      const after = dlg.querySelector(".fs-dd-week") || dlg.querySelector(".fs-dd-hero");
      const friends = leafWith(dlg, /^\s*Friends Check-?in\s*$/i);
      if (after) after.after(wrap);
      else if (friends) friends.parentElement.before(wrap);
      else dlg.append(wrap);
    }
  }

  // is one of LeetCode's own pop-ups open right now?
  function blocked() {
    for (const d of document.querySelectorAll('dialog[open], [role="dialog"], [data-fs-dialog]')) {
      if (d.closest(OWN)) continue;
      const r = d.getBoundingClientRect();
      if (r.width < 300 || r.height < 200) continue;
      // only one that's really on screen: LeetCode keeps some drawers parked
      // off-screen (and empty) until they're opened
      const onScreen = r.left < innerWidth - 100 && r.right > 100 && r.top < innerHeight - 100 && r.bottom > 100;
      const cs = getComputedStyle(d);
      if (onScreen && cs.visibility !== "hidden" && +cs.opacity > 0.1 && d.innerText.trim()) return true;
    }
    return false;
  }
  // One hidden live region for screen readers: verdicts and achievements are
  // read out (the pop-ups themselves are decoration and come and go).
  function announce(text) {
    let r = document.getElementById("fs-announcer");
    if (!r) {
      r = document.createElement("div");
      r.id = "fs-announcer";
      r.setAttribute("role", "status");
      r.setAttribute("aria-live", "polite");
      document.body.appendChild(r);
    }
    r.textContent = "";
    setTimeout(() => { r.textContent = text; }, 50); // a change is what gets announced
  }
  // close after `ms`, but not while the pointer rests on it
  function autoClose(el, ms) {
    let left = ms, start = Date.now(), timer = 0;
    const close = () => { el.classList.add("fs-out"); setTimeout(() => el.remove(), 500); };
    const run = () => { start = Date.now(); timer = setTimeout(close, left); };
    el.addEventListener("mouseenter", () => { clearTimeout(timer); left = Math.max(1200, left - (Date.now() - start)); });
    el.addEventListener("mouseleave", run);
    run();
  }
  function verdictToast(verdict) {
    if (!settings.enabled || !settings.celebrate) return;
    const v = VERDICTS.find((x) => x.test.test(verdict));
    if (!v) return;
    document.getElementById("fs-toast")?.remove();
    const t = document.createElement("div");
    t.id = "fs-toast";
    t.innerHTML = `<img alt="" src="${url("images/ach/" + v.icon + ".png")}"><div><b></b><span></span></div>`;
    t.querySelector("b").textContent = v.title;
    t.querySelector("span").textContent = v.line;
    document.body.appendChild(t);
    announce(`${verdict}. ${v.title}: ${v.line}`);
    autoClose(t, 3800);
  }

  /* ---------- after you press Submit ----------
     Two ways to learn the verdict, and each submit is handled once:
     1. LeetCode's own data: ask for your newest submission on this problem
        every 1.5 s until it has a result. Catches everything (a Time Limit
        Exceeded never shows the result box below) and works on quest pages.
     2. The result box on the page, for an instant Accepted cheer.
     Old results (reopening a submission tab) never count: only a submission
     made after you pressed Submit. */
  let submittedAt = 0;
  let sawOldResultGo = false; // the previous result box has to go away first
  let submitToken = 0, handledToken = 0;
  const SUBMIT_WINDOW = 3 * 60 * 1000; // a verdict must arrive within 3 minutes

  function onSubmit() {
    submittedAt = Date.now();
    sawOldResultGo = false;
    const token = ++submitToken;
    const slug = problemSlug();
    if (slug) setTimeout(() => pollSubmission(token, slug, submittedAt), 1500);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest('[data-e2e-locator="console-submit-button"]')) onSubmit();
  }, true);
  // LeetCode's keyboard shortcut for Submit is Ctrl+Enter (Cmd+Enter on Mac)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) onSubmit();
  }, true);

  function handleVerdict(verdict, token, via) {
    if (token !== submitToken || handledToken === token) return; // already handled, or a newer submit
    handledToken = token;
    submittedAt = 0;
    const slug = problemSlug();
    console.info("[Femme Soule] verdict", verdict, slug, "via", via);
    if (verdict === "Accepted") celebrate(slug);
    else {
      if (slug) FS_ACH_API.onFail(slug, verdict);
      verdictToast(verdict);
    }
  }

  async function pollSubmission(token, slug, since) {
    const Q = `query fsLatest($s: String!) {
      questionSubmissionList(offset: 0, limit: 5, questionSlug: $s) { submissions { statusDisplay timestamp } }
    }`;
    for (let i = 0; i < 120; i++) { // up to ~3 minutes: TLEs can take a while to judge
      if (token !== submitToken || handledToken === token) return;
      try {
        const r = await fetch("/graphql/", {
          method: "POST", credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: Q, variables: { s: slug } })
        }).then((x) => x.json());
        const list = (r.data && r.data.questionSubmissionList && r.data.questionSubmissionList.submissions) || [];
        const mine = list.find((x) => Number(x.timestamp) * 1000 >= since - 10000);
        if (mine && mine.statusDisplay && !/pending|judging/i.test(mine.statusDisplay)) {
          handleVerdict(mine.statusDisplay, token, "leetcode");
          return;
        }
      } catch (e) { /* try again next round */ }
      await new Promise((res) => setTimeout(res, 1500));
    }
  }

  function watchVerdicts() {
    if (!document.body) { document.addEventListener("DOMContentLoaded", watchVerdicts, { once: true }); return; }
    new MutationObserver(() => {
      if (!submittedAt) return;
      if (Date.now() - submittedAt > SUBMIT_WINDOW) { submittedAt = 0; return; }
      const el = document.querySelector('[data-e2e-locator="submission-result"]');
      const verdict = el ? el.textContent.trim() : "";
      if (!verdict || /pending|judging/i.test(verdict)) { sawOldResultGo = true; return; } // still waiting
      if (!sawOldResultGo) return; // this is the old result, still on screen
      handleVerdict(verdict, submitToken, "page");
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- bottle charms ----------
     One rule, everywhere: the biggest cards on a page each get a drink bottle
     tucked behind their top-right corner, handed out in the game's menu order
     from the top of the page down. Same page, same bottles, every visit.
     Not on the problem page, where space is tight. */
  function isProblemPage() { return /^\/problems\//.test(location.pathname); }
  function problemSlug() {
    const m = location.pathname.match(/^\/problems\/([^/]+)/) ||
              location.pathname.match(/^\/quest\/[^/]+\/quiz\/([^/]+)/); // quest quiz pages
    return m ? m[1] : null;
  }
  // Quest quiz pages (/quest/.../quiz/...) are one long page with no panels,
  // so the text and editor sat right on the art. Give the page column a
  // see-through sheet, like the panels elsewhere.
  function markSheet() {
    // profile: a see-through sheet behind the left column, so its small grey
    // text never sits straight on the art
    if (/^\/u\/[^/]+\/?$/.test(location.pathname)) {
      const av = [...document.querySelectorAll('main img[alt="Avatar"]')].find((i) => i.getBoundingClientRect().width >= 60);
      const col = av && av.closest('[class*="min-w-[300px]"]');
      if (col && col.getAttribute("data-fs-sheet") !== "side") col.setAttribute("data-fs-sheet", "side");
      return;
    }
    // problem list and home feed: one see-through sheet behind the centre column
    if (/^\/(problemset\/?.*)?$/.test(location.pathname)) {
      const col = document.querySelector("main > .min-w-0 > .mx-auto.w-full, main > div > .mx-auto.w-full");
      if (col && col.getAttribute("data-fs-sheet") !== "list") {
        document.querySelectorAll('[data-fs-sheet="list"]').forEach((e) => e.removeAttribute("data-fs-sheet"));
        col.setAttribute("data-fs-sheet", "list");
      }
      return;
    }
    if (!/^\/quest\/[^/]+\/quiz\//.test(location.pathname)) return;
    const main = document.querySelector("main");
    if (!main || main.hasAttribute("data-fs-sheet")) return;
    main.setAttribute("data-fs-sheet", "");
    main.querySelectorAll('[data-fs-glass="panel"]').forEach((e) => e.setAttribute("data-fs-glass", "inner"));
  }
  // remember when you opened each problem (for the "solved within 10 minutes" achievement)
  let openedSlug = null;
  function noteOpened() {
    const slug = problemSlug();
    if (slug && slug !== openedSlug) { openedSlug = slug; FS_ACH_API.onOpen(slug); }
    if (!slug) openedSlug = null;
  }
  function placeCharms() {
    const off = !settings.enabled || !settings.stickers || isProblemPage();
    if (off) { document.querySelectorAll(".fs-charm").forEach((c) => c.remove()); return; }
    const cards = [...document.querySelectorAll('[data-fs-glass="panel"], .rounded-lg.shadow-down-01, #fs-stats .fs-st-card')]
      .filter((c) => {
        if (c.closest("#fs-pick, #fs-mascot, #fs-toast, #fs-cheer, .fs-gallery")) return false;
        if (c.parentElement && c.parentElement.closest('[data-fs-glass="panel"], .rounded-lg.shadow-down-01')) return false; // only outer cards
        const r = c.getBoundingClientRect();
        if (r.width <= 240 || r.height <= 160 || c.querySelector(":scope > .fs-corner-bow")) return false;
        // skip cards whose top-right corner already holds something (a badge, a picture sticking out)
        for (const k of c.querySelectorAll("img:not(.fs-charm), svg, [class*='absolute']")) {
          const kr = k.getBoundingClientRect();
          if (kr.width && kr.top < r.top + 6 && kr.right > r.right - 110) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return (ra.top - rb.top) || (ra.left - rb.left);
      })
      .slice(0, 4);
    cards.forEach((card, i) => {
      const bottle = FS_ART.bottles[i % FS_ART.bottles.length];
      let c = card.querySelector(":scope > .fs-charm");
      if (c && c.dataset.name === bottle.name) return;
      if (!c) {
        if (getComputedStyle(card).position === "static") card.style.position = "relative";
        c = document.createElement("img");
        c.className = "fs-charm"; c.alt = "";
        card.appendChild(c);
      }
      c.dataset.name = bottle.name;
      c.title = bottle.name;
      fsSetImg(c, bottle.url, 120);
    });
    // charms on cards that are no longer in the top four go away
    document.querySelectorAll(".fs-charm").forEach((c) => { if (!cards.includes(c.parentElement)) c.remove(); });
  }

  /* ---------- floating souls ----------
     The game's soul wisps drift slowly across the background, behind the panels. */
  function updateSouls() {
    const on = settings.enabled && settings.souls;
    let layer = document.getElementById("fs-souls");
    if (!on) { if (layer) layer.remove(); return; }
    if (layer || !document.body) return;
    layer = document.createElement("div");
    layer.id = "fs-souls";
    FS_ART.souls.forEach((src, i) => {
      const img = document.createElement("img");
      img.alt = ""; fsSetImg(img, src, 160);
      img.style.setProperty("--fs-y", (12 + i * 17) + "vh");
      img.style.setProperty("--fs-dur", (46 + i * 9) + "s");
      img.style.setProperty("--fs-delay", (-i * 13) + "s");
      img.style.setProperty("--fs-size", (54 + (i % 3) * 14) + "px");
      layer.appendChild(img);
    });
    document.body.appendChild(layer);
  }

  /* ---------- Femme's Pick ----------
     A face-down Drunken Deception card. Draw it to get a random problem you
     haven't started, from one of your weakest topics (saved from your profile
     stats; a sensible default list until then). */
  const DEFAULT_WEAK = ["graph", "binary-search", "heap-priority-queue", "bit-manipulation", "monotonic-stack"];
  async function gql(query, variables) {
    const r = await fetch("/graphql/", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
    return r.json();
  }
  async function drawProblem() {
    const { weakTopics } = await new Promise((r) => chrome.storage.local.get({ weakTopics: null }, r));
    const topics = (weakTopics && weakTopics.length ? weakTopics : DEFAULT_WEAK.map((slug) => ({ slug, name: slug.replace(/-/g, " ") }))).slice(0, 5);
    const premium = await gql("query { userStatus { isPremium } }").then((j) => j.data.userStatus.isPremium).catch(() => false);
    for (let tries = 0; tries < 6; tries++) {
      const t = topics[Math.floor(Math.random() * topics.length)];
      const j = await gql(`query fsPick($f: QuestionListFilterInput) { randomQuestion(categorySlug: "", filters: $f) { titleSlug title isPaidOnly difficulty } }`,
        { f: { tags: [t.slug], status: "NOT_STARTED" } });
      const q = j.data && j.data.randomQuestion;
      if (q && (premium || !q.isPaidOnly)) return { topic: t, q };
      console.warn("[Femme Soule] pick try", tries, t.slug, JSON.stringify(j).slice(0, 200));
    }
    return null;
  }
  function buildPick() {
    const box = document.createElement("div");
    box.id = "fs-pick";
    box.innerHTML = `
      <button class="fs-pick-card" type="button" title="Draw a card" tabindex="-1" aria-hidden="true">
        <span class="fs-pick-inner">
          <img class="fs-pick-back" alt="">
          <img class="fs-pick-face" alt="">
        </span>
      </button>
      <div class="fs-pick-text">
        <b>Femme's Pick</b>
        <span class="fs-pick-msg" aria-live="polite">Draw a card: a random problem you haven't started, from your weakest topics.</span>
        <a class="fs-pick-go" hidden></a>
        <button class="fs-pick-draw" type="button">Draw a card</button>
      </div>`;
    fsSetImg(box.querySelector(".fs-pick-back"), FS_ART.cardback, 200);
    const card = box.querySelector(".fs-pick-card"), msg = box.querySelector(".fs-pick-msg");
    const go = box.querySelector(".fs-pick-go"), btn = box.querySelector(".fs-pick-draw");
    let busy = false;
    async function draw() {
      if (busy) return;
      busy = true;
      card.classList.remove("fs-flipped");
      go.hidden = true;
      msg.textContent = "Shuffling...";
      const face = FS_ART.cards[Math.floor(Math.random() * FS_ART.cards.length)];
      fsSetImg(box.querySelector(".fs-pick-face"), face.url, 200);
      const pick = await drawProblem().catch((e) => { console.warn("[Femme Soule] pick failed:", e); return null; });
      card.classList.add("fs-flipped");
      if (pick) {
        msg.textContent = `${face.name} \u00b7 from ${pick.topic.name}`;
        go.textContent = `${pick.q.title} (${pick.q.difficulty}) \u2192`;
        go.href = `/problems/${pick.q.titleSlug}/`;
        chrome.storage.local.set({ fsPickSlug: pick.q.titleSlug }); // for "Goddess Regained"
        go.hidden = false;
        btn.textContent = "Draw again";
      } else {
        msg.textContent = "Couldn't draw a card: LeetCode didn't answer. Check you're signed in, then try again.";
        btn.textContent = "Try again";
      }
      busy = false;
    }
    card.addEventListener("click", draw);
    btn.addEventListener("click", draw);
    return box;
  }
  function placePick() {
    const off = !settings.enabled || !settings.pick;
    const existing = document.getElementById("fs-pick");
    if (off) { if (existing) existing.remove(); return; }
    if (existing && existing.isConnected) return;
    let spot = null, where = "before";
    if (/^\/problemset\/?/.test(location.pathname)) {
      // top of the right-hand column, above the daily-challenge calendar
      const head = [...document.querySelectorAll("main div, div")].find((e) =>
        e.children.length && /^Day\s*\d+/.test(e.textContent.trim()) && e.textContent.trim().length < 40);
      const cal = head && head.closest(".shadow-down-01");
      if (cal) spot = cal.parentElement && cal.parentElement.offsetWidth < 420 ? cal.parentElement : cal;
    } else if (/^\/u\/[^/]+\/?$/.test(location.pathname)) {
      // docked at the foot of the Needs work card: it draws from those topics
      const need = document.querySelector("#fs-stats .fs-st-need");
      if (need) { spot = need.closest(".fs-st-card"); where = "inside"; }
    }
    if (!spot) return;
    const box = buildPick();
    if (where === "inside") {
      const msg = box.querySelector(".fs-pick-msg");
      if (msg) msg.textContent = "Draw a card: a random problem you haven't started, from the top of this list.";
      spot.append(box);
    } else if (where === "after") spot.after(box); else spot.before(box);
  }

  /* ---------- profile page decorations ---------- */
  function decorateProfile() {
    const onProfile = /^\/u\/[^/]+\/?$/.test(location.pathname);
    if (!settings.enabled || !settings.stickers || !onProfile) {
      document.querySelectorAll(".fs-avatar-bow, .fs-standee, .fs-gallery").forEach((e) => e.remove());
      return;
    }
    // the keychain bow sits on the avatar
    // the big profile picture in the page (not the small one in the top bar)
    const avatar = [...document.querySelectorAll('main img[alt="Avatar"]')]
      .find((i) => i.getBoundingClientRect().width >= 60);
    if (avatar && !document.querySelector(".fs-avatar-bow")) {
      const holder = avatar.parentElement;
      if (getComputedStyle(holder).position === "static") holder.style.position = "relative";
      const b = document.createElement("img");
      b.className = "fs-avatar-bow"; b.alt = ""; b.src = url("images/bow.png");
      holder.appendChild(b);
    }
    // an ending illustration in the game's ornate frame, at the bottom of the left column
    if (avatar && !document.querySelector(".fs-gallery")) {
      let col = avatar, found = null;
      while (col && col !== document.body) {
        if (col.offsetWidth >= 220 && col.offsetWidth <= 420 && col.offsetHeight > 500) { found = col; break; }
        col = col.parentElement;
      }
      if (found) found.appendChild(buildGallery());
    }
  }

  function buildGallery() {
    const ends = FS_BACKGROUNDS.filter((b) => b.ending);
    let i = Math.max(0, ends.findIndex((b) => b.id === settings.bg));
    const g = document.createElement("div");
    g.className = "fs-gallery";
    g.innerHTML = `
      <div class="fs-gallery-frame"><img alt=""></div>
      <div class="fs-gallery-plate">
        <button class="fs-gal-prev" type="button" title="Previous ending" aria-label="Previous ending">\u2039</button>
        <div class="fs-gal-text"><b></b><span></span></div>
        <button class="fs-gal-next" type="button" title="Next ending" aria-label="Next ending">\u203a</button>
      </div>
      <button class="fs-gal-use" type="button">Use as background</button>`;
    const show = () => {
      const e = ends[i];
      fsSetImg(g.querySelector("img"), e.url, 520);
      g.querySelector("b").textContent = e.ending;
      const kind = g.querySelector(".fs-gal-text span");
      kind.textContent = e.kind;
      kind.className = /HAPPY/.test(e.kind) ? "fs-happy" : /TRUE/.test(e.kind) ? "fs-true" : "fs-bad";
      const use = g.querySelector(".fs-gal-use");
      use.textContent = settings.bg === e.id ? "Current background \u2661" : "Use as background";
      use.disabled = settings.bg === e.id;
    };
    g.querySelector(".fs-gal-prev").onclick = () => { i = (i + ends.length - 1) % ends.length; show(); };
    g.querySelector(".fs-gal-next").onclick = () => { i = (i + 1) % ends.length; show(); };
    g.querySelector(".fs-gal-use").onclick = () => { chrome.storage.sync.set({ bg: ends[i].id }); settings.bg = ends[i].id; show(); };
    show();
    return g;
  }
  /* ---------- Gothic UI helpers ---------- */
  // mark the left-menu link for the page you're on (LeetCode doesn't)
  function markActiveNav() {
    const path = location.pathname;
    document.querySelectorAll('[class*="_sidebar"] a[href]').forEach((a) => {
      let p;
      try { p = new URL(a.href, location.origin).pathname; } catch (e) { return; }
      const on = p !== "/" && (path === p || path.startsWith(p.endsWith("/") ? p : p + "/"));
      a.toggleAttribute("data-fs-active", on);
    });
  }
  // the frame overlay needs a positioned card; only touch cards that are static
  function prepFrames() {
    if (!settings.enabled || !settings.gothic) return;
    document.querySelectorAll('[data-fs-glass="panel"], .rounded-lg.shadow-down-01').forEach((c) => {
      if (!c.dataset.fsPos) {
        c.dataset.fsPos = "1";
        if (getComputedStyle(c).position === "static") c.style.position = "relative";
      }
    });
  }

  if (/^\/problems\//.test(location.pathname)) setTimeout(refreshWeek, 3000);
  // the plush and glass pictures are fetched once now, so they're ready when the pop-up opens
  [url("images/plush.png"), url("images/ach/first-toast.png"), url("images/ach/asmoretto.png")].forEach((u) => { new Image().src = u; });
  setInterval(() => { noteOpened(); markSheet(); placeCharms(); decorateProfile(); updateSouls(); placePick(); markActiveNav(); prepFrames(); const dd = dailyDialog(); if (dd) dressDaily(dd); }, 1000);

  // Dev helper: lets a page script ask the extension to reload itself after
  // its files change (document.dispatchEvent(new Event("fs-dev-reload"))).
  document.addEventListener("fs-dev-reload", () => {
    try { chrome.runtime.sendMessage({ type: "fs-reload" }); } catch (e) {}
  });

  /* ---------- start ---------- */
  chrome.storage.sync.get(FS_DEFAULTS, (s) => {
    settings = s;
    apply();
    watchVerdicts();
    startScanner();
  });
  // Only real settings (sync) re-apply the theme; the popup's sliders send a
  // live preview through local storage while you drag. Other local writes
  // (achievements, history cache) are ignored here.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") {
      const v = changes.fsLive && changes.fsLive.newValue;
      if (!v || !settings.enabled) return;
      if (v.dim != null) root.style.setProperty("--fs-dim", String(v.dim));
      if (v.glass != null) root.style.setProperty("--fs-glass", String(v.glass));
      return;
    }
    if (area !== "sync") return;
    let hit = false;
    const wasOn = settings.enabled;
    for (const k in changes) if (k in FS_DEFAULTS) { settings[k] = changes[k].newValue; hit = true; }
    if (!hit) return;
    apply();
    if (!wasOn && settings.enabled && document.body) queueScan(document.body); // catch up on what changed while off
  });
})();
