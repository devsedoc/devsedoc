// Draws assets/activity.svg, the plus-shaped activity graph in the README.
// Run daily by .github/workflows/activity.yml. No packages needed.
import { writeFileSync } from "node:fs";

const USER = "devsedoc";
const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};

/* Data. Any problem stops the script, so the last good graph stays. */
async function count(kind, query) {
  const r = await fetch(`https://api.github.com/search/${kind}?per_page=1&q=${encodeURIComponent(query)}`, { headers });
  if (!r.ok) throw new Error(`${query}: GitHub answered ${r.status}`);
  return (await r.json()).total_count;
}
const [commits, prs, issues, reviews] = await Promise.all([
  count("commits", `author:${USER}`),
  count("issues", `type:pr author:${USER}`),
  count("issues", `type:issue author:${USER}`),
  count("issues", `type:pr reviewed-by:${USER} -author:${USER}`),
]);
if (!commits) throw new Error("No commits found");

const page = await fetch(`https://github.com/users/${USER}/contributions`);
if (!page.ok) throw new Error(`Contributions: GitHub answered ${page.status}`);
const html = await page.text();
const n = {};
for (const m of html.matchAll(/<tool-tip[^>]*for="(contribution-day-component-[\d-]+)"[^>]*>\s*([\d,]+) contribution/g))
  n[m[1]] = Number(m[2].replace(/,/g, ""));
const days = [];
for (const [td] of html.matchAll(/<td[^>]*data-date[^>]*>/g)) {
  const date = td.match(/data-date="([\d-]+)"/)?.[1];
  const id = td.match(/id="(contribution-day-component-[\d-]+)"/)?.[1];
  if (date && id) days.push({ date, n: n[id] ?? 0 });
}
if (days.length < 300) throw new Error(`Only found ${days.length} days, the page may have changed`);
days.sort((a, b) => a.date.localeCompare(b.date));
const total = days.reduce((s, d) => s + d.n, 0);
const active = days.filter((d) => d.n).length;
let run = 0, longest = 0;
for (const d of days) longest = Math.max(longest, (run = d.n ? run + 1 : 0));

/* Drawing. Square-root scale, so small numbers stay visible next to commits. */
const cx = 270, cy = 190, R = 108, top = Math.max(commits, prs, issues, reviews);
const len = (v) => (v ? Math.max(14, R * Math.sqrt(v / top)) : 0);
const tips = [[cx, cy - len(commits)], [cx + len(prs), cy], [cx, cy + len(issues)], [cx - len(reviews), cy]].map((p) => p.map((v) => v.toFixed(1)));
const text = (x, y, s, size, fill, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${s}</text>`;
const arm = (x, y, value, name, anchor) =>
  text(x, y, value, 24, "#FFFFFF", `font-weight="700" text-anchor="${anchor}"`) + text(x, y + 22, name, 17, "#8B949E", `text-anchor="${anchor}"`);
const stat = (y, value, name) => text(580, y, value, 44, "url(#name)", 'font-weight="700"') + text(580, y + 26, name, 18, "#8B949E");
const plural = (v, one) => `${v} ${one}${v === 1 ? "" : "s"}`;
const label = `${plural(commits, "commit")}, ${plural(prs, "pull request")}, ${plural(issues, "issue")}, ${plural(reviews, "code review")}. ${total} contributions in the last year, longest streak ${plural(longest, "day")}, ${plural(active, "active day")}.`;

writeFileSync(new URL("../assets/activity.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 380" role="img" aria-label="${label}">
<defs>
<linearGradient id="name" gradientUnits="userSpaceOnUse" x1="580" y1="0" x2="700" y2="0"><stop offset="0" stop-color="#38BDF8"/><stop offset="1" stop-color="#A78BFA"/></linearGradient>
<linearGradient id="fill" gradientUnits="userSpaceOnUse" x1="${cx}" y1="${cy - R}" x2="${cx}" y2="${cy + 20}"><stop offset="0" stop-color="#38BDF8"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".22"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></radialGradient>
<pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#30363D"/></pattern>
<clipPath id="card"><rect width="840" height="380" rx="12"/></clipPath>
</defs>
<style>text{font-family:"Segoe UI",Ubuntu,Helvetica,Arial,sans-serif}.shape{transform-origin:${cx}px ${cy}px;animation:open .9s cubic-bezier(.22,1,.36,1) both}@keyframes open{from{transform:scale(.4)}}@media(prefers-reduced-motion:reduce){.shape{animation:none}}</style>
<g clip-path="url(#card)"><rect width="840" height="380" fill="#0D1117"/><rect width="840" height="380" fill="url(#dots)"/><circle cx="${cx}" cy="${cy}" r="230" fill="url(#glow)"/></g>
<path d="M${cx} ${cy - R}V${cy + R}M${cx - R} ${cy}H${cx + R}" stroke="#30363D" stroke-width="4" stroke-linecap="round"/>
<g class="shape"><path d="M${tips.map((p) => p.join(" ")).join("L")}Z" fill="#8B5CF6" fill-opacity=".28"/>
<path d="${tips.map((p) => `M${cx} ${cy}L${p.join(" ")}`).join("")}" stroke="url(#fill)" stroke-width="4" stroke-linecap="round"/>
${tips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#0D1117" stroke="#38BDF8" stroke-width="3"/>`).join("")}</g>
${arm(cx, cy - R - 38, commits, "Commits", "middle")}${arm(cx + R + 16, cy - 4, prs, "Pull requests", "start")}${arm(cx, cy + R + 32, issues, "Issues", "middle")}${arm(cx - R - 16, cy - 4, reviews, "Code review", "end")}
<path d="M540 70V310" stroke="#30363D"/>
${stat(104, total, "contributions this past year")}${stat(204, longest, `${longest === 1 ? "day" : "days"} in my longest streak`)}${stat(304, active, "active days this past year")}
<rect x=".5" y=".5" width="839" height="379" rx="12" fill="none" stroke="#30363D"/>
</svg>
`);
console.log(label);
