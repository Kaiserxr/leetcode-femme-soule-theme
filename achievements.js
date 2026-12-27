/* Femme Soule achievements — our own, separate from LeetCode's badges.
   After every Accepted that follows a real Submit, content.js calls
   FS_ACH_API.onAccepted(slug). It checks the rules below and returns what you
   earned so the pop-up can show it. Wrong answers, TLEs etc. are remembered per
   problem (onFail) so "came back from a TLE" style rules can fire later.

   Most achievements can be earned again and again (the profile shows how many
   times). Milestones and streaks are earned once.

   Saved in chrome.storage.sync ("fsAch"), so they follow your Chrome sign-in.
   The day log, per-problem attempts and when you opened each problem live in
   chrome.storage.local. */

var FS_ACH = [
  // ---- how you solved it ----
  { id: "first-toast",       name: "First Toast",       how: "Solve any problem",                                   line: "Cheers, Darling.",                         rank: 1 },
  { id: "engagement-shot",   name: "Engagement Shot",   how: "One-shot it: no failed submission on that problem, ever",                   line: "Not a single drop spilled \u2661",         rank: 3 },
  { id: "lucifabsinthe",     name: "Lucifabsinthe",     how: "Solve a Hard problem",                                line: "Pride looks good on you.",                 rank: 6 },
  { id: "leviavit",          name: "Leviavit",          how: "Solve a problem with under 40% acceptance", line: "The one everyone else spits out.",   rank: 4 },
  { id: "satavodka",         name: "Satavodka",         how: "Get Accepted after 5 or more failed submissions",     line: "All that wrath... and you still won.",     rank: 5 },
  { id: "drunken-deception", name: "Drunken Deception", how: "Get Accepted after a Time Limit Exceeded",            line: "Faster this time. Sneaky.",                rank: 4 },
  { id: "pukey",             name: "Pukey",             how: "Get Accepted after a Runtime or Compile Error",       line: "Spat it all out and tried again.",         rank: 3 },
  { id: "astaquila",         name: "Astaquila",         how: "Solve a problem within 10 minutes of opening it",     line: "Down in one!",                             rank: 4 },
  { id: "asmoretto",         name: "Asmoretto",         how: "Solve the Daily Challenge",                           line: "Same time tomorrow, Darling?",             rank: 3 },
  { id: "hellspirytus",      name: "Hellspirytus",      how: "Get Accepted between midnight and 5 AM",              line: "Last call was hours ago...",               rank: 3 },
  { id: "belphemead",        name: "Belphemead",        how: "Get Accepted with a runtime slower than 90% of people", line: "Why rush? It got there, didn't it?",       rank: 4 },
  { id: "one-night-stand",   name: "One Night Stand",   how: "Solve a problem 7+ days after you first failed it",   line: "You came back for me?",                    rank: 6 },
  { id: "pukey-kiss",        name: "Pukey Kiss",        how: "Get Accepted after 3 different kinds of failure",     line: "Messy... but it worked.",                  rank: 5 },
  { id: "pandoras-box",      name: "Pandora's Box",     how: "Solve a Hard on your very first submission",          line: "You opened it and nothing went wrong?!",   rank: 8 },
  { id: "bunny",             name: "Bunny",             how: "Get Accepted with a runtime that beats 100%",         line: "Too fast to see \u2661",                  rank: 6 },
  // ---- your day ----
  { id: "mammotreau",        name: "Mammotreau",        how: "Solve 3 different problems in one day",               line: "Greedy, aren't we?",                       rank: 4, daily: true },
  { id: "beelzebourbon",     name: "Beelzebourbon",     how: "Solve 5 different problems in one day",               line: "Another round! Another round!",            rank: 6, daily: true },
  // ---- Femme's advice ----
  { id: "goddess-fragment",  name: "Goddess Fragment",  how: "Solve a problem from one of your top 5 Needs work topics", line: "Working on your weak spots? Cute.",  rank: 4 },
  { id: "goddess-regained",  name: "Goddess Regained",  how: "Solve a problem Femme's Pick drew for you",           line: "I chose well, didn't I?",                  rank: 6 },
  // ---- streaks (once) ----
  { id: "silver-key",        name: "Silver Key",        how: "Code 7 days in a row",                                line: "A whole week with me \u2661",              rank: 7, once: true, streak: 7 },
  { id: "golden-key",        name: "Golden Key",        how: "Code 30 days in a row",                               line: "You really can't stay away.",              rank: 9, once: true, streak: 30 },
  // ---- solved milestones (once) ----
  { id: "delirium",          name: "Delirium",          how: "Solve 50 problems",                                   line: "Seeing double yet?",                       rank: 7, once: true, solved: 50 },
  { id: "riveder-le-stelle", name: "Riveder le Stelle", how: "Solve 100 problems",                                  line: "...and so we came out to see the stars.",  rank: 8, once: true, solved: 100 },
  { id: "lussuria",          name: "Lussuria",          how: "Solve 250 problems",                                  line: "You just can't get enough.",               rank: 8, once: true, solved: 250 },
  { id: "paradise-lost",     name: "Paradise Lost",     how: "Solve 500 problems",                                  line: "Who needs paradise anyway?",               rank: 9, once: true, solved: 500 },
  { id: "perdition",         name: "Perdition",         how: "Solve 1000 problems",                                 line: "No way back now, Darling.",                rank: 10, once: true, solved: 1000 }
];

// which group each achievement shows under on the profile card
var FS_ACH_GROUPS = [
  ["How you solve", ["first-toast", "engagement-shot", "lucifabsinthe", "leviavit", "satavodka", "drunken-deception",
    "pukey", "astaquila", "asmoretto", "hellspirytus", "belphemead", "one-night-stand", "pukey-kiss", "pandoras-box", "bunny"]],
  ["Your day", ["mammotreau", "beelzebourbon"]],
  ["Femme's advice", ["goddess-fragment", "goddess-regained"]],
  ["Streaks", ["silver-key", "golden-key"]],
  ["Milestones", ["delirium", "riveder-le-stelle", "lussuria", "paradise-lost", "perdition"]]
];

var FS_ACH_API = (function () {
  const byId = Object.fromEntries(FS_ACH.map((a) => [a.id, a]));
  const local = (k, d) => new Promise((r) => chrome.storage.local.get({ [k]: d }, (o) => r(o[k])));
  const sync = (k, d) => new Promise((r) => chrome.storage.sync.get({ [k]: d }, (o) => r(o[k])));
  const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in your time zone
  const OPEN_FRESH = 6 * 3600 * 1000; // a problem "opened" more than 6 h ago counts as a new visit

  function gql(query, variables) {
    return fetch("/graphql/", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables })
    }).then((r) => r.json());
  }

  // Per-problem notes: when you opened it, and what went wrong since your last Accepted.
  async function note(slug, change) {
    const all = await local("fsTries", {});
    const n = all[slug] || { opened: 0, fails: 0, tle: false, err: false };
    change(n);
    all[slug] = n;
    // keep this small: forget problems untouched for 30 days
    const cut = Date.now() - 30 * 86400000;
    for (const k of Object.keys(all)) if ((all[k].opened || 0) < cut && k !== slug) delete all[k];
    chrome.storage.local.set({ fsTries: all });
    return n;
  }

  function onOpen(slug) {
    return note(slug, (n) => { if (Date.now() - (n.opened || 0) > OPEN_FRESH) n.opened = Date.now(); });
  }
  function onFail(slug, verdict) {
    return note(slug, (n) => {
      n.fails = (n.fails || 0) + 1;
      if (/^Time Limit/i.test(verdict)) n.tle = true;
      if (/^(Runtime|Compile) Error/i.test(verdict)) n.err = true;
    });
  }

  // Record earned achievements; returns them with isNew set on first unlocks.
  async function grant(ids, when) {
    const store = await sync("fsAch", {});
    const out = [];
    for (const id of ids) {
      const def = byId[id];
      const cur = store[id];
      if (def.once && cur) continue;
      store[id] = { n: (cur ? cur.n : 0) + 1, first: cur ? cur.first : when, last: when };
      out.push({ ...def, isNew: !cur, n: store[id].n });
    }
    if (out.length) chrome.storage.sync.set({ fsAch: store });
    return out;
  }

  // Days LeetCode saw a submission (its calendar uses UTC days).
  function dayIndexes(calendarJson) {
    const cal = JSON.parse(calendarJson || "{}");
    return new Set(Object.keys(cal).map((s) => Math.floor(Number(s) / 86400)));
  }

  // What went wrong since your previous Accepted on this problem, straight
  // from LeetCode's submission history (so nothing is missed, even if the
  // pop-up didn't see a verdict). Returns null if LeetCode doesn't answer.
  async function triesFromLeetCode(slug, now) {
    const j = await gql(`query fsAchSubs($s: String!) {
      questionSubmissionList(offset: 0, limit: 40, questionSlug: $s) { submissions { id statusDisplay timestamp } }
    }`, { s: slug });
    const list = j.data && j.data.questionSubmissionList && j.data.questionSubmissionList.submissions;
    if (!list) throw new Error((j.errors && j.errors[0] && j.errors[0].message) || "no submission list");
    const subs = list.slice().sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
    const t = { fails: 0, tle: false, err: false, acId: null, everFailed: false, kinds: 0, prior: 0, solvedBefore: false, firstFail: 0 };
    // skip the Accepted you just got (if LeetCode has it listed already)
    if (subs[0] && subs[0].statusDisplay === "Accepted" && now / 1000 - Number(subs[0].timestamp) < 300) t.acId = Number(subs.shift().id);
    // Engagement Shot is a true one-shot: any failed submission on this
    // problem, ever, rules it out for good
    t.everFailed = subs.some((x) => x.statusDisplay !== "Accepted");
    t.prior = subs.length; // submissions before this one
    t.solvedBefore = subs.some((x) => x.statusDisplay === "Accepted");
    const fails = subs.filter((x) => x.statusDisplay !== "Accepted");
    t.firstFail = fails.length ? Math.min(...fails.map((x) => Number(x.timestamp))) : 0;
    const kinds = new Set();
    for (const x of subs) {
      if (x.statusDisplay === "Accepted") break; // your previous solve: older attempts don't count
      t.fails++;
      kinds.add(failKind(x.statusDisplay));
      if (/^Time Limit/i.test(x.statusDisplay)) t.tle = true;
      if (/^(Runtime|Compile) Error/i.test(x.statusDisplay)) t.err = true;
    }
    t.kinds = kinds.size;
    return t;
  }

  // kinds of failure, for Pukey Kiss: wrong answer, too slow, error, limits
  function failKind(v) {
    if (/^Wrong/i.test(v) || v === "W") return "W";
    if (/^Time/i.test(v) || v === "T") return "T";
    if (/Error/i.test(v) || v === "R" || v === "C") return "E";
    return "L"; // memory / output limit
  }

  // How your runtime compares (the "beats X%" number). LeetCode can take a
  // moment to work it out, so ask twice.
  async function runtimePercentile(id) {
    for (let i = 0; i < 2; i++) {
      const j = await gql(`query fsAchRt($id: Int!) { submissionDetails(submissionId: $id) { runtimePercentile } }`, { id });
      const p = j.data && j.data.submissionDetails && j.data.submissionDetails.runtimePercentile;
      if (typeof p === "number") return p;
      await new Promise((r) => setTimeout(r, 2500));
    }
    return null;
  }

  async function onAccepted(slug) {
    const now = Date.now();
    const tries = await note(slug, () => {});
    // LeetCode sometimes refuses requests for a moment right after a submit,
    // so try the history up to 3 times
    let remote = null, remoteErr = "";
    for (let i = 0; i < 3 && !remote; i++) {
      if (i) await new Promise((r) => setTimeout(r, 1500));
      remote = await triesFromLeetCode(slug, now).catch((e) => { remoteErr = String(e && e.message || e); return null; });
    }
    if (remote) {
      tries.fails = Math.max(tries.fails || 0, remote.fails);
      tries.tle = tries.tle || remote.tle;
      tries.err = tries.err || remote.err;
    }
    const earned = ["first-toast"];

    // how you solved it
    if (!tries.fails && !(remote && remote.everFailed)) earned.push("engagement-shot");
    if (tries.fails >= 5) earned.push("satavodka");
    if (tries.tle) earned.push("drunken-deception");
    if (tries.err) earned.push("pukey");
    if (tries.opened && now - tries.opened <= 10 * 60 * 1000) earned.push("astaquila");
    // lazy but Accepted: slower than 90% of people (LeetCode's "beats X%");
    // or the opposite, beats 100%
    if (remote && remote.acId) {
      const pct = await runtimePercentile(remote.acId).catch(() => null);
      if (pct !== null && pct < 10) earned.push("belphemead");
      if (pct !== null && pct >= 99.95) earned.push("bunny");
    }
    if (remote) {
      if (remote.kinds >= 3) earned.push("pukey-kiss");
      if (!remote.solvedBefore && remote.firstFail && now / 1000 - remote.firstFail >= 7 * 86400) earned.push("one-night-stand");
    }
    const hour = new Date().getHours();
    if (hour < 5) earned.push("hellspirytus");
    note(slug, (n) => { n.fails = 0; n.tle = false; n.err = false; });

    // facts about the problem and you
    let q = null, daily = null, user = null;
    try {
      const j = await gql(`query fsAchQ($s: String!) {
        question(titleSlug: $s) { difficulty acRate topicTags { slug } }
        activeDailyCodingChallengeQuestion { question { titleSlug } }
        userStatus { username isSignedIn }
      }`, { s: slug });
      q = j.data && j.data.question;
      daily = j.data && j.data.activeDailyCodingChallengeQuestion;
      user = j.data && j.data.userStatus;
    } catch (e) { console.warn("[Femme Soule] achievements:", e); }
    if (q) {
      if (q.difficulty === "Hard") earned.push("lucifabsinthe");
      if (q.difficulty === "Hard" && remote && remote.prior === 0) earned.push("pandoras-box");
      if (q.acRate && q.acRate < 40) earned.push("leviavit");
      const weak = await local("weakTopics", []);
      const weakSet = new Set(weak.map((w) => w.slug));
      if (q.topicTags.some((t) => weakSet.has(t.slug))) earned.push("goddess-fragment");
    }
    if (daily && daily.question && daily.question.titleSlug === slug) earned.push("asmoretto");
    const pick = await local("fsPickSlug", null);
    if (pick === slug) { earned.push("goddess-regained"); chrome.storage.local.set({ fsPickSlug: null }); }

    // your day: different problems solved today
    const day = await local("fsDay", { date: "", slugs: [] });
    if (day.date !== today()) { day.date = today(); day.slugs = []; }
    const firstTimeToday = !day.slugs.includes(slug);
    if (firstTimeToday) day.slugs.push(slug);
    chrome.storage.local.set({ fsDay: day });
    if (firstTimeToday && day.slugs.length === 3) earned.push("mammotreau");
    if (firstTimeToday && day.slugs.length === 5) earned.push("beelzebourbon");

    // streaks, coming back, milestones (from your LeetCode profile)
    if (user && user.isSignedIn) {
      try {
        const j = await gql(`query fsAchU($u: String!) {
          matchedUser(username: $u) {
            submitStatsGlobal { acSubmissionNum { difficulty count } }
            userCalendar { submissionCalendar }
          }
        }`, { u: user.username });
        const mu = j.data && j.data.matchedUser;
        if (mu) {
          const days = dayIndexes(mu.userCalendar.submissionCalendar);
          const t = Math.floor(now / 86400000);
          days.add(t); // today counts, even if LeetCode's calendar hasn't caught up
          let streak = 0;
          for (let d = t; days.has(d); d--) streak++;
          for (const a of FS_ACH) if (a.streak && streak >= a.streak) earned.push(a.id);
          const all = mu.submitStatsGlobal.acSubmissionNum.find((x) => x.difficulty === "All");
          const solved = all ? all.count : 0;
          for (const a of FS_ACH) if (a.solved && solved >= a.solved) earned.push(a.id);
        }
      } catch (e) { console.warn("[Femme Soule] achievements:", e); }
    }

    // what this check saw, for tracking down a missed achievement
    // (console, and chrome.storage.local "fsAchLast")
    const seen = { at: new Date(now).toISOString(), slug, remote, remoteErr, local: { ...tries }, earned: [...new Set(earned)] };
    console.info("[Femme Soule] achievements check", seen);
    chrome.storage.local.set({ fsAchLast: seen });

    const got = await grant([...new Set(earned)], now);
    // best first: new unlocks, then the rarer ones
    return got.sort((a, b) => (b.isNew - a.isNew) || (b.rank - a.rank));
  }

  // On your own profile: quietly hand out milestones and streaks you already
  // reached before the extension was counting. Marked with first = 0.
  async function backfill(solved, bestStreak) {
    const store = await sync("fsAch", {});
    let changed = false;
    for (const a of FS_ACH) {
      if (store[a.id]) continue;
      if ((a.solved && solved >= a.solved) || (a.streak && bestStreak >= a.streak)) {
        store[a.id] = { n: 1, first: 0, last: 0 };
        changed = true;
      }
    }
    if (changed) chrome.storage.sync.set({ fsAch: store });
    return store;
  }

  /* ---------------- full history ----------------
     On your own profile, read your whole LeetCode history once and work out
     every achievement that history can prove, with real dates: milestones,
     streaks, Drunken Deception and the rest. After the first run only
     problems you've submitted to since are fetched again (cached in
     chrome.storage.local). Astaquila (needs the time you opened a problem)
     and Femme's advice stay live-only. */
  const FROM_HISTORY = ["first-toast", "engagement-shot", "lucifabsinthe", "leviavit", "satavodka",
    "drunken-deception", "pukey", "asmoretto", "hellspirytus", "belphemead", "mammotreau",
    "beelzebourbon", "silver-key", "golden-key", "delirium", "riveder-le-stelle", "lussuria",
    "paradise-lost", "perdition", "one-night-stand", "pukey-kiss", "pandoras-box", "bunny"];
  const CODE = { "Accepted": "A", "Time Limit Exceeded": "T", "Wrong Answer": "W", "Runtime Error": "R",
    "Compile Error": "C", "Memory Limit Exceeded": "M", "Output Limit Exceeded": "O" };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function gqlRetry(query, variables) {
    let last;
    for (let i = 0; i < 4; i++) {
      if (i) await sleep(1500 * i);
      try {
        const j = await gql(query, variables);
        if (j.data) return j;
        last = new Error((j.errors && j.errors[0] && j.errors[0].message) || "no data");
      } catch (e) { last = e; }
    }
    throw last;
  }
  // run jobs a few at a time so LeetCode doesn't start refusing requests
  async function pool(items, size, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: size }, async () => {
      while (i < items.length) { const it = items[i++]; await fn(it); await sleep(120); }
    }));
  }

  let syncing = null;
  function syncHistory(user, progress) {
    if (!syncing) syncing = doSync(user, progress || (() => {})).finally(() => { syncing = null; });
    return syncing;
  }

  async function doSync(user, progress) {
    const key = "fsHist_" + user;
    const cache = await local(key, null) || { problems: {}, pct: {}, daily: {}, synced: 0 };
    const save = () => new Promise((r) => chrome.storage.local.set({ [key]: cache }, r));

    // 1. every problem you've solved, with when you last submitted to it
    progress("Finding your solved problems\u2026");
    const LQ = `query fsHistList($f: UserProgressQuestionListInput) {
      userProgressQuestionList(filters: $f) { totalNum questions { titleSlug difficulty lastSubmittedAt } }
    }`;
    const solved = [];
    for (let skip = 0, total = 1; skip < total && skip < 10000; skip += 100) {
      const l = (await gqlRetry(LQ, { f: { skip, limit: 100, questionStatus: "SOLVED" } })).data.userProgressQuestionList;
      total = l.totalNum;
      solved.push(...l.questions);
    }

    // 2. submissions of problems that are new or changed since last time
    const todo = solved.filter((q) => !cache.problems[q.titleSlug] || cache.problems[q.titleSlug].last !== q.lastSubmittedAt);
    const SQ = `query fsHistSubs($s: String!, $o: Int!) {
      questionSubmissionList(offset: $o, limit: 40, questionSlug: $s) { hasNext submissions { id statusDisplay timestamp } }
    }`;
    let done = 0;
    await pool(todo, 3, async (q) => {
      const subs = [];
      for (let o = 0; o < 2000; o += 40) {
        const l = (await gqlRetry(SQ, { s: q.titleSlug, o })).data.questionSubmissionList;
        for (const x of l.submissions) subs.push([Number(x.timestamp), CODE[x.statusDisplay] || "X", x.statusDisplay === "Accepted" ? Number(x.id) : 0]);
        if (!l.hasNext) break;
      }
      subs.sort((a, b) => a[0] - b[0]);
      const old = cache.problems[q.titleSlug] || {};
      cache.problems[q.titleSlug] = { last: q.lastSubmittedAt, d: (q.difficulty || "")[0] || "", ac: old.ac, subs };
      if (++done % 20 === 0) { progress(`Reading your submissions\u2026 ${done} / ${todo.length} problems`); await save(); }
    });
    await save();

    // 3. acceptance rates (for Leviavit), 25 problems per request
    const needAc = Object.keys(cache.problems).filter((sl) => cache.problems[sl].ac == null);
    for (let i = 0; i < needAc.length; i += 25) {
      const part = needAc.slice(i, i + 25);
      const q = "query fsHistAc {" + part.map((sl, k) => `p${k}: question(titleSlug: ${JSON.stringify(sl)}) { acRate }`).join(" ") + "}";
      const j = await gqlRetry(q, {});
      part.forEach((sl, k) => { cache.problems[sl].ac = j.data[`p${k}`] ? j.data[`p${k}`].acRate : 100; });
      progress(`Checking acceptance rates\u2026 ${Math.min(i + 25, needAc.length)} / ${needAc.length}`);
    }

    // 4. runtime percentiles of every Accepted (for Belphemead); kept once known
    const needPct = [];
    for (const sl in cache.problems) for (const s of cache.problems[sl].subs) if (s[1] === "A" && s[2] && cache.pct[s[2]] == null) needPct.push(s[2]);
    done = 0;
    const PQ = `query fsHistPct($id: Int!) { submissionDetails(submissionId: $id) { runtimePercentile } }`;
    await pool(needPct, 3, async (id) => {
      try {
        const d = (await gqlRetry(PQ, { id })).data.submissionDetails;
        cache.pct[id] = d && typeof d.runtimePercentile === "number" ? Math.round(d.runtimePercentile * 10) / 10 : -1;
      } catch (e) { /* try again next sync */ }
      if (++done % 25 === 0) { progress(`Checking runtimes\u2026 ${done} / ${needPct.length}`); await save(); }
    });
    await save();

    // 5. Daily Challenges for every month you've been active (past months never change)
    let first = Infinity;
    for (const sl in cache.problems) for (const s of cache.problems[sl].subs) first = Math.min(first, s[0]);
    if (first < Infinity) {
      const d = new Date(first * 1000), now = new Date();
      const thisMonth = now.toISOString().slice(0, 7);
      for (let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth() + 1); m === 12 ? (y++, m = 1) : m++) {
        const ym = `${y}-${String(m).padStart(2, "0")}`;
        if (cache.daily[ym] && ym !== thisMonth) continue;
        const j = await gqlRetry(`query fsHistDaily($y: Int!, $m: Int!) { dailyCodingChallengeV2(year: $y, month: $m) { challenges { date question { titleSlug } } } }`, { y, m });
        const map = {};
        for (const c of j.data.dailyCodingChallengeV2.challenges) map[c.date] = c.question.titleSlug;
        cache.daily[ym] = map;
      }
    }

    // 6. calendar days for streaks (every year you've been active)
    const CQ = `query fsHistCal($u: String!, $y: Int) { matchedUser(username: $u) { userCalendar(year: $y) { activeYears submissionCalendar } } }`;
    const cur = (await gqlRetry(CQ, { u: user, y: null })).data.matchedUser.userCalendar;
    const days = new Set();
    for (const y of cur.activeYears || []) {
      const cal = (await gqlRetry(CQ, { u: user, y })).data.matchedUser.userCalendar;
      for (const t of Object.keys(JSON.parse(cal.submissionCalendar || "{}"))) days.add(Math.floor(Number(t) / 86400));
    }
    for (const sl in cache.problems) for (const s of cache.problems[sl].subs) days.add(Math.floor(s[0] / 86400));

    cache.synced = Date.now();
    await save();

    // 7. work out the achievements and store them
    const result = computeFromHistory(cache, days);
    const store = await sync("fsAch", {});
    for (const id of FROM_HISTORY) {
      if (result[id]) store[id] = result[id];
      else delete store[id];
    }
    await new Promise((r) => chrome.storage.sync.set({ fsAch: store }, r));
    return { store, synced: cache.synced, problems: Object.keys(cache.problems).length };
  }

  function computeFromHistory(cache, days) {
    const res = {};
    // n = how many Accepted earned it; problems on which it was earned are
    // counted too (p), so the card can say "×447 Accepted on 300 problems"
    const seen = {};
    const add = (id, t, sl) => {
      const ms = t * 1000;
      const o = res[id] || (res[id] = { n: 0, first: ms, last: ms });
      o.n++; o.first = Math.min(o.first, ms); o.last = Math.max(o.last, ms);
      if (sl) (seen[id] || (seen[id] = new Set())).add(sl);
    };
    const once = (id, t) => { if (!res[id]) res[id] = { n: 1, first: t * 1000, last: t * 1000 }; };
    const localDay = (t) => new Date(t * 1000).toLocaleDateString("en-CA");
    const utcDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
    const firstAc = [];           // first Accepted time of each problem (milestones)
    const perDay = {};            // local day -> [time of each new problem solved that day]

    for (const sl in cache.problems) {
      const p = cache.problems[sl];
      let fails = 0, tle = false, err = false, ever = false, firstDone = false, firstFail = 0, count = 0;
      let kinds = new Set();
      const solvedToday = new Set();
      for (const [t, c, id] of p.subs) {
        count++;
        if (c !== "A") {
          fails++; ever = true;
          kinds.add(failKind(c));
          if (!firstFail) firstFail = t;
          if (c === "T") tle = true;
          if (c === "R" || c === "C") err = true;
          continue;
        }
        add("first-toast", t, sl);
        if (!ever) add("engagement-shot", t, sl);
        if (fails >= 5) add("satavodka", t, sl);
        if (tle) add("drunken-deception", t, sl);
        if (err) add("pukey", t, sl);
        if (p.d === "H") add("lucifabsinthe", t, sl);
        if (p.ac != null && p.ac < 40) add("leviavit", t, sl);
        if (new Date(t * 1000).getHours() < 5) add("hellspirytus", t, sl);
        const dm = cache.daily[utcDay(t).slice(0, 7)];
        if (dm && dm[utcDay(t)] === sl) add("asmoretto", t, sl);
        const pc = cache.pct[id];
        if (pc != null && pc >= 0 && pc < 10) add("belphemead", t, sl);
        if (pc != null && pc >= 100) add("bunny", t, sl);
        if (kinds.size >= 3) add("pukey-kiss", t, sl);
        if (!firstDone && firstFail && t - firstFail >= 7 * 86400) add("one-night-stand", t, sl);
        if (count === 1 && p.d === "H") add("pandoras-box", t, sl);
        if (!firstDone) { firstAc.push(t); firstDone = true; }
        const ld = localDay(t);
        if (!solvedToday.has(ld)) { solvedToday.add(ld); (perDay[ld] = perDay[ld] || []).push(t); }
        fails = 0; tle = false; err = false; kinds = new Set();
      }
    }
    // 3 / 5 different problems in a day: once per day, dated at the 3rd / 5th
    for (const d in perDay) {
      const ts = perDay[d].sort((a, b) => a - b);
      if (ts.length >= 3) add("mammotreau", ts[2]);
      if (ts.length >= 5) add("beelzebourbon", ts[4]);
    }
    // milestones: dated when the Nth different problem was solved
    firstAc.sort((a, b) => a - b);
    for (const a of FS_ACH) if (a.solved && firstAc.length >= a.solved) once(a.id, firstAc[a.solved - 1]);
    // streaks: the day the run of days in a row first reached 7 / 30
    const sorted = [...days].sort((a, b) => a - b);
    let run = 0;
    for (let i = 0; i < sorted.length; i++) {
      run = i && sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
      for (const a of FS_ACH) if (a.streak && run === a.streak) once(a.id, sorted[i] * 86400 + 43200);
    }
    for (const id in seen) res[id].p = seen[id].size;
    return res;
  }

  return { onOpen, onFail, onAccepted, backfill, syncHistory, computeFromHistory, load: () => sync("fsAch", {}) };
})();
