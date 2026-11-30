/* DevAscent: LeetCode daily problem, upcoming contests and recent contest questions.
 * Data: data/leetcode.json (refreshed by .github/workflows/leetcode.yml, since LeetCode blocks browser CORS),
 * with a community API as fallback for the daily problem. Contest times are computed locally, so the
 * countdowns work offline. Ticks reuse the app's solved set ("s:<slug>"), so they sync, persist and earn XP.
 * Runs after the main inline script: uses its globals done, lc, esc, showTab. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  if (!$("lcDailyBody")) return;

  const E = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const link = s => (typeof lc === "function" ? lc(s) : `https://leetcode.com/problems/${s}/`);
  const isDone = s => typeof done !== "undefined" && done.has("s:" + s);
  const D = { Easy: "E", Medium: "M", Hard: "H" };
  const CACHE = "faang-run-2027-lclive";
  const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY, DUR = 90 * MIN;

  /* ---------- contest schedule (stable since 2023; anchors match the fetch script) ---------- */
  const SERIES = {
    weekly:   { name: "Weekly",   no0: 373, t0: Date.UTC(2023, 10, 26, 2, 30), period: WEEK,     slug: n => `weekly-contest-${n}` },
    biweekly: { name: "Biweekly", no0: 104, t0: Date.UTC(2023, 4, 13, 14, 30), period: 2 * WEEK, slug: n => `biweekly-contest-${n}` }
  };
  // the contest that is running now, or the next one to start
  function nextOf(s, now) {
    const k = Math.max(0, Math.ceil((now - DUR - s.t0) / s.period));
    const start = s.t0 + k * s.period;
    return { no: s.no0 + k, start, end: start + DUR, slug: s.slug(s.no0 + k), live: now >= start && now < start + DUR };
  }
  const fmtWhen = t => new Date(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fmtDate = iso => new Date(iso + "T00:00:00Z").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  function left(ms) {
    if (ms <= 0) return "now";
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / HOUR), m = Math.floor(ms % HOUR / MIN);
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
  }
  const utcToday = () => new Date().toISOString().slice(0, 10);
  const nextReset = () => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1); };

  /* ---------- data ---------- */
  let data = { daily: null, dailies: [], contests: {} };
  try { data = Object.assign(data, JSON.parse(localStorage.getItem(CACHE)) || {}); } catch (e) {}
  const keep = () => { try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch (e) {} };

  function mergeDaily(d) {
    if (!d || !d.slug || !d.date) return;
    if (!data.daily || d.date >= data.daily.date) data.daily = d;
    data.dailies = [d, ...(data.dailies || []).filter(x => x.date !== d.date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  }
  // community API shapes: alfa-leetcode-api /daily (flat) or raw GraphQL
  function parseDaily(j) {
    if (!j || typeof j !== "object") return null;
    const a = (j.data && j.data.activeDailyCodingChallengeQuestion) || j.activeDailyCodingChallengeQuestion;
    if (a && a.question) {
      const q = a.question;
      return { date: a.date, id: q.questionFrontendId, title: q.title, slug: q.titleSlug, difficulty: q.difficulty, paid: !!q.isPaidOnly, tags: (q.topicTags || []).map(t => t.name) };
    }
    if (j.titleSlug && j.date) return { date: String(j.date).slice(0, 10), id: j.questionFrontendId, title: j.questionTitle || j.title, slug: j.titleSlug, difficulty: j.difficulty, paid: !!j.isPaidOnly, tags: (j.topicTags || []).map(t => t.name) };
    return null;
  }
  async function getJSON(url, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 15000);
    try { const r = await fetch(url, { signal: ctl.signal, cache: "no-store" }); return r.ok ? await r.json() : null; }
    catch (e) { return null; } finally { clearTimeout(t); }
  }
  async function load() {
    load.last = Date.now();
    const j = await getJSON("data/leetcode.json?t=" + Math.floor(Date.now() / (10 * MIN)), 10000);
    if (j) {
      (j.dailies || []).slice().reverse().forEach(mergeDaily);
      if (j.daily) mergeDaily(j.daily);
      if (j.contests) data.contests = j.contests;
      data.updated = j.updated;
    }
    if (!data.daily || data.daily.date < utcToday()) {
      for (const u of ["https://alfa-leetcode-api.onrender.com/daily", "https://alfa-leetcode-api.onrender.com/dailyQuestion"]) {
        const d = parseDaily(await getJSON(u, 25000));
        if (d) { mergeDaily(d); break; }
      }
    }
    keep(); renderAll();
  }

  /* ---------- rows (same markup and solved key as the Problems tab) ---------- */
  function row(q, prefix, extra) {
    const on = isDone(q.slug), id = `lc-${prefix}-${q.slug}`, d = D[q.difficulty];
    return `<div class="row prob${on ? " done" : ""}"><input type="checkbox" id="${id}" data-k="s:${E(q.slug)}" aria-label="Solved ${E(q.title)}" ${on ? "checked" : ""}>` +
      `<span class="pt">${extra || ""}<a href="${link(q.slug)}" target="_blank" rel="noopener">${q.id ? E(q.id) + ". " : ""}${E(q.title)}</a>` +
      `${d ? `<span class="diff ${d}">${E(q.difficulty)}</span>` : ""}${q.paid ? '<span class="prem">Premium</span>' : ""}</span><span></span></div>`;
  }

  function renderDaily() {
    const b = $("lcDailyBody"), d = data.daily, fresh = d && d.date === utcToday();
    $("lcDailyWhen").textContent = d ? fmtDate(d.date) : "";
    if (!d) {
      b.innerHTML = `<p class="note">Couldn't load today's problem. <a href="https://leetcode.com/problemset/" target="_blank" rel="noopener">Open it on LeetCode ↗</a></p>`;
      return;
    }
    b.innerHTML = `<div class="rows">${row(d, "daily")}</div>` +
      (d.tags && d.tags.length ? `<div class="lcq">${d.tags.slice(0, 6).map(t => `<span class="lctag">${E(t)}</span>`).join("")}</div>` : "") +
      `<div class="lcmeta"><span class="note">${fresh ? "New problem in" : "Showing the last one we have · next in"} <b id="lcReset">${left(nextReset() - Date.now())}</b>${d.acRate ? ` · ${d.acRate}% acceptance` : ""}</span></div>`;
  }

  function renderNext() {
    const now = Date.now();
    const rows = Object.entries(SERIES).map(([k, s]) => {
      const c = nextOf(s, now);
      return `<div class="lcc"><div><b>${s.name} Contest ${c.no}</b><p class="note">${fmtWhen(c.start)} · 90 min · <a href="https://leetcode.com/contest/${c.slug}/" target="_blank" rel="noopener">${c.live ? "Join now ↗" : "Register ↗"}</a> · <a href="#" data-ics="${k}">Add to calendar</a></p></div>` +
        `<div class="cd" data-cd="${k}">${c.live ? "LIVE · ends in " + left(c.end - now) : "in " + left(c.start - now)}</div></div>`;
    }).join("");
    $("lcNextBody").innerHTML = rows + `<p class="note" style="margin-top:8px">Missed one? Every past contest can be taken as a timed <a href="https://leetcode.com/contest/" target="_blank" rel="noopener">virtual contest ↗</a>.</p>`;
  }

  let pick = null;
  function contestList() {
    const c = data.contests || {};
    return [...(c.weekly || []), ...(c.biweekly || [])].filter(x => x.questions && x.questions.length).sort((a, b) => b.start.localeCompare(a.start));
  }
  function renderContest() {
    const list = contestList(), b = $("lcContestBody");
    if (!list.length) {
      const w = nextOf(SERIES.weekly, Date.now()), last = w.no - 1;
      b.innerHTML = `<p class="note">Questions appear here after each contest ends. Until then: <a href="https://leetcode.com/contest/weekly-contest-${last}/" target="_blank" rel="noopener">Weekly Contest ${last} ↗</a></p>`;
      $("lcContestWhen").textContent = "";
      return;
    }
    if (!pick || !list.some(x => x.slug === pick)) pick = list[0].slug;
    const cur = list.find(x => x.slug === pick), solved = cur.questions.filter(q => isDone(q.slug)).length;
    $("lcContestWhen").textContent = `${fmtWhen(Date.parse(cur.start))} · ${solved}/${cur.questions.length} solved`;
    b.innerHTML = `<div class="lcchips">${list.map(x => `<button type="button" class="chip" data-pick="${E(x.slug)}" aria-pressed="${x.slug === pick}">${E(x.title.replace(" Contest", ""))}</button>`).join("")}</div>` +
      `<div class="rows">${cur.questions.map((q, i) => row(q, cur.slug, `<span class="lcqn">Q${i + 1}</span>`)).join("")}</div>` +
      `<div class="lcmeta"><a class="note" href="https://leetcode.com/contest/${E(cur.slug)}/" target="_blank" rel="noopener">Contest page / virtual attempt ↗</a><a class="note" href="https://leetcode.com/contest/${E(cur.slug)}/ranking/" target="_blank" rel="noopener">Ranking ↗</a></div>`;
  }

  function renderRecent() {
    const today = utcToday(), list = (data.dailies || []).filter(x => x.date !== today).slice(0, 14), b = $("lcRecentBody");
    if (!list.length) { b.innerHTML = `<p class="note">Past daily problems collect here as the days go by.</p>`; return; }
    const open = list.filter(x => !isDone(x.slug)).length;
    b.innerHTML = `<p class="note" style="margin-bottom:6px">${open ? open + " not solved yet" : "All caught up"}</p>` +
      `<div class="rows">${list.map(x => row(x, "past-" + x.date, `<span class="lcqn">${E(fmtDate(x.date).replace(/^\w+,?\s*/, ""))}</span>`)).join("")}</div>`;
  }

  function renderDash() {
    const card = $("lcDash"); if (!card) return;
    const d = data.daily, now = Date.now(), w = nextOf(SERIES.weekly, now), bw = nextOf(SERIES.biweekly, now);
    const c = w.start <= bw.start ? ["Weekly", w] : ["Biweekly", bw];
    card.hidden = false;
    $("lcDashBody").innerHTML = (d ? `<div class="rows">${row(d, "dash")}</div>` : "") +
      `<p class="note" style="margin-top:6px">${c[0]} Contest ${c[1].no} <b data-cd="dash">${c[1].live ? "is live" : "in " + left(c[1].start - now)}</b> · ${fmtWhen(c[1].start)}</p>`;
  }

  function renderAll() { renderDaily(); renderNext(); renderContest(); renderRecent(); renderDash(); }

  /* ---------- calendar (.ics with a repeating rule, so it is set up once) ---------- */
  function ics(kind) {
    const s = SERIES[kind], c = nextOf(s, Date.now());
    const f = t => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DevAscent//LeetCode//EN", "BEGIN:VEVENT",
      `UID:devascent-leetcode-${kind}@devascent`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(c.start)}`, `DTEND:${f(c.end)}`,
      `RRULE:FREQ=WEEKLY;INTERVAL=${kind === "weekly" ? 1 : 2}`, `SUMMARY:LeetCode ${s.name} Contest`,
      "URL:https://leetcode.com/contest/", "DESCRIPTION:Register and join at https://leetcode.com/contest/",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:LeetCode contest in 15 minutes", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" }));
    a.download = `leetcode-${kind}-contest.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- events ---------- */
  document.addEventListener("click", ev => {
    const t = ev.target;
    const p = t.closest && t.closest("[data-pick]");
    if (p) { pick = p.dataset.pick; renderContest(); return; }
    const k = t.closest && t.closest("[data-ics]");
    if (k) { ev.preventDefault(); ics(k.dataset.ics); return; }
    if (t.id === "lcDashGo") { ev.preventDefault(); if (typeof showTab === "function") showTab("leetcode", true); }
  });
  // keep every copy of a problem in sync when it is ticked anywhere (the main handler updates `done` first)
  document.addEventListener("change", ev => {
    const k = ev.target && ev.target.dataset && ev.target.dataset.k;
    if (k && k.startsWith("s:")) setTimeout(() => { renderContest(); renderRecent(); renderDaily(); renderDash(); }, 0);
  });

  /* countdowns: cheap text-only refresh */
  setInterval(() => {
    if (document.hidden) return;
    const now = Date.now(), r = $("lcReset");
    if (r) r.textContent = left(nextReset() - now);
    document.querySelectorAll("[data-cd]").forEach(el => {
      const k = el.dataset.cd;
      if (k === "dash") { renderDash(); return; }
      const c = nextOf(SERIES[k], now);
      el.textContent = c.live ? "LIVE · ends in " + left(c.end - now) : "in " + left(c.start - now);
    });
    if (data.daily && data.daily.date < utcToday() && !load.busy && now - (load.last || 0) > 15 * MIN) { load.busy = true; load().finally(() => { load.busy = false; }); }
  }, 30000);

  renderAll();            // instant from cache
  load();                 // then refresh
})();
