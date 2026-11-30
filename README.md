# DevAscent

An interview prep roadmap for software engineers aiming at top product companies, whether that's Big Tech, a fast-growing startup or any strong engineering team. It covers DSA, low-level design, system design, a daily log and mock interviews, with a customisable 26-week plan, progress tracking and light/dark mode.

Static site with no build step; it works offline once installed.

## Run locally

```bash
python3 -m http.server 8080   # then open http://localhost:8080
```

## Deploy

GitHub Pages: Settings → Pages → Deploy from branch → `main` / root.

## Daily habit: streak, XP goal and reminders

`engage.js` adds a streak chip in the header, a daily XP goal, streak freezes, levels and reminders. Ticking a task (10 XP), solving a problem (15), mastering a pattern (20), finishing a study guide (20) or a daily-log item (10) earns XP. Tap the flame to set the goal and reminder time, enable notifications, or add a daily calendar reminder. Notifications are local (no server); the calendar reminder is the reliable option. Your streak is included in Export backup.

## LeetCode daily problem and contests

The LeetCode tab shows today's daily problem (with a countdown to the 00:00 UTC reset), the next Weekly and Biweekly contests in your local time with "Add to calendar" (.ics, repeating), the questions from recent contests and the last two weeks of daily problems. Ticking any of them marks it solved like the rest of the app, earns XP and counts on the Dashboard, where a small "LeetCode today" card also appears.

LeetCode's API blocks browser requests, so `.github/workflows/leetcode.yml` runs `scripts/fetch-leetcode.mjs` on GitHub after each daily reset and each contest, and commits `data/leetcode.json`. If that file is stale the page falls back to a community API for the daily problem. Contest times are computed locally, so countdowns work offline. Run it by hand from Actions → "LeetCode daily + contests" → Run workflow.
