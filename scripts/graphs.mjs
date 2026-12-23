// Draws the two graphs in the README from public GitHub data:
//   1. a rose of contributions by weekday   2. a waffle of languages
// Run by .github/workflows/graphs.yml once a day. No packages needed.
//   node scripts/graphs.mjs
import { writeFileSync } from "node:fs";

const USER = "devsedoc";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// A language keeps its colour even when the order changes
const COLOURS = {
  dark: { JavaScript: "#D08A1E", TypeScript: "#3B82D9", HTML: "#D65A4A", CSS: "#8E78DC", Other: "#6E7681" },
  light: { JavaScript: "#B87400", TypeScript: "#2A78D6", HTML: "#C9473A", CSS: "#7A5FD0", Other: "#818B98" },
};
const THEME = {
  dark: { ink: "#F0F6FC", soft: "#9198A1", line: "#30363D", accent: "#E3A03A", rest: "#7D5B27" },
  light: { ink: "#1F2328", soft: "#59636E", line: "#D1D9E0", accent: "#B87400", rest: "#D9B271" },
};

/* 1. Data. Anything unexpected stops here, so the last good graphs stay. */
const page = await fetch(`https://github.com/users/${USER}/contributions`);
if (!page.ok) throw new Error(`Contributions: GitHub answered ${page.status}`);
const html = await page.text();
const counts = {};
for (const m of html.matchAll(/<tool-tip[^>]*for="(contribution-day-component-[\d-]+)"[^>]*>\s*([\d,]+) contribution/g))
  counts[m[1]] = Number(m[2].replace(/,/g, ""));
const week = Array(7).fill(0);
let found = 0;
for (const [td] of html.matchAll(/<td[^>]*data-date[^>]*>/g)) {
  const date = td.match(/data-date="([\d-]+)"/)?.[1];
  const id = td.match(/id="(contribution-day-component-[\d-]+)"/)?.[1];
  if (!date || !id) continue;
  week[new Date(date + "T00:00Z").getUTCDay()] += counts[id] ?? 0;
  found++;
}
if (found < 300) throw new Error(`Only found ${found} days, the page may have changed`);

const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
async function api(url) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${url}: GitHub answered ${r.status}`);
  return r.json();
}
const repos = (await api(`https://api.github.com/users/${USER}/repos?per_page=100`)).filter((r) => !r.fork);
const bytes = {};
for (const langs of await Promise.all(repos.map((r) => api(r.languages_url))))
  for (const [name, n] of Object.entries(langs)) {
    const key = name in COLOURS.dark ? name : "Other";
    bytes[key] = (bytes[key] ?? 0) + n;
  }
const all = Object.values(bytes).reduce((a, b) => a + b, 0);
if (!all) throw new Error("No languages found");

/* Exactly 100 squares: round down, then hand out what is left */
const share = Object.entries(bytes)
  .map(([name, n]) => ({ name, exact: (100 * n) / all, squares: Math.floor((100 * n) / all) }))
  .sort((a, b) => b.exact - a.exact);
let left = 100 - share.reduce((s, l) => s + l.squares, 0);
for (const l of [...share].sort((a, b) => (b.exact % 1) - (a.exact % 1))) if (left-- > 0) l.squares++;

/* 2. Drawing */
const best = week.indexOf(Math.max(...week));
const labels = {
  weekdays: `Contributions by weekday in the last year: ${DAYS.map((d, i) => `${d} ${week[i]}`).join(", ")}`,
  languages: `Languages in my public repositories: ${share.map((l) => `${l.name} ${l.squares}%`).join(", ")}`,
};

function draw(mode) {
  const t = THEME[mode], colour = COLOURS[mode];
  const text = (x, y, s, size, fill, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${s}</text>`;

  /* Rose: the AREA of a petal is the number, so radius is a square root */
  const cx = 190, cy = 232, R = 112, gap = 0.035, top = Math.max(1, ...week);
  let rose = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${t.line}"/><circle cx="${cx}" cy="${cy}" r="${R / 2}" fill="none" stroke="${t.line}"/>`;
  week.forEach((n, i) => {
    const mid = (i * 2 * Math.PI) / 7 - Math.PI / 2, a = mid - Math.PI / 7 + gap, b = mid + Math.PI / 7 - gap;
    const r = R * Math.sqrt(n / top), at = (q, d) => `${(cx + d * Math.cos(q)).toFixed(1)} ${(cy + d * Math.sin(q)).toFixed(1)}`;
    if (n) rose += `<path class="petal" style="animation-delay:${(i * 0.07).toFixed(2)}s" fill="${i === best ? t.accent : t.rest}" d="M${at(mid, 3)}L${at(a, r)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${at(b, r)}Z"/>`;
    const lx = cx + (R + 28) * Math.cos(mid), ly = cy + (R + 22) * Math.sin(mid);
    rose += text(lx.toFixed(1), (ly + 1).toFixed(1), `${DAYS[i]} <tspan fill="${t.soft}" font-weight="400">${n}</tspan>`, 16, t.ink, `text-anchor="middle" dominant-baseline="middle" font-weight="${i === best ? 600 : 400}"`);
  });

  /* Waffle: 100 squares, one per percent */
  const X = 24, Y = 108, S = 20, G = 4;
  let waffle = "", k = 0;
  share.forEach((l) => {
    for (let j = 0; j < l.squares; j++, k++)
      waffle += `<rect class="sq" style="animation-delay:${(k * 0.009).toFixed(3)}s" x="${X + (k % 10) * (S + G)}" y="${Y + Math.floor(k / 10) * (S + G)}" width="${S}" height="${S}" rx="4" fill="${colour[l.name]}"/>`;
  });
  share.filter((l) => l.squares).forEach((l, i) => {
    const y = Y + 14 + i * 50;
    waffle += `<rect x="294" y="${y - 12}" width="14" height="14" rx="3" fill="${colour[l.name]}"/>` +
      text(316, y, l.name, 16, t.ink) + text(316, y + 20, `${l.squares}%`, 16, t.soft);
  });

  const css = `text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}` +
    `.petal{transform-origin:${cx}px ${cy}px;animation:grow .7s cubic-bezier(.22,1,.36,1) both}@keyframes grow{from{transform:scale(.55)}}` +
    `.sq{animation:show .35s ease-out both}@keyframes show{from{opacity:.25}}` +
    `@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
  const svg = (name, title, note, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 384" role="img" aria-label="${labels[name]}">\n<style>${css}</style>\n` +
    text(24, 32, title, 20, t.ink, 'font-weight="600"') + text(24, 57, note, 15, t.soft) + body + `\n</svg>\n`;
  return {
    weekdays: svg("weekdays", "When I code", "Contributions by weekday, last 12 months", rose),
    languages: svg("languages", "What my code is made of", "One square is 1% of my public code", waffle),
  };
}
for (const mode of ["dark", "light"])
  for (const [name, svg] of Object.entries(draw(mode)))
    writeFileSync(new URL(`../assets/${name}-${mode}.svg`, import.meta.url), svg);
console.log(labels);
