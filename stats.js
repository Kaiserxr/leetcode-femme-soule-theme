/* Femme Soule Theme — extra stats on profile pages (leetcode.com/u/NAME/)
   Asks LeetCode's own data service (/graphql) for the user's numbers, then
   draws a few charts with plain SVG, right under the "submissions in the past
   year" card. LeetCode changes pages without reloading, so we check the
   address every second. */
(function () {
  const DIFF = [
    { key: "Easy", color: "#16a3a3" },
    { key: "Medium", color: "#d99a00" },
    { key: "Hard", color: "#f63737" }
  ];
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const NS = "http://www.w3.org/2000/svg";
  let enabled = true;
  let shownFor = null;   // username we already drew charts for
  let busy = false;

  chrome.storage.sync.get({ stats: true }, (s) => { enabled = s.stats; });
  chrome.storage.onChanged.addListener((c) => {
    if (c.stats) {
      enabled = c.stats.newValue;
      if (!enabled) { document.getElementById("fs-stats")?.remove(); shownFor = null; }
    }
  });

  setInterval(check, 1000);

  function check() {
    const m = location.pathname.match(/^\/u\/([^/]+)\/?$/);
    if (!enabled || !m || busy) return;
    const user = decodeURIComponent(m[1]);
    if (shownFor === user && document.getElementById("fs-stats")) return;
    const anchor = findAnchor();
    if (!anchor) return; // page still loading
    busy = true;
    load(user)
      .then((data) => { draw(data, anchor); shownFor = user; })
      .catch((e) => console.warn("[Femme Soule] stats failed:", e))
      .finally(() => { busy = false; });
  }

  // The card that says "N submissions in the past year"
  function findAnchor() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (/submissions? in the past/i.test(n.textContent)) {
        const card = n.parentElement.closest(".rounded-lg");
        return card ? card.parentElement : null;
      }
    }
    return null;
  }

  /* ---------------- data ---------------- */
  async function load(user) {
    const query = `query fsStats($u: String!) {
      allQuestionsCount { difficulty count }
      matchedUser(username: $u) {
        submitStatsGlobal {
          acSubmissionNum { difficulty count submissions }
          totalSubmissionNum { difficulty count submissions }
        }
        tagProblemCounts {
          advanced { tagName tagSlug problemsSolved }
          intermediate { tagName tagSlug problemsSolved }
          fundamental { tagName tagSlug problemsSolved }
        }
        userCalendar { submissionCalendar streak totalActiveDays }
      }
      userContestRankingHistory(username: $u) { attended rating contest { title startTime } }
    }`;
    const res = await fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables: { u: user } })
    });
    const [json, tagTotals, mySolved] = await Promise.all([
      res.json(),
      loadTagTotals().catch(() => null),
      loadMySolvedTags(user).catch((e) => { console.warn("[Femme Soule] solved list:", e); return null; })
    ]);
    if (!json.data || !json.data.matchedUser) throw new Error("no data");
    json.data.tagTotals = tagTotals;
    json.data.mySolved = mySolved;
    return json.data;
  }

  function gql(query, variables) {
    return fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables })
    }).then((r) => r.json());
  }

  // On YOUR OWN profile (signed in), count solved problems per topic ourselves
  // from your full solved list. That covers topics LeetCode's public profile
  // data leaves out, like Heap and Prefix Sum. Kept for 30 minutes.
  async function loadMySolvedTags(user) {
    const me = await gql("query { userStatus { username isSignedIn } }");
    const st = me.data && me.data.userStatus;
    if (!st || !st.isSignedIn || st.username.toLowerCase() !== user.toLowerCase()) return null;

    const key = "solvedTags_" + st.username;
    const cached = await new Promise((r) => chrome.storage.local.get({ [key]: null }, (o) => r(o[key])));
    if (cached && Date.now() - cached.t < 30 * 60 * 1000) return cached.data;

    const Q = `query fsSolved($f: UserProgressQuestionListInput) {
      userProgressQuestionList(filters: $f) { totalNum questions { titleSlug topicTags { slug } } }
    }`;
    const counts = {};
    let skip = 0, total = Infinity, seen = 0;
    const PAGE = 50;
    while (skip < total && skip < 5000) {
      const j = await gql(Q, { f: { skip, limit: PAGE, questionStatus: "SOLVED" } });
      const list = j.data && j.data.userProgressQuestionList;
      if (!list) return null;
      total = list.totalNum;
      if (!list.questions.length) break;
      for (const q of list.questions) for (const t of q.topicTags) counts[t.slug] = (counts[t.slug] || 0) + 1;
      seen += list.questions.length;
      skip += PAGE;
    }
    const data = { counts, solved: seen };
    chrome.storage.local.set({ [key]: { t: Date.now(), data } });
    return data;
  }

  // How many problems each topic has in total. This list is big (~65 KB) and
  // barely changes, so we keep a copy for a week.
  async function loadTagTotals() {
    const WEEK = 7 * 86400 * 1000;
    const cached = await new Promise((r) => chrome.storage.local.get({ tagTotals: null }, (o) => r(o.tagTotals)));
    if (cached && Date.now() - cached.t < WEEK) return cached.data;
    const res = await fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "query { questionTopicTags { edges { node { name slug questionIds } } } }" })
    });
    const json = await res.json();
    const data = {};
    for (const { node } of json.data.questionTopicTags.edges) {
      data[node.slug] = { name: node.name, total: node.questionIds.length };
    }
    chrome.storage.local.set({ tagTotals: { t: Date.now(), data } });
    return data;
  }

  /* ---------------- drawing ---------------- */
  function draw(d, anchor) {
    document.getElementById("fs-stats")?.remove();
    const u = d.matchedUser;
    const ac = byDiff(u.submitStatsGlobal.acSubmissionNum);
    const tot = byDiff(u.submitStatsGlobal.totalSubmissionNum);
    const all = byDiff(d.allQuestionsCount, "count");
    const cal = JSON.parse(u.userCalendar.submissionCalendar || "{}");
    const totalSubs = Object.values(cal).reduce((a, b) => a + b, 0);
    const activeDays = Object.keys(cal).length;

    const box = el("section", { id: "fs-stats", class: "mt-4" });
    box.innerHTML = `<div class="fs-st-head"><img class="fs-st-logo" alt=""><span>More stats</span> <small>from Femme Soule Theme</small></div>`;
    box.querySelector(".fs-st-logo").src = FS_ART.logo;

    // Headline tiles
    const accAll = pct(ac.All.submissions, tot.All.submissions);
    const tiles = el("div", { class: "fs-st-tiles" });
    tiles.append(
      tile(accAll + "%", "acceptance rate", `${ac.All.submissions} of ${tot.All.submissions} submissions accepted`),
      tile(u.userCalendar.totalActiveDays, "active days", "days with at least one submission (past year)"),
      tile(u.userCalendar.streak, "best streak", "longest run of days in a row"),
      tile(activeDays ? (totalSubs / activeDays).toFixed(1) : "0", "subs / active day", "average submissions on days you code")
    );
    box.append(tiles);

    const grid = el("div", { class: "fs-st-grid" });
    grid.append(
      card("Acceptance by difficulty", acceptanceChart(ac, tot, all), null, true),
      card("When you code", weekdayChart(cal))
    );
    box.append(grid);
    box.append(card("Submissions per week · last 12 months", weeklyChart(cal), "wide"));

    if (d.tagTotals) {
      box.append(card("Needs work · core topics you've solved the smallest share of",
        needsWorkChart(u.tagProblemCounts, d.tagTotals, ac.All.count / all.All.count, d.mySolved), "wide", true));
    }

    const contests = (d.userContestRankingHistory || []).filter((h) => h.attended);
    if (contests.length >= 2) box.append(card("Contest rating", ratingChart(contests), "wide"));

    anchor.after(box);
  }

  function byDiff(list, field) {
    const o = {};
    for (const x of list) o[x.difficulty] = field ? { count: x[field] } : x;
    return o;
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

  /* ---- chart: weakest core topics ----
     For each core interview topic: what share of its problems you've solved.
     Comparing shares (not raw counts) is fair to small topics: 19 of 114
     Backtracking problems is a bigger share than 226 of 2,281 Array ones.
     The dashed line is your share across ALL problems, so bars left of it
     are topics you've done less of than usual. */
  const CORE = [
    "array", "string", "hash-table", "math", "dynamic-programming", "sorting", "greedy",
    "depth-first-search", "breadth-first-search", "binary-search", "tree", "binary-tree",
    "two-pointers", "sliding-window", "stack", "queue", "linked-list", "matrix",
    "bit-manipulation", "backtracking", "graph", "union-find", "trie", "divide-and-conquer",
    "monotonic-stack", "topological-sort", "segment-tree", "binary-indexed-tree",
    "shortest-path", "recursion", "design", "simulation", "bitmask"
  ];
  // Topics LeetCode's public profile data doesn't count; we can only include
  // them when we counted your solved list ourselves (your own profile).
  const EXTRA = ["heap-priority-queue", "prefix-sum", "binary-search-tree", "memoization", "counting"];

  function needsWorkChart(t, totals, avg, mine) {
    let solved = {};
    for (const x of [...t.advanced, ...t.intermediate, ...t.fundamental]) solved[x.tagSlug] = x.problemsSolved;
    // Use our own count only if it agrees with LeetCode's numbers for the
    // topics both know about (guards against a half-loaded or odd list).
    let full = !!(mine && mine.counts);
    if (full) {
      const shared = Object.keys(solved).filter((k) => solved[k] >= 10);
      const agree = shared.filter((k) => (mine.counts[k] || 0) >= solved[k] * 0.8).length;
      if (shared.length && agree < shared.length * 0.8) full = false;
    }
    if (full) solved = mine.counts;
    const rows = (full ? CORE.concat(EXTRA) : CORE)
      .filter((slug) => totals[slug] && totals[slug].total >= 30) // tiny topics would be noisy
      .map((slug) => {
        const n = solved[slug] || 0, total = totals[slug].total;
        return { slug, name: totals[slug].name, n, total, rate: n / total };
      })
      .sort((a, b) => a.rate - b.rate);
    const SHOW = 8;
    // remember the weakest few for Femme's Pick (only from your own profile)
    if (full) chrome.storage.local.set({ weakTopics: rows.slice(0, 5).map((r) => ({ slug: r.slug, name: r.name })) });
    const max = Math.max(avg * 2, ...rows.map((r) => r.rate)) * 1.05;
    const pctTxt = (v) => (v * 100).toFixed(v < 0.1 ? 1 : 0) + "%";

    const wrap = el("div", { class: "fs-st-need" });
    const note = el("div", { class: "fs-st-note" });
    note.innerHTML = `<span class="fs-st-avgkey"></span> your average across all problems: <b>${pctTxt(avg)}</b> · click a topic to practice it`;
    wrap.append(note);
    rows.forEach((r, i) => {
      // severity: how far below your average this topic is
      const ratio = r.rate / avg;
      const sev = ratio < 0.4 ? "fs-sev3" : ratio < 0.75 ? "fs-sev2" : ratio < 1 ? "fs-sev1" : "fs-sev0";
      const row = el("a", { class: "fs-st-nrow fs-stripe " + sev + (i >= SHOW ? " fs-more" : ""), href: `/problem-list/${r.slug}/` });
      row.innerHTML = `<div class="fs-st-hlabel"></div>
        <div class="fs-st-ntrack">
          <div class="fs-st-nfill" style="width:${(r.rate / max) * 100}%"></div>
          <div class="fs-st-avg" style="left:${(avg / max) * 100}%"></div>
        </div>
        <div class="fs-st-nval"><b>${pctTxt(r.rate)}</b> <span>${r.n} / ${r.total}</span></div>`;
      row.querySelector(".fs-st-hlabel").textContent = r.name;
      row.dataset.tip = `${r.name}: ${r.n} of ${r.total} solved (${pctTxt(r.rate)}) · ` +
        (r.rate < avg ? `below your ${pctTxt(avg)} average` : `at or above your ${pctTxt(avg)} average`);
      wrap.append(row);
    });
    if (rows.length > SHOW) {
      const btn = el("button", { class: "fs-st-more", type: "button" });
      const label = () => wrap.classList.contains("fs-open")
        ? "Show less"
        : `See more \u00b7 all ${rows.length} topics`;
      btn.textContent = label();
      btn.addEventListener("click", () => { wrap.classList.toggle("fs-open"); btn.textContent = label(); });
      wrap.append(btn);
    }
    const foot = el("div", { class: "fs-st-foot" });
    foot.innerHTML = `<span class="fs-i">i</span><span></span>`;
    foot.lastChild.textContent = full
      ? `Counted from your full solved list (${mine.solved} problems), so every topic is included.`
      : "Heap, Prefix Sum and a few other topics only show on your own profile while you're signed in.";
    wrap.append(foot);
    return wrap;
  }

  /* ---- chart: acceptance rate per difficulty (bars out of 100%) ---- */
  function acceptanceChart(ac, tot, all) {
    const wrap = el("div", { class: "fs-st-acc" });
    for (const { key, color } of DIFF) {
      const rate = pct(ac[key].submissions, tot[key].submissions);
      const row = el("div", { class: "fs-st-acc-row fs-stripe" });
      row.innerHTML = `
        <div class="fs-st-acc-label"><span class="fs-dot" style="background:${color}"></span>${key}</div>
        <div class="fs-st-track"><div class="fs-st-fill" style="width:${rate}%;background:${color}"></div></div>
        <div class="fs-st-acc-val"><b>${rate}%</b></div>
        <div class="fs-st-acc-sub">${ac[key].count}/${all[key].count} solved · ${ac[key].submissions}/${tot[key].submissions} accepted</div>`;
      row.dataset.tip = `${key}: ${rate}% of submissions accepted`;
      wrap.append(row);
    }
    return wrap;
  }

  /* ---- chart: submissions by weekday ---- */
  function weekdayChart(cal) {
    const sums = [0, 0, 0, 0, 0, 0, 0];
    for (const [ts, n] of Object.entries(cal)) {
      const day = (new Date(ts * 1000).getUTCDay() + 6) % 7; // Monday = 0
      sums[day] += n;
    }
    return vbars(sums.map((v, i) => [DAYS[i], v, `${v} submissions on ${DAYS[i]}s`]), { labelEvery: 1, height: 190, width: 300, gap: 8 });
  }

  /* ---- chart: submissions per week ---- */
  function weeklyChart(cal) {
    const WEEK = 7 * 86400;
    const now = new Date();
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000;
    const thisMonday = today - ((new Date(today * 1000).getUTCDay() + 6) % 7) * 86400;
    const start = thisMonday - 51 * WEEK;
    const weeks = Array.from({ length: 52 }, (_, i) => ({ t: start + i * WEEK, n: 0 }));
    for (const [ts, n] of Object.entries(cal)) {
      const i = Math.floor((ts - start) / WEEK);
      if (i >= 0 && i < 52) weeks[i].n += n;
    }
    const fmt = (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
    const mon = (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
    let lastLabel = -9;
    const rows = weeks.map((w, i) => {
      // label the first week of each month, but never two labels too close together
      const first = i > 0 && mon(w.t) !== mon(weeks[i - 1].t) && i - lastLabel >= 3;
      if (first) lastLabel = i;
      return [first ? mon(w.t) : "", w.n, `Week of ${fmt(w.t)}: ${w.n} submissions`];
    });
    const svg = vbars(rows, { height: 170, gap: 2 });

    // The longest stretch of empty weeks gets Femme (plush) sitting in it
    let best = { start: 0, len: 0 }, run = 0;
    weeks.forEach((w, i) => {
      run = w.n === 0 ? run + 1 : 0;
      if (run > best.len) best = { start: i - run + 1, len: run };
    });
    if (best.len >= 8) {
      const W = 640, H = 170, P = { l: 30, r: 6, t: 10, b: 22 };
      const bw = (W - P.l - P.r) / weeks.length;
      const cx = P.l + (best.start + best.len / 2) * bw;
      const size = Math.min(H - P.t - P.b - 18, best.len * bw * 0.8);
      const img = svgEl("image", {
        href: chrome.runtime.getURL("images/plush.png"),
        x: cx - size / 2, y: H - P.b - size - 2, width: size, height: size,
        preserveAspectRatio: "xMidYMax meet", class: "fs-gap-plush"
      });
      const from = fmt(weeks[best.start].t), to = fmt(weeks[best.start + best.len - 1].t);
      const cap = svgText(cx, P.t + 8, "Femme kept your seat warm \u2661", "middle");
      cap.setAttribute("class", "fs-axis fs-gap-cap");
      const hit = svgEl("rect", { x: P.l + best.start * bw, y: P.t, width: best.len * bw, height: H - P.t - P.b, fill: "transparent" });
      hit.dataset.tip = `No submissions from ${from} to ${to} (${best.len} weeks)`;
      svg.append(img, cap, hit);
    }
    return svg;
  }

  /* ---- chart: contest rating line ---- */
  function ratingChart(list) {
    const W = 640, H = 180, P = { l: 40, r: 12, t: 12, b: 24 };
    const vals = list.map((c) => c.rating);
    const lo = Math.floor(Math.min(...vals) / 50) * 50, hi = Math.ceil(Math.max(...vals) / 50) * 50;
    const x = (i) => P.l + (i / (list.length - 1)) * (W - P.l - P.r);
    const y = (v) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "fs-st-svg" });
    for (const v of [lo, (lo + hi) / 2, hi]) {
      svg.append(svgEl("line", { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: "fs-grid" }));
      svg.append(svgText(P.l - 6, y(v) + 4, Math.round(v), "end"));
    }
    svg.append(svgEl("path", { d: list.map((c, i) => (i ? "L" : "M") + x(i) + "," + y(c.rating)).join(""), class: "fs-line" }));
    list.forEach((c, i) => {
      const date = new Date(c.contest.startTime * 1000).toLocaleDateString();
      const dot = svgEl("circle", { cx: x(i), cy: y(c.rating), r: 4, class: "fs-pt" });
      const hit = svgEl("circle", { cx: x(i), cy: y(c.rating), r: 12, fill: "transparent" });
      hit.dataset.tip = `${c.contest.title} (${date}): ${Math.round(c.rating)}`;
      svg.append(dot, hit);
    });
    return svg;
  }

  /* ---------------- small chart builders ---------------- */
  // Vertical bars: rows = [label, value, tooltip]
  function vbars(rows, { height = 160, gap = 6, labelEvery, width = 640 } = {}) {
    const W = width, H = height, P = { l: 30, r: 6, t: 10, b: 22 };
    const max = Math.max(1, ...rows.map((r) => r[1]));
    const nice = niceMax(max);
    const bw = (W - P.l - P.r) / rows.length;
    const y = (v) => P.t + (1 - v / nice) * (H - P.t - P.b);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "fs-st-svg" });
    for (const v of [0, nice / 2, nice]) {
      svg.append(svgEl("line", { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: "fs-grid" }));
      svg.append(svgText(P.l - 6, y(v) + 4, Math.round(v), "end"));
    }
    rows.forEach(([label, v, tip], i) => {
      const x = P.l + i * bw;
      const h = y(0) - y(v);
      // invisible hover target first (taller than the bar), then the bar itself
      const hit = svgEl("rect", { x, y: P.t, width: bw, height: H - P.t - P.b, fill: "transparent" });
      hit.dataset.tip = tip;
      svg.append(hit);
      if (v > 0) {
        const r = Math.min(4, (bw - gap) / 2, h);
        svg.append(svgEl("path", { d: topRounded(x + gap / 2, y(v), bw - gap, h, r), class: "fs-bar" }));
      }
      if (label) svg.append(svgText(x + (labelEvery ? bw / 2 : 0), H - 6, label, labelEvery ? "middle" : "start"));
    });
    return svg;
  }

  // Horizontal bars: rows = [label, value, unit]
  function hbars(rows) {
    const wrap = el("div", { class: "fs-st-hbars" });
    const max = Math.max(1, ...rows.map((r) => r[1]));
    for (const [label, v, unit] of rows) {
      const row = el("div", { class: "fs-st-hrow" });
      row.innerHTML = `<div class="fs-st-hlabel"></div>
        <div class="fs-st-htrack"><div class="fs-st-hfill" style="width:${(v / max) * 100}%"></div></div>
        <div class="fs-st-hval">${v}</div>`;
      row.querySelector(".fs-st-hlabel").textContent = label;
      row.dataset.tip = `${label}: ${v} ${unit}`;
      wrap.append(row);
    }
    return wrap;
  }

  function niceMax(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
    return v;
  }
  function topRounded(x, y, w, h, r) {
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  function tile(big, label, tip) {
    const t = el("div", { class: "fs-st-tile" });
    t.innerHTML = `<div class="fs-st-big"></div><div class="fs-st-label"></div>`;
    t.firstChild.textContent = big;
    t.lastChild.textContent = label;
    t.dataset.tip = tip;
    return t;
  }
  function card(title, body, extra, bow) {
    const c = el("div", { class: "fs-st-card" + (extra ? " fs-" + extra : "") });
    const h = el("div", { class: "fs-st-title" });
    h.textContent = title;
    c.append(h, body);
    if (bow) {
      const b = el("img", { class: "fs-corner-bow", alt: "", src: chrome.runtime.getURL("images/bow.png") });
      c.append(b);
    }
    return c;
  }
  function el(tag, attrs) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }
  function svgEl(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function svgText(x, y, s, anchor) {
    const t = svgEl("text", { x, y, "text-anchor": anchor, class: "fs-axis" });
    t.textContent = s;
    return t;
  }

  /* ---------------- tooltip (one, shared) ---------------- */
  let tipEl;
  document.addEventListener("mousemove", (e) => {
    const target = e.target.closest && e.target.closest("#fs-stats [data-tip]");
    if (!target) { if (tipEl) tipEl.style.opacity = 0; return; }
    if (!tipEl) { tipEl = el("div", { id: "fs-tip" }); document.body.append(tipEl); }
    tipEl.textContent = target.dataset.tip;
    tipEl.style.opacity = 1;
    const x = Math.min(e.clientX + 14, innerWidth - tipEl.offsetWidth - 8);
    tipEl.style.left = x + "px";
    tipEl.style.top = e.clientY - 36 + "px";
  });
})();
