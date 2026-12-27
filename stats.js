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

  let focus = "interview"; // "interview" or "contest": changes topic importance
  chrome.storage.sync.get({ stats: true, focus: "interview" }, (s) => { enabled = s.stats; focus = s.focus; });
  chrome.storage.onChanged.addListener((c) => {
    if (c.focus) { focus = c.focus.newValue; document.getElementById("fs-stats")?.remove(); shownFor = null; }
    if (c.stats) {
      enabled = c.stats.newValue;
      if (!enabled) { document.getElementById("fs-stats")?.remove(); shownFor = null; }
    }
  });

  setInterval(check, 250);

  // Start fetching as soon as you're on a profile, while LeetCode is still
  // building the page; draw once the spot for our charts exists.
  let pending = null; // { user, promise }
  let failedAt = 0;
  function check() {
    const m = location.pathname.match(/^\/u\/([^/]+)\/?$/);
    if (!enabled || !m || busy) return;
    const user = decodeURIComponent(m[1]);
    if (shownFor === user && document.getElementById("fs-stats")) return;
    if (Date.now() - failedAt < 10000) return; // after an error, wait a bit before retrying
    if (!pending || pending.user !== user) {
      const promise = load(user);
      promise.catch((e) => console.warn("[Femme Soule] stats failed:", e));
      pending = { user, promise };
    }
    const anchor = findAnchor();
    if (!anchor) return; // page still loading
    busy = true;
    const job = pending;
    placeholder(anchor, "loading");
    job.promise
      .then((data) => { draw(data, anchor, user); shownFor = user; })
      .catch(() => { pending = null; failedAt = Date.now(); placeholder(anchor, "error"); })
      .finally(() => { busy = false; if (pending === job) pending = null; });
  }

  // While LeetCode answers, a framed line holds the spot (so nothing jumps in
  // later from nowhere); if it doesn't answer, say so and offer a retry.
  function placeholder(anchor, state) {
    let box = document.getElementById("fs-stats");
    if (box && !box.classList.contains("fs-st-loading")) return;
    if (!box) {
      box = el("section", { id: "fs-stats", class: "mt-4 fs-st-loading", "aria-label": "More stats from Femme Soule Theme" });
      anchor.after(box);
    }
    box.setAttribute("aria-busy", state === "loading" ? "true" : "false");
    const wait = el("div", { class: "fs-st-card fs-st-wait", role: "status" });
    if (state === "loading") {
      wait.innerHTML = `<span class="fs-st-spin" aria-hidden="true"></span><span>More stats \u00b7 loading from LeetCode\u2026</span>`;
    } else {
      wait.innerHTML = `<span>Couldn't load your stats: LeetCode didn't answer. Trying again in a few seconds.</span><button type="button" class="fs-st-more">Try now</button>`;
      wait.querySelector("button").addEventListener("click", () => { failedAt = 0; placeholder(anchor, "loading"); });
    }
    box.replaceChildren(wait);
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

  // On YOUR OWN profile (signed in), go through your full solved list and
  // score every topic ourselves. Each solved problem is worth:
  //   difficulty weight (Easy 1, Medium 2.5, Hard 5)
  //   x cleanliness (fewer submissions = cleaner; never below 0.6)
  //   x recency (fades from 100% toward a 40% floor, half-way after 60 days)
  // Old solves fade but never vanish: you don't forget everything after a
  // couple of months. This also covers topics LeetCode's public profile data
  // leaves out, like Heap and Prefix Sum. Kept for 30 minutes.
  const DIFF_W = { EASY: 1, MEDIUM: 2.5, HARD: 5 };
  const HALF_LIFE_DAYS = 60;
  const RECENCY_FLOOR = 0.4;
  const CLEAN_FLOOR = 0.6;
  function problemValue(q, now) {
    const w = DIFF_W[q.difficulty] || 1;
    const c = Math.max(CLEAN_FLOOR, 1 / Math.sqrt(Math.max(1, q.numSubmitted || 1)));
    const t = Date.parse(q.lastSubmittedAt);
    const days = isNaN(t) ? 365 : Math.max(0, (now - t) / 86400000);
    const r = RECENCY_FLOOR + (1 - RECENCY_FLOOR) * Math.pow(0.5, days / HALF_LIFE_DAYS);
    return { v: w * c * r, t: isNaN(t) ? 0 : t };
  }

  async function loadMySolvedTags(user) {
    const me = await gql("query { userStatus { username isSignedIn } }");
    const st = me.data && me.data.userStatus;
    if (!st || !st.isSignedIn || st.username.toLowerCase() !== user.toLowerCase()) return null;

    const key = "solvedTags2_" + st.username;
    const cached = await new Promise((r) => chrome.storage.local.get({ [key]: null }, (o) => r(o[key])));
    const age = cached ? Date.now() - cached.t : Infinity;
    if (age < 30 * 60 * 1000) return cached.data;               // fresh: use it
    if (age < 7 * 86400 * 1000) {                               // a bit old: show it now,
      fetchSolved(key).catch((e) => console.warn("[Femme Soule] refresh:", e)); // refresh for next time
      return cached.data;
    }
    return fetchSolved(key);                                    // nothing saved: wait for it
  }

  // Your whole solved list. The first page says how many there are; the rest
  // are fetched all at once (one by one took ~4 s for 400 problems).
  async function fetchSolved(key) {
    const Q = `query fsSolved($f: UserProgressQuestionListInput) {
      userProgressQuestionList(filters: $f) {
        totalNum
        questions { titleSlug difficulty lastSubmittedAt numSubmitted topicTags { slug } }
      }
    }`;
    const PAGE = 100;
    const page = (skip) => gql(Q, { f: { skip, limit: PAGE, questionStatus: "SOLVED" } }).then((j) => {
      const list = j.data && j.data.userProgressQuestionList;
      if (!list) throw new Error("solved list unavailable");
      return list;
    });
    const first = await page(0);
    const total = Math.min(first.totalNum, 5000);
    const rest = [];
    for (let skip = PAGE; skip < total; skip += PAGE) rest.push(page(skip));
    const pages = [first, ...(await Promise.all(rest))];

    const counts = {}, topics = {};
    const now = Date.now();
    const seenSlugs = new Set();
    for (const list of pages) for (const q of list.questions) {
      if (seenSlugs.has(q.titleSlug)) continue; // pages can overlap if you solve one mid-fetch
      seenSlugs.add(q.titleSlug);
      const { v, t } = problemValue(q, now);
      const d = (q.difficulty || "EASY")[0].toLowerCase(); // e / m / h
      for (const tag of q.topicTags) {
        counts[tag.slug] = (counts[tag.slug] || 0) + 1;
        const o = topics[tag.slug] || (topics[tag.slug] = { S: 0, e: 0, m: 0, h: 0, last: 0 });
        o.S += v;
        o[d] = (o[d] || 0) + 1;
        if (t > o.last) o.last = t;
      }
    }
    const data = { counts, topics, solved: seenSlugs.size };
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
  function draw(d, anchor, shownUser) {
    document.getElementById("fs-stats")?.remove();
    const u = d.matchedUser;
    const ac = byDiff(u.submitStatsGlobal.acSubmissionNum);
    const tot = byDiff(u.submitStatsGlobal.totalSubmissionNum);
    const all = byDiff(d.allQuestionsCount, "count");
    const cal = JSON.parse(u.userCalendar.submissionCalendar || "{}");
    const totalSubs = Object.values(cal).reduce((a, b) => a + b, 0);
    const activeDays = Object.keys(cal).length;

    const box = el("section", { id: "fs-stats", class: "mt-4" });
    box.setAttribute("aria-label", "More stats from Femme Soule Theme");
    box.innerHTML = `<div class="fs-st-head"><img class="fs-st-logo" alt=""><h2>More stats</h2> <small>from Femme Soule Theme</small></div>`;
    fsSetImg(box.querySelector(".fs-st-logo"), FS_ART.logo, 240);

    // Headline tiles
    const accAll = pct(ac.All.submissions, tot.All.submissions);
    const tiles = el("div", { class: "fs-st-tiles" });
    tiles.append(
      tile(accAll + "%", "acceptance rate", `${ac.All.submissions} of ${tot.All.submissions} submissions accepted`),
      tile(currentStreak(cal) + (currentStreak(cal) === 1 ? " day" : " days"), "current streak", "days in a row with a submission, up to today"),
      tile(lastDays(cal, 7), "submissions this week", "submissions in the last 7 days"),
      tile(activeDays ? (totalSubs / activeDays).toFixed(1) : "0", "submissions per active day", "average submissions on the days you code")
    );
    box.append(tiles);
    if (d.tagTotals) {
      const need = card("Needs work \u00b7 what to drill next", needsWorkChart(u.tagProblemCounts, d.tagTotals, d.mySolved, focus), "wide", true);
      need.classList.add("fs-lead");
      box.append(need);
    }

    // Below the lead block, the supporting cards come in pairs where they fit.
    // records, first-try rate and the day x time table come from your saved full
    // history (own profile only); they fill in once the history has been read
    const accCard = card("Acceptance by difficulty", acceptanceChart(ac, tot, all), null, true);
    const whenCard = card("When you code", weekdayChart(cal));
    const pair = (...cards) => { const g = el("div", { class: "fs-st-grid" }); g.append(...cards); box.append(g); };
    if (d.mySolved && shownUser) {
      const recCard = card("Personal records", el("div", { class: "fs-st-note" }), null, true);
      const ftCard = card("First-try rate by month", el("div", { class: "fs-st-note" }));
      pair(accCard, ftCard);
      pair(whenCard, recCard);
      box.append(card("Submissions per week", weeklyChart(cal), "wide"));
      historyStats(shownUser, { recCard, ftCard, whenCard, cal, unsolved: Math.max(0, tot.All.count - ac.All.count) });
    } else {
      pair(accCard, whenCard);
      box.append(card("Submissions per week", weeklyChart(cal), "wide"));
    }

    // our own achievements: only on your own profile, since they're saved in your browser
    if (d.mySolved) box.append(card("Femme Soule achievements", achievementsCard(ac.All.count, u.userCalendar.streak, shownUser), "wide", true));

    const contests = (d.userContestRankingHistory || []).filter((h) => h.attended);
    if (contests.length >= 2) box.append(card("Contest rating", ratingChart(contests), "wide"));

    anchor.after(box);
  }

  // days in a row with a submission ending today (or yesterday, if today is still empty)
  function currentStreak(cal) {
    const days = new Set(Object.keys(cal).map((t) => Math.floor(Number(t) / 86400)));
    let d = Math.floor(Date.now() / 86400000);
    if (!days.has(d)) d--;
    let n = 0;
    while (days.has(d)) { n++; d--; }
    return n;
  }
  function lastDays(cal, n) {
    const from = Math.floor(Date.now() / 86400000) - n + 1;
    return Object.entries(cal).reduce((a, [t, c]) => (Math.floor(Number(t) / 86400) >= from ? a + c : a), 0);
  }

  function byDiff(list, field) {
    const o = {};
    for (const x of list) o[x.difficulty] = field ? { count: x[field] } : x;
    return o;
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

  /* ---- chart: Needs work ----
     Two numbers per topic:
     MASTERY (0-100): how strong you are. Your weighted solves S (see
       problemValue) go through a curve that flattens out: 100 x (1 - e^(-S/K)).
       So the 300th easy Array problem barely moves it. K grows with the size
       of the topic (bigger topics need more work) but is capped, so a huge
       topic like Array doesn't need hundreds of solves.
     PRIORITY: what to drill next = importance x (100 - mastery). Core
       interview topics count 1.5x, niche ones 0.4x, so Bitmask doesn't sit at
       the top forever. The "Practice focus" setting changes these weights. */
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

  const IMPORTANCE = {
    interview: {
      high: ["dynamic-programming", "graph", "binary-search", "sliding-window", "two-pointers",
        "heap-priority-queue", "tree", "binary-tree", "depth-first-search", "breadth-first-search",
        "monotonic-stack", "prefix-sum", "hash-table"],
      low: ["bitmask", "segment-tree", "binary-indexed-tree"]
    },
    contest: {
      high: ["dynamic-programming", "graph", "binary-search", "greedy", "math", "prefix-sum",
        "bit-manipulation", "shortest-path", "union-find", "segment-tree", "heap-priority-queue",
        "two-pointers", "sorting"],
      low: ["design", "linked-list", "queue"]
    }
  };
  function importance(slug, focus) {
    const set = IMPORTANCE[focus] || IMPORTANCE.interview;
    return set.high.includes(slug) ? 1.5 : set.low.includes(slug) ? 0.4 : 1;
  }
  // Average worth of one solve when all we have is a count (someone else's
  // profile): roughly a cleanly solved Medium from a while ago.
  const GUESS_PER_SOLVE = 1.6;

  function needsWorkChart(t, totals, mine, focus) {
    let solved = {};
    for (const x of [...t.advanced, ...t.intermediate, ...t.fundamental]) solved[x.tagSlug] = x.problemsSolved;
    // Use our own count only if it agrees with LeetCode's numbers for the
    // topics both know about (guards against a half-loaded or odd list).
    let full = !!(mine && mine.counts && mine.topics);
    if (full) {
      const shared = Object.keys(solved).filter((k) => solved[k] >= 10);
      const agree = shared.filter((k) => (mine.counts[k] || 0) >= solved[k] * 0.8).length;
      if (shared.length && agree < shared.length * 0.8) full = false;
    }
    if (full) solved = mine.counts;
    const now = Date.now();
    const rows = (full ? CORE.concat(EXTRA) : CORE)
      .filter((slug) => totals[slug] && totals[slug].total >= 30) // tiny topics would be noisy
      .map((slug) => {
        const n = solved[slug] || 0, total = totals[slug].total;
        const info = full ? (mine.topics[slug] || { S: 0, e: 0, m: 0, h: 0, last: 0 }) : null;
        const S = info ? info.S : n * GUESS_PER_SOLVE;
        const K = Math.min(45, Math.max(12, 2 * Math.sqrt(total)));
        const mastery = Math.round(100 * (1 - Math.exp(-S / K)));
        const imp = importance(slug, focus);
        return { slug, name: totals[slug].name, n, total, info, mastery, imp, priority: imp * (100 - mastery) };
      })
      .sort((a, b) => b.priority - a.priority || a.mastery - b.mastery);
    const SHOW = 8;
    // remember the top few for Femme's Pick (only from your own profile)
    if (full) chrome.storage.local.set({ weakTopics: rows.slice(0, 5).map((r) => ({ slug: r.slug, name: r.name })) });
    const ago = (ms) => {
      if (!ms) return "never";
      const d = Math.floor((now - ms) / 86400000);
      return d < 1 ? "today" : d === 1 ? "yesterday" : d < 60 ? d + " days ago" : Math.round(d / 30) + " months ago";
    };
    const impTxt = (x) => x > 1 ? "core topic \u00d71.5" : x < 1 ? "niche topic \u00d70.4" : "standard \u00d71";

    const wrap = el("div", { class: "fs-st-need" });
    const note = el("div", { class: "fs-st-note" });
    note.innerHTML = `Ranked by what to drill next: how important the topic is for <b>${focus === "contest" ? "contests" : "interviews"}</b> \u00d7 how far you are from mastering it. Mastery is out of 100, shown by the bar and its colour. Click a topic to practise it.`;
    const legend = el("div", { class: "fs-st-legend" });
    legend.innerHTML = `<span><i style="background:#ff3d97"></i>under 25</span><span><i style="background:#ff7db6"></i>25\u201349</span>` +
      `<span><i style="background:#f2b3d1"></i>50\u201374</span><span><i style="background:#9d7fc4"></i>75+</span>`;
    wrap.append(note, legend);
    // column names, so the two numbers on the right explain themselves
    const head = el("div", { class: "fs-st-nrow fs-st-nhead", "aria-hidden": "true" });
    head.innerHTML = `<div class="fs-st-rank">#</div><div class="fs-st-hlabel">Topic</div><div class="fs-st-ntrack-h">Mastery</div><div class="fs-st-nval"><b>Score</b>${rows.some((r) => r.info)
      ? '<i class="fs-e">Easy</i><i class="fs-m">Med</i><i class="fs-h">Hard</i>' : "<span>Solved</span>"}</div>`;
    wrap.append(head);
    rows.forEach((r, i) => {
      const sev = r.mastery < 25 ? "fs-sev3" : r.mastery < 50 ? "fs-sev2" : r.mastery < 75 ? "fs-sev1" : "fs-sev0";
      const row = el("a", { class: "fs-st-nrow fs-stripe " + sev + (i >= SHOW ? " fs-more" : ""), href: `/problem-list/${r.slug}/` });
      row.innerHTML = `<div class="fs-st-rank">${i + 1}</div><div class="fs-st-hlabel"><span></span>${r.imp > 1 ? '<i class="fs-st-core" title="core topic">\u2605</i>' : ""}</div>
        <div class="fs-st-ntrack"><div class="fs-st-nfill" style="width:${Math.max(r.mastery, 1)}%"></div></div>
        <div class="fs-st-nval"><b>${r.mastery}</b></div>`;
      row.querySelector(".fs-st-hlabel span").textContent = r.name;
      const mix = r.info
        ? [[r.info.e, "Easy"], [r.info.m, "Med"], [r.info.h, "Hard"]].filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(" \u00b7 ") || "none solved"
        : `${r.n} solved`;
      // solved Easy / Med / Hard in three columns (or a plain total when that's all we know)
      const val = row.querySelector(".fs-st-nval");
      if (r.info) for (const n of [r.info.e, r.info.m, r.info.h]) {
        const c = el("i", { class: n ? "" : "fs-zero" }); c.textContent = n; val.append(c);
      } else { const c = el("span"); c.textContent = mix; val.append(c); }
      row.dataset.tip = `${r.name} \u00b7 mastery ${r.mastery}/100 \u00b7 ${r.n} of ${r.total} solved` +
        (r.info ? ` (${mix}), last ${ago(r.info.last)}` : "") +
        ` \u00b7 ${impTxt(r.imp)} \u00b7 priority ${Math.round(r.priority)}`;
      wrap.append(row);
    });
    if (rows.length > SHOW) {
      const btn = el("button", { class: "fs-st-more", type: "button" });
      const label = () => wrap.classList.contains("fs-open")
        ? "Show less"
        : `See more \u00b7 all ${rows.length} topics`;
      btn.textContent = label();
      btn.setAttribute("aria-expanded", String(wrap.classList.contains("fs-open")));
      btn.addEventListener("click", () => {
        wrap.classList.toggle("fs-open");
        btn.textContent = label();
        btn.setAttribute("aria-expanded", String(wrap.classList.contains("fs-open")));
      });
      wrap.append(btn);
    }
    const foot = el("div", { class: "fs-st-foot" });
    foot.innerHTML = `<span class="fs-i">i</span><span></span>`;
    foot.lastChild.textContent = full
      ? `Scored from your full solved list (${mine.solved} problems): Hards count 5\u00d7 an Easy, Mediums 2.5\u00d7; ` +
        `fewer submissions count more; old solves fade to 40% over a few months. \u2605 = core topic.`
      : "Estimated from solve counts only. On your own profile (signed in) it also weighs difficulty, " +
        "submissions and how recently you solved each problem, and adds Heap, Prefix Sum and more.";
    wrap.append(foot);
    return wrap;
  }

  /* ---- chart: acceptance rate per difficulty (bars out of 100%) ---- */
  function acceptanceChart(ac, tot, all) {
    const wrap = el("div", { class: "fs-st-acc" });
    for (const { key, color } of DIFF) {
      const rate = pct(ac[key].submissions, tot[key].submissions);
      const row = el("div", { class: "fs-st-acc-row fs-stripe", tabindex: "0", role: "group" });
      row.innerHTML = `
        <div class="fs-st-acc-label"><span class="fs-dot" style="background:${color}"></span>${key}</div>
        <div class="fs-st-track"><div class="fs-st-fill" style="width:${rate}%;background:${color}"></div></div>
        <div class="fs-st-acc-val"><b>${rate}%</b></div>
        <div class="fs-st-acc-sub">${ac[key].submissions} of ${tot[key].submissions} submissions accepted</div>`;
      row.dataset.tip = `${key}: ${rate}% of submissions accepted \u00b7 ${ac[key].count} of ${all[key].count} problems solved`;
      row.setAttribute("aria-label", `${key}: ${rate}% accepted, ${ac[key].submissions} of ${tot[key].submissions} submissions`);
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
    // start at your first active week (but show at least 12 weeks, at most 52)
    const firstTs = Math.min(...Object.keys(cal).map(Number).filter((t) => t > thisMonday - 51 * WEEK), Infinity);
    // plus a few empty weeks before you started: that's where Femme (plush) waits
    const LEAD = 6;
    const span = firstTs === Infinity ? 12 : Math.min(52, Math.max(12, Math.floor((thisMonday - firstTs) / WEEK) + 2 + LEAD));
    const start = thisMonday - (span - 1) * WEEK;
    const weeks = Array.from({ length: span }, (_, i) => ({ t: start + i * WEEK, n: 0 }));
    for (const [ts, n] of Object.entries(cal)) {
      const i = Math.floor((ts - start) / WEEK);
      if (i >= 0 && i < weeks.length) weeks[i].n += n;
    }
    const fmt = (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
    const mon = (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
    let lastLabel = -9;
    const rows = weeks.map((w, i) => {
      // label the first week of each month, but never two labels too close together
      const first = i > 0 && mon(w.t) !== mon(weeks[i - 1].t) && i - lastLabel >= 3;
      if (first) lastLabel = i;
      const now = i === weeks.length - 1;
      return [first ? mon(w.t) : "", w.n, `Week of ${fmt(w.t)}: ${w.n} submissions${now ? " so far" : ""}`];
    });
    return fit((W) => {
    const svg = vbars(rows, { height: 170, gap: 2, width: W, lastPartial: true });

    // The longest stretch of empty weeks gets Femme (plush) sitting in it
    let best = { start: 0, len: 0 }, run = 0;
    weeks.forEach((w, i) => {
      run = w.n === 0 ? run + 1 : 0;
      if (run > best.len) best = { start: i - run + 1, len: run };
    });
    const lead = best.start === 0; // the empty weeks before your first submission
    if (best.len >= 4) {
      const H = 170, P = { l: 30, r: 6, t: 10, b: 22 };
      const bw = (W - P.l - P.r) / weeks.length;
      const cx = P.l + (best.start + best.len / 2) * bw;
      const size = Math.min(H - P.t - P.b - 18, best.len * bw * 0.8);
      const img = svgEl("image", {
        href: chrome.runtime.getURL("images/plush.png"),
        x: cx - size / 2, y: H - P.b - size - 2, width: size, height: size,
        preserveAspectRatio: "xMidYMax meet", class: "fs-gap-plush"
      });
      const from = fmt(weeks[best.start].t), to = fmt(weeks[best.start + best.len - 1].t);
      const cap = svgText(cx, P.t + 8, lead ? "Femme was waiting for you \u2661" : "Femme kept your seat warm \u2661", "middle");
      cap.setAttribute("class", "fs-axis fs-gap-cap");
      const hit = svgEl("rect", { x: P.l + best.start * bw, y: P.t, width: best.len * bw, height: H - P.t - P.b, fill: "transparent" });
      hit.dataset.tip = lead ? `Before your first submission (week of ${fmt(weeks[best.len].t)})` : `No submissions from ${from} to ${to} (${best.len} weeks)`;
      svg.append(img, cap, hit);
    }
    return svg;
    });
  }

  /* ---- chart: contest rating line ---- */
  function ratingChart(list) { return fit((W) => ratingSvg(list, W)); }
  function ratingSvg(list, W) {
    const H = 180, P = { l: 40, r: 12, t: 12, b: 24 };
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
  function vbars(rows, { height = 160, gap = 6, labelEvery, width = 640, values, lastPartial } = {}) {
    const W = width, H = height, P = { l: 30, r: 6, t: 10, b: 22 };
    const max = Math.max(1, ...rows.map((r) => r[1]));
    const nice = niceMax(max);
    const bw = (W - P.l - P.r) / rows.length;
    const y = (v) => P.t + (1 - v / nice) * (H - P.t - P.b);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "fs-st-svg", role: "img" });
    // screen readers get one sentence instead of dozens of bars
    const top = rows.reduce((b, r) => (r[1] > b[1] ? r : b), rows[0] || ["", 0, ""]);
    svg.setAttribute("aria-label", rows.length ? `Bar chart, ${rows.length} bars. Highest: ${top[2] || top[0] + " " + top[1]}` : "Empty chart");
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
      const barW = Math.min(bw - gap, 72); // few bars stay slim instead of filling the card
      const bx = x + (bw - barW) / 2;
      if (v > 0) {
        const r = Math.min(4, barW / 2, h);
        const partial = lastPartial && i === rows.length - 1;
        svg.append(svgEl("path", { d: topRounded(bx, y(v), barW, h, r), class: partial ? "fs-bar fs-bar-partial" : "fs-bar" }));
        if (partial) { const t = svgText(x + bw / 2, y(v) - 5, "so far", "middle"); t.setAttribute("class", "fs-axis fs-so-far"); svg.append(t); }
      }
      if (values) svg.append(svgText(x + bw / 2, y(v) - 5, values(v, i), "middle"));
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

  /* ---- from your full history ----
     Uses the history the achievements card saves (chrome.storage.local
     "fsHist_<you>"), and redraws when it's updated. */
  function historyStats(user, ctx) {
    const key = "fsHist_" + user;
    const fill = () => chrome.storage.local.get({ [key]: null }, (o) => {
      const h = o[key];
      if (!document.body.contains(ctx.recCard)) return;
      const setBody = (c, node) => { c.querySelector(".fs-st-title").nextElementSibling.replaceWith(node); };
      if (!h || !h.problems || !Object.keys(h.problems).length) {
        const wait = el("div", { class: "fs-st-note" });
        wait.textContent = "Fills in once your full history has been read (see the achievements card below).";
        setBody(ctx.recCard, wait.cloneNode(true));
        setBody(ctx.ftCard, wait);
        return;
      }
      setBody(ctx.recCard, recordsView(h, ctx));
      setBody(ctx.ftCard, firstTryView(h));
      setBody(ctx.whenCard, heatmapView(h));
      ctx.whenCard.querySelector(".fs-st-title").textContent = "When you get Accepted";
    });
    fill();
    let t = 0;
    const onChange = (c, area) => {
      if (area !== "local" || !c[key]) return;
      if (!document.body.contains(ctx.recCard)) { chrome.storage.onChanged.removeListener(onChange); return; }
      clearTimeout(t); t = setTimeout(fill, 1500);
    };
    chrome.storage.onChanged.addListener(onChange);
  }
  const prettySlug = (sl) => sl.split("-").map((w) => w ? w[0].toUpperCase() + w.slice(1) : w).join(" ");
  const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  function recordsView(h, ctx) {
    const perDay = {};
    const perWeek = {}; // local Monday -> different problems Accepted that week
    const monday = (t) => { const d = new Date(t * 1000); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
    const days = new Set(Object.keys(ctx.cal).map((t) => Math.floor(Number(t) / 86400)));
    let hardest = null, stubborn = null, comeback = 0;
    for (const sl in h.problems) {
      const p = h.problems[sl];
      let fails = 0, firstAc = null, seen = new Set();
      for (const [t, c] of p.subs) {
        days.add(Math.floor(t / 86400));
        if (c !== "A") { if (firstAc === null) fails++; continue; }
        if (firstAc === null) firstAc = t;
        const ld = new Date(t * 1000).toLocaleDateString("en-CA");
        if (!seen.has(ld)) { seen.add(ld); (perDay[ld] = perDay[ld] || []).push(t); }
        const wk = monday(t).toLocaleDateString("en-CA");
        (perWeek[wk] = perWeek[wk] || new Set()).add(sl);
      }
      if (firstAc === null) continue;
      if (fails > 0) comeback++;
      if (p.ac != null && (!hardest || p.ac < hardest.ac)) hardest = { sl, ac: p.ac };
      if (!stubborn || fails > stubborn.fails) stubborn = { sl, fails };
    }
    let best = null;
    for (const d in perDay) if (!best || perDay[d].length > best.n) best = { d, n: perDay[d].length, t: perDay[d][0] };
    let bestWeek = null;
    for (const w in perWeek) if (!bestWeek || perWeek[w].size > bestWeek.n) bestWeek = { w, n: perWeek[w].size };
    const sorted = [...days].sort((a, b) => a - b);
    let run = 0, top = { len: 0, end: 0 };
    sorted.forEach((d, i) => {
      run = i && d === sorted[i - 1] + 1 ? run + 1 : 1;
      if (run > top.len) top = { len: run, end: d };
    });
    const utc = (d) => new Date(d * 86400000).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
    const rate = comeback + ctx.unsolved ? Math.round((comeback / (comeback + ctx.unsolved)) * 100) : 100;

    const wrap = el("div", { class: "fs-rec" });
    const add = (big, label, sub, tip, href) => {
      const t = el(href ? "a" : "div", href ? { class: "fs-rec-tile", href } : { class: "fs-rec-tile" });
      t.innerHTML = `<b></b><span></span><small></small>`;
      t.querySelector("b").textContent = big;
      if (String(big).length > 12) t.classList.add("fs-rec-long");
      t.querySelector("span").textContent = label;
      t.querySelector("small").textContent = sub;
      t.dataset.tip = tip;
      if (!href) { t.tabIndex = 0; t.setAttribute("role", "group"); }
      t.setAttribute("aria-label", `${big} ${label}, ${sub}. ${tip}`);
      wrap.append(t);
    };
    if (best) add(best.n, "most solved in a day", fmtDay(best.t * 1000), `${best.n} different problems solved on ${fmtDay(best.t * 1000)}`);
    if (bestWeek) {
      const wd = new Date(bestWeek.w + "T12:00:00");
      const wl = wd.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      add(bestWeek.n + " problems", "best week", `week of ${wl}`, `${bestWeek.n} different problems Accepted in the week starting Monday ${wl}`);
    }
    if (top.len) add(top.len + " days", "longest streak", `${utc(top.end - top.len + 1)} \u2013 ${utc(top.end)}`, "Most days in a row with a submission");
    if (hardest) add(hardest.ac.toFixed(1) + "%", "rarest solve: lowest acceptance", prettySlug(hardest.sl), `The solved problem with the lowest acceptance rate: ${prettySlug(hardest.sl)} (${hardest.ac.toFixed(1)}%)`, `/problems/${hardest.sl}/`);
    if (stubborn && stubborn.fails) add(stubborn.fails + 1 + " tries", "most stubborn solve", prettySlug(stubborn.sl), `${prettySlug(stubborn.sl)}: ${stubborn.fails} failed submissions before your first Accepted`, `/problems/${stubborn.sl}/`);
    add(rate + "%", "comeback rate", `${comeback} of ${comeback + ctx.unsolved} problems you failed, later solved`, "Of the problems you failed at least once, the share you went on to solve");
    return wrap;
  }

  function firstTryView(h) {
    const months = {};
    for (const sl in h.problems) {
      const subs = h.problems[sl].subs;
      const firstAc = subs.find((x) => x[1] === "A");
      if (!firstAc) continue;
      const m = new Date(firstAc[0] * 1000).toLocaleDateString("en-CA").slice(0, 7);
      const o = months[m] || (months[m] = { n: 0, first: 0 });
      o.n++;
      if (subs[0][1] === "A") o.first++;
    }
    const keys = Object.keys(months).sort();
    const label = (m) => new Date(m + "-15T12:00:00").toLocaleDateString(undefined, { month: "short" });
    const thisMonth = new Date().toLocaleDateString("en-CA").slice(0, 7);
    // your first month usually starts mid-month: say from when
    let firstDay = Infinity;
    for (const sl in h.problems) for (const x of h.problems[sl].subs) firstDay = Math.min(firstDay, x[0]);
    const startDay = firstDay < Infinity ? new Date(firstDay * 1000) : null;
    const rows = keys.map((m, i) => {
      const o = months[m], r = Math.round((o.first / o.n) * 100);
      const part = m === thisMonth ? " (so far)" : i === 0 && startDay && startDay.getDate() > 3 ? ` (from ${startDay.getDate()})` : "";
      return [label(m) + part, r, `${label(m)}${part}: ${o.first} of ${o.n} new problems solved on the first try (${r}%)`];
    });
    const wrap = el("div");
    const note = el("div", { class: "fs-st-note" });
    note.textContent = "Of the new problems you solved each month, the share you got Accepted on your first submission.";
    wrap.append(note, fit((W) => vbars(rows, { height: 130, gap: 14, labelEvery: 1, width: W, values: (v, i) => `${v}% of ${months[keys[i]].n}` })));
    return wrap;
  }

  // Accepted by day and time of day. Four parts of the day instead of 24
  // hours, so a pattern jumps out. Night runs 9 PM to 5 AM, and a 2 AM solve
  // counts as the night before (Monday 2 AM = Sunday night).
  const PARTS = [
    { name: "Morning", hours: "5 AM\u2013noon", from: 5, to: 12 },
    { name: "Afternoon", hours: "12\u20135 PM", from: 12, to: 17 },
    { name: "Evening", hours: "5\u20139 PM", from: 17, to: 21 },
    { name: "Night", hours: "9 PM\u20135 AM", from: 21, to: 29 },
  ];
  const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  function heatmapView(h) {
    const grid = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    for (const sl in h.problems) for (const [t, c] of h.problems[sl].subs) {
      if (c !== "A") continue;
      const d = new Date(t * 1000);
      let hr = d.getHours(), day = (d.getDay() + 6) % 7;
      if (hr < 5) { hr += 24; day = (day + 6) % 7; } // after midnight = the night before
      grid[day][PARTS.findIndex((p) => hr >= p.from && hr < p.to)]++;
    }
    const total = grid.flat().reduce((a, b) => a + b, 0);
    const max = Math.max(1, ...grid.flat());
    const colTot = PARTS.map((_, i) => grid.reduce((a, r) => a + r[i], 0));
    const rowTot = grid.map((r) => r.reduce((a, b) => a + b, 0));
    let peak = [0, 0, 0];
    grid.forEach((r, di) => r.forEach((n, pi) => { if (n > peak[0]) peak = [n, di, pi]; }));
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    const bestDay = rowTot.indexOf(Math.max(...rowTot));
    // the parts of the day are different lengths (night is 8 hours, evening 4),
    // so compare solves per hour, not totals
    const perHour = PARTS.map((p, i) => colTot[i] / (p.to - p.from));
    const order = perHour.map((v, i) => i).sort((a, b) => perHour[b] - perHour[a]);
    const [b1, b2] = order;
    const close = perHour[b2] >= perHour[b1] * 0.9;
    const peaks = [];
    grid.forEach((r, di) => r.forEach((n, pi) => { if (n && n === peak[0]) peaks.push(`${DAY_NAMES[di]} ${PARTS[pi].name.toLowerCase()}`); }));
    const rate = (i) => (total ? ((colTot[i] / total) * 100 / (PARTS[i].to - PARTS[i].from)).toFixed(1) : 0);

    const wrap = el("div");
    const lead = el("div", { class: "fs-st-note" });
    lead.innerHTML = total
      ? (close
        ? `Hour for hour, <b>${PARTS[b1].name.toLowerCase()}</b> and <b>${PARTS[b2].name.toLowerCase()}</b> are about equal (${rate(b1)}% and ${rate(b2)}% of your Accepted per hour). `
        : `Hour for hour, you solve the most in the <b>${PARTS[b1].name.toLowerCase()}</b> (${rate(b1)}% of your Accepted per hour). `) +
        `Best day: <b>${DAY_NAMES[bestDay]}</b>. Busiest ${peaks.length > 1 ? "slots" : "slot"}: <b>${peaks.join(" & ")}</b> (${peak[0]}${peaks.length > 1 ? " each" : ""}).`
      : "No Accepted submissions yet.";
    const table = el("div", { class: "fs-when", role: "table", "aria-label": `Accepted submissions by day and part of day, ${total} in total` });
    const cell = (cls, text, attrs = {}) => { const c = el("div", { class: cls, ...attrs }); c.textContent = text; return c; };
    table.append(cell("fs-when-corner", ""));
    PARTS.forEach((p, i) => {
      const hd = el("div", { class: "fs-when-head", role: "columnheader" });
      hd.innerHTML = `<b></b><small></small><small class="fs-when-pct"></small>`;
      hd.querySelector("b").textContent = p.name;
      hd.querySelector("small").textContent = p.hours;
      hd.querySelector(".fs-when-pct").textContent = `${pct(colTot[i])}% of solves`;
      table.append(hd);
    });
    grid.forEach((r, di) => {
      table.append(cell("fs-when-day", DAY_NAMES[di].slice(0, 3), { role: "rowheader" }));
      r.forEach((n, pi) => {
        const c = cell("fs-when-cell" + (n === peak[0] && n ? " fs-peak" : ""), n ? String(n) : "\u00b7", { role: "cell" });
        const alpha = n ? 0.18 + 0.82 * (n / max) : 0;
        c.style.setProperty("--a", alpha.toFixed(2));
        if (alpha > 0.75) c.classList.add("fs-bright"); // bright pink: dark numbers read better
        c.dataset.tip = `${DAY_NAMES[di]} ${PARTS[pi].name.toLowerCase()} (${PARTS[pi].hours}): ${n} Accepted`;
        c.setAttribute("aria-label", c.dataset.tip);
        table.append(c);
      });
    });
    wrap.append(lead, table);
    return wrap;
  }

  /* ---- Femme Soule achievements ----
     Earned ones in full colour with how many times and when you first got
     them; locked ones greyed out with how to get them. */
  function achievementsCard(solved, bestStreak, user) {
    const wrap = el("div", { class: "fs-ach" });
    const body = el("div");
    const status = el("div", { class: "fs-ach-sync" });
    body.innerHTML = `<div class="fs-st-note">Loading\u2026</div>`;
    wrap.append(body, status);
    const render = (store) => {
      body.innerHTML = "";
      const got = FS_ACH.filter((a) => store[a.id]).length;
      const note = el("div", { class: "fs-st-note" });
      note.innerHTML = `<b>${got} / ${FS_ACH.length}</b> unlocked \u00b7 earned when you get Accepted after pressing Submit. Hover one for Femme's line.`;
      const bar = el("div", { class: "fs-ach-bar" });
      bar.innerHTML = `<div style="width:${(got / FS_ACH.length) * 100}%"></div>`;
      body.append(note, bar);
      const fmt = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
      const tileFor = (a) => {
        const st = store[a.id];
        const t = el("div", { class: "fs-ach-tile" + (st ? " fs-got" : "") });
        // name, what it's for, then (if earned) how often and since when
        t.innerHTML = `<img alt=""><div><b></b><span class="fs-ach-how"></span>${st ? '<small class="fs-ach-count"></small>' : ""}</div>`;
        t.querySelector("img").src = chrome.runtime.getURL("images/ach/" + a.id + ".png");
        t.querySelector("b").textContent = a.name;
        t.querySelector(".fs-ach-how").textContent = a.how;
        // earned: how often (Accepted, and on how many problems) and the latest date
        if (st) {
          const perDay = FS_ACH_GROUPS.some(([g, ids]) => g === "Your day" && ids.includes(a.id)); // earned once a day
          const times = a.once ? "" : perDay ? `\u00d7${st.n} days \u00b7 `
            : `\u00d7${st.n} Accepted` + (st.p && st.p < st.n ? ` on ${st.p} problems` : "") + " \u00b7 ";
          const when = !st.last && !st.first ? "earned before tracking"
            : a.once ? "earned " + fmt(st.first) : "latest " + fmt(st.last || st.first);
          t.querySelector(".fs-ach-count").textContent = times + when;
        } else {
          // locked: how close you are, where that can be counted
          const goal = a.solved || a.streak;
          const have = a.solved ? solved : a.streak ? bestStreak : null;
          const prog = goal && have != null ? { have: Math.min(have, goal), goal, unit: a.solved ? "solved" : "days" } : null;
          if (prog) {
            const pr = el("div", { class: "fs-ach-prog" });
            pr.innerHTML = `<i><b style="width:${(prog.have / goal) * 100}%"></b></i><small></small>`;
            pr.querySelector("small").textContent = `${prog.have} / ${goal} ${prog.unit}`;
            t.querySelector("div").append(pr);
          } else if (a.id.startsWith("goddess")) {
            const hint = el("small", { class: "fs-ach-count fs-ach-hint" });
            hint.textContent = a.id === "goddess-regained" ? "Draw a card in Femme's Pick to start" : "Pick a topic from Needs work to start";
            t.querySelector("div").append(hint);
          }
        }
        t.dataset.tip = st
          ? `\u201c${a.line}\u201d` + (st.first && !a.once ? ` \u00b7 first ${fmt(st.first)}` : "")
          : `Locked \u00b7 ${a.how}`;
        t.tabIndex = 0;
        t.setAttribute("role", "group");
        t.setAttribute("aria-label", `${a.name}, ${st ? "unlocked" + (a.once ? "" : ", " + st.n + " Accepted" + (st.p && st.p < st.n ? " on " + st.p + " problems" : "")) : "locked"}. ${a.how}.`);
        return t;
      };

      // Collapsed: a shelf of your 6 most recent unlocks (topped up with
      // locked ones to aim for while you have fewer than 6).
      const SHELF = 6;
      const shelf = el("div", { class: "fs-ach-shelf" });
      const recent = FS_ACH.filter((a) => store[a.id]).sort((x, y) => (store[y.id].last || 0) - (store[x.id].last || 0));
      const next = FS_ACH.filter((a) => !store[a.id]);
      const h0 = el("div", { class: "fs-ach-group" });
      h0.textContent = recent.length ? "Latest unlocks" : "Up next";
      const grid0 = el("div", { class: "fs-ach-grid" });
      recent.concat(next).slice(0, SHELF).forEach((a) => grid0.append(tileFor(a)));
      shelf.append(h0, grid0);
      body.append(shelf);

      // Expanded: every achievement, grouped
      const full = el("div", { class: "fs-ach-full" });
      for (const [label, ids] of FS_ACH_GROUPS) {
        const h = el("div", { class: "fs-ach-group" });
        h.textContent = label;
        const grid = el("div", { class: "fs-ach-grid" });
        ids.map((id) => FS_ACH.find((a) => a.id === id)).filter(Boolean).forEach((a) => grid.append(tileFor(a)));
        full.append(h, grid);
      }
      body.append(full);

      const btn = el("button", { class: "fs-st-more", type: "button" });
      const label = () => wrap.classList.contains("fs-open") ? "Show less" : `See all ${FS_ACH.length} achievements`;
      btn.textContent = label();
      btn.setAttribute("aria-expanded", String(wrap.classList.contains("fs-open")));
      btn.addEventListener("click", () => {
        wrap.classList.toggle("fs-open");
        btn.textContent = label();
        btn.setAttribute("aria-expanded", String(wrap.classList.contains("fs-open")));
      });
      body.append(btn);
    };
    status.setAttribute("aria-live", "polite");
    const runSync = () => {
      status.textContent = "Reading your full LeetCode history\u2026";
      FS_ACH_API.syncHistory(user, (msg) => { status.textContent = msg; })
        .then((r) => {
          render(r.store);
          const at = new Date(r.synced).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
          status.textContent = `Counted from your full history (${r.problems} problems), updated ${at}. Astaquila and Femme's advice count from when you installed the theme.`;
        })
        .catch((e) => {
          console.warn("[Femme Soule] history sync failed:", e);
          status.textContent = "Couldn't read your full history just now, so these counts are only what was recorded live. LeetCode may be busy. ";
          const again = el("button", { class: "fs-ach-retry", type: "button" });
          again.textContent = "Try again";
          again.addEventListener("click", runSync);
          status.append(again);
        });
    };
    FS_ACH_API.backfill(solved, bestStreak).then((store) => {
      render(store);
      if (user) runSync();
    });
    return wrap;
  }

  function tile(big, label, tip) {
    const t = el("div", { class: "fs-st-tile" });
    t.innerHTML = `<div class="fs-st-big"></div><div class="fs-st-label"></div>`;
    t.firstChild.textContent = big;
    t.lastChild.textContent = label;
    t.dataset.tip = tip;
    t.tabIndex = 0; t.setAttribute("role", "group");
    t.setAttribute("aria-label", `${big} ${label}. ${tip}`);
    return t;
  }
  function card(title, body, extra, bow) {
    const c = el("div", { class: "fs-st-card" + (extra ? " fs-" + extra : "") });
    const h = el("h3", { class: "fs-st-title" });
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
  // Draw a chart at the real width of its card, so 11px labels stay 11px
  // (a fixed 640-wide drawing shrinks its text in narrow cards). Redraws
  // when the card changes width.
  function fit(build) {
    const box = el("div", { class: "fs-fit" });
    let w = 0;
    const draw = (nw) => {
      if (Math.abs(nw - w) < 8) return;
      w = nw;
      box.replaceChildren(build(Math.max(260, w)));
    };
    draw(640);
    new ResizeObserver((es) => { const cw = Math.round(es[0].contentRect.width); if (cw) draw(cw); }).observe(box);
    return box;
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
    // tiles: the bubble sits above the tile, so it never covers the tile's own text
    if (target.matches(".fs-ach-tile, .fs-rec-tile, .fs-st-tile, .fs-st-acc-row, .fs-when-cell, .fs-st-nrow")) {
      const r = target.getBoundingClientRect();
      tipEl.style.left = Math.max(8, Math.min(r.left, innerWidth - tipEl.offsetWidth - 8)) + "px";
      tipEl.style.top = Math.max(8, r.top - tipEl.offsetHeight - 6) + "px";
      return;
    }
    const x = Math.min(e.clientX + 14, innerWidth - tipEl.offsetWidth - 8);
    tipEl.style.left = x + "px";
    tipEl.style.top = e.clientY - 36 + "px";
  });
  // keyboard: show the same tooltip above whatever has focus
  document.addEventListener("focusin", (e) => {
    const target = e.target.closest && e.target.closest("#fs-stats [data-tip]");
    if (!target) { if (tipEl) tipEl.style.opacity = 0; return; }
    if (!tipEl) { tipEl = el("div", { id: "fs-tip" }); document.body.append(tipEl); }
    tipEl.textContent = target.dataset.tip;
    tipEl.style.opacity = 1;
    const r = target.getBoundingClientRect();
    tipEl.style.left = Math.max(8, Math.min(r.left, innerWidth - tipEl.offsetWidth - 8)) + "px";
    tipEl.style.top = Math.max(8, r.top - tipEl.offsetHeight - 8) + "px";
  });
  document.addEventListener("focusout", () => { if (tipEl) tipEl.style.opacity = 0; });
})();
