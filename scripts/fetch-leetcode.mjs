// Fetches the LeetCode daily problem and the latest Weekly/Biweekly contest questions
// and writes data/leetcode.json, which the site reads same-origin (LeetCode's API blocks
// browser CORS, so this runs server-side in a GitHub Action). Node 20+, no dependencies.
// History is merged with the previous file, so a failed run never wipes good data.
import { readFile, writeFile, mkdir } from "node:fs/promises";

const OUT = new URL("../data/leetcode.json", import.meta.url);
const GQL = "https://leetcode.com/graphql";
const HEADERS = {
  "Content-Type": "application/json",
  "Referer": "https://leetcode.com/",
  "Origin": "https://leetcode.com",
  "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
};
const MIN = 6e4, WEEK = 7 * 24 * 60 * MIN;
// Anchors: Weekly 373 = Sun 2023-11-26 02:30 UTC (08:00 IST); Biweekly 104 = Sat 2023-05-13 14:30 UTC (20:00 IST).
const SERIES = {
  weekly:   { anchorNo: 373, anchor: Date.UTC(2023, 10, 26, 2, 30), period: WEEK,     slug: n => `weekly-contest-${n}`,   title: n => `Weekly Contest ${n}`,   keep: 6 },
  biweekly: { anchorNo: 104, anchor: Date.UTC(2023, 4, 13, 14, 30), period: 2 * WEEK, slug: n => `biweekly-contest-${n}`, title: n => `Biweekly Contest ${n}`, keep: 3 }
};
const DURATION = 90 * MIN;
const DIFF_BY_CREDIT = c => (c <= 3 ? "Easy" : c <= 5 ? "Medium" : "Hard");

async function withTimeout(url, opts = {}, ms = 20000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctl.signal }); } finally { clearTimeout(t); }
}
async function gql(query, variables = {}) {
  const r = await withTimeout(GQL, { method: "POST", headers: HEADERS, body: JSON.stringify({ query, variables }) });
  if (!r.ok) throw new Error(`graphql ${r.status}`);
  const j = await r.json();
  if (j.errors) throw new Error("graphql: " + JSON.stringify(j.errors).slice(0, 200));
  return j.data;
}
const tags = q => (q.topicTags || []).map(t => t.name);

async function fetchDaily() {
  const d = await gql(`query{activeDailyCodingChallengeQuestion{date link question{questionFrontendId title titleSlug difficulty acRate isPaidOnly topicTags{name}}}}`);
  const a = d.activeDailyCodingChallengeQuestion, q = a.question;
  return { date: a.date, id: q.questionFrontendId, title: q.title, slug: q.titleSlug, difficulty: q.difficulty,
           acRate: Math.round(q.acRate * 10) / 10, paid: !!q.isPaidOnly, tags: tags(q) };
}

async function questionMeta(slug) {
  try {
    const d = await gql(`query($s:String!){question(titleSlug:$s){questionFrontendId difficulty topicTags{name}}}`, { s: slug });
    return d.question ? { id: d.question.questionFrontendId, difficulty: d.question.difficulty, tags: tags(d.question) } : {};
  } catch { return {}; }
}

async function contestQuestions(slug) {
  // 1) REST endpoint used by the contest page
  try {
    const r = await withTimeout(`https://leetcode.com/contest/api/info/${slug}/`, { headers: HEADERS });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.questions) && j.questions.length) return j.questions.map(q => ({ title: q.title, slug: q.title_slug, credit: q.credit }));
    }
  } catch { /* fall through */ }
  // 2) GraphQL fallback
  try {
    const d = await gql(`query($s:String!){contestQuestionList(contestSlug:$s){title titleSlug credit}}`, { s: slug });
    const l = d.contestQuestionList;
    if (Array.isArray(l) && l.length) return l.map(q => ({ title: q.title, slug: q.titleSlug, credit: q.credit }));
  } catch { /* give up */ }
  return null;
}

function latestFinished(s, now) {
  const k = Math.floor((now - DURATION - s.anchor) / s.period);
  return k < 0 ? null : { no: s.anchorNo + k, start: s.anchor + k * s.period };
}

async function main() {
  let prev = {};
  try { prev = JSON.parse(await readFile(OUT, "utf8")); } catch { /* first run */ }
  const now = Date.now(), out = { updated: new Date(now).toISOString(), daily: prev.daily || null, dailies: prev.dailies || [], contests: prev.contests || {} };
  let ok = 0;

  try {
    const d = await fetchDaily();
    out.daily = d; ok++;
    out.dailies = [d, ...out.dailies.filter(x => x.date !== d.date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    console.log("daily:", d.date, d.title);
  } catch (e) { console.warn("daily failed:", e.message); }

  for (const [kind, s] of Object.entries(SERIES)) {
    const list = (out.contests[kind] || []).slice();
    const last = latestFinished(s, now);
    if (!last) continue;
    // the latest finished one, plus any recent ones we are missing questions for
    for (let i = 0; i < s.keep; i++) {
      const no = last.no - i, slug = s.slug(no), have = list.find(c => c.slug === slug);
      if (have && have.questions && have.questions.length) continue;
      if (i > 1 && have) continue;                     // don't hammer old contests every run
      const qs = await contestQuestions(slug);
      const entry = { slug, no, title: s.title(no), start: new Date(last.start - i * s.period).toISOString(), questions: [] };
      if (qs) {
        for (const q of qs) {
          const m = await questionMeta(q.slug);
          entry.questions.push({ id: m.id || null, title: q.title, slug: q.slug, credit: q.credit, difficulty: m.difficulty || DIFF_BY_CREDIT(q.credit), tags: m.tags || [] });
        }
        ok++;
        console.log(`${slug}: ${qs.length} questions`);
      } else console.warn(`${slug}: questions unavailable`);
      const idx = list.findIndex(c => c.slug === slug);
      if (idx >= 0) { if (entry.questions.length) list[idx] = entry; } else list.push(entry);
    }
    out.contests[kind] = list.sort((a, b) => b.no - a.no).slice(0, s.keep);
  }

  await mkdir(new URL("../data/", import.meta.url), { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 1) + "\n");
  if (!ok) { console.error("Nothing fetched this run (kept previous data)."); process.exitCode = prev.daily ? 0 : 1; }
}
main();
