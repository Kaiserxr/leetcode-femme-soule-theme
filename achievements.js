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
    const t = { fails: 0, tle: false, err: false, acId: null, everFailed: false };
    // skip the Accepted you just got (if LeetCode has it listed already)
    if (subs[0] && subs[0].statusDisplay === "Accepted" && now / 1000 - Number(subs[0].timestamp) < 300) t.acId = Number(subs.shift().id);
    // Engagement Shot is a true one-shot: any failed submission on this
    // problem, ever, rules it out for good
    t.everFailed = subs.some((x) => x.statusDisplay !== "Accepted");
    for (const x of subs) {
      if (x.statusDisplay === "Accepted") break; // your previous solve: older attempts don't count
      t.fails++;
      if (/^Time Limit/i.test(x.statusDisplay)) t.tle = true;
      if (/^(Runtime|Compile) Error/i.test(x.statusDisplay)) t.err = true;
    }
    return t;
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
    // lazy but Accepted: slower than 90% of people (LeetCode's "beats X%")
    if (remote && remote.acId) {
      const pct = await runtimePercentile(remote.acId).catch(() => null);
      if (pct !== null && pct < 10) earned.push("belphemead");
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

  return { onOpen, onFail, onAccepted, backfill, load: () => sync("fsAch", {}) };
})();
