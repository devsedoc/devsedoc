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
  count("issues", `type:pr reviewed-by:${USER}`),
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

/* Whole percentages that always add up to 100 */
const values = [reviews, issues, prs, commits]; // top, right, bottom, left
const sum = values.reduce((a, b) => a + b, 0);
const pct = values.map((v) => Math.floor((100 * v) / sum));
const byRest = values.map((v, k) => [((100 * v) / sum) % 1, k]).sort((a, b) => b[0] - a[0]);
for (let k = 0, left = 100 - pct.reduce((a, b) => a + b, 0); k < left; k++) pct[byRest[k][1]]++;

/* Drawing. The largest value reaches the end of its arm, the rest are in proportion. */
const cx = 270, cy = 190, R = 108, LINE = "#38BDF8";
const [up, right, down, left] = values.map((v) => (R * v) / Math.max(...values));
const tips = [[cx, cy - up], [cx + right, cy], [cx, cy + down], [cx - left, cy]].map((p) => p.map((v) => v.toFixed(1)));
const text = (x, y, s, size, fill, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${s}</text>`;
const arm = (x, y, share, name, anchor) =>
  text(x, y, `${share}%`, 20, "#C9D1D9", `text-anchor="${anchor}"`) + text(x, y + 23, name, 18, "#8B949E", `text-anchor="${anchor}"`);
const stat = (y, value, name) => text(580, y, value, 44, "url(#name)", 'font-weight="700"') + text(580, y + 26, name, 18, "#8B949E");
const plural = (v, one) => `${v} ${one}${v === 1 ? "" : "s"}`;
const label = `Activity: ${pct[3]}% commits, ${pct[2]}% pull requests, ${pct[1]}% issues, ${pct[0]}% code review. ${total} contributions in the last year, longest streak ${plural(longest, "day")}, ${plural(active, "active day")}.`;

writeFileSync(new URL("../assets/activity.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 380" role="img" aria-label="${label}">
<defs>
<linearGradient id="name" gradientUnits="userSpaceOnUse" x1="580" y1="0" x2="700" y2="0"><stop offset="0" stop-color="#38BDF8"/><stop offset="1" stop-color="#A78BFA"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".22"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></radialGradient>
<pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#30363D"/></pattern>
<clipPath id="card"><rect width="840" height="380" rx="12"/></clipPath>
</defs>
<style>text{font-family:"Segoe UI",Ubuntu,Helvetica,Arial,sans-serif}.shape{transform-origin:${cx}px ${cy}px;animation:open .9s cubic-bezier(.22,1,.36,1) both}@keyframes open{from{transform:scale(.4)}}@media(prefers-reduced-motion:reduce){.shape{animation:none}}</style>
<g clip-path="url(#card)"><rect width="840" height="380" fill="#0D1117"/><rect width="840" height="380" fill="url(#dots)"/><circle cx="${cx}" cy="${cy}" r="230" fill="url(#glow)"/></g>
<path d="M${cx} ${cy - R}V${cy + R}M${cx - R} ${cy}H${cx + R}" stroke="${LINE}" stroke-width="2.5" stroke-linecap="round"/>
<g class="shape"><path d="M${tips.map((p) => p.join(" ")).join("L")}Z" fill="${LINE}" fill-opacity=".45" stroke="${LINE}" stroke-opacity=".6" stroke-width="7" stroke-linejoin="round"/>
${tips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#FFFFFF" stroke="${LINE}" stroke-width="2.5"/>`).join("")}</g>
${arm(cx, cy - R - 38, pct[0], "Code review", "middle")}${arm(cx + R + 16, cy - 4, pct[1], "Issues", "start")}${arm(cx, cy + R + 30, pct[2], "Pull requests", "middle")}${arm(cx - R - 16, cy - 4, pct[3], "Commits", "end")}
<path d="M540 70V310" stroke="#30363D"/>
${stat(104, total, "contributions this past year")}${stat(204, longest, `${longest === 1 ? "day" : "days"} in my longest streak`)}${stat(304, active, "active days this past year")}
<rect x=".5" y=".5" width="839" height="379" rx="12" fill="none" stroke="#30363D"/>
</svg>
`);
console.log(label);
