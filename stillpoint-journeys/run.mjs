// stillpoint proof pack — drives the real app (static server, real Chrome,
// phone viewport) through the promises the app makes. Exits non-zero on any
// failed step. Screenshots land in shots/<journey>/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/tonyudotong/node_modules/playwright');
const CHROME =
  '/Users/tonyudotong/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const root = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.dirname(root);
const shotsDir = path.join(root, 'shots');
fs.rmSync(shotsDir, { recursive: true, force: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const file = path.join(appDir, url === '/' ? 'index.html' : url);
  try {
    const body = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('nope');
  }
});
await new Promise((r) => server.listen(4173, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:4173/';

const results = [];
function rec(journey, step, ok, note = '') {
  results.push({ journey, step, ok, note });
  console.log(`${ok ? '✅' : '❌'} [${journey}] ${step}${note ? ` — ${note}` : ''}`);
}
let shotCounters = {};
async function shot(page, journey, name) {
  const dir = path.join(shotsDir, journey);
  fs.mkdirSync(dir, { recursive: true });
  const n = (shotCounters[journey] = (shotCounters[journey] || 0) + 1);
  await page.screenshot({ path: path.join(dir, `${String(n).padStart(2, '0')}-${name}.png`) });
}

const browser = await chromium.launch({ executablePath: CHROME });
async function freshPage() {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  const page = await ctx.newPage();
  await page.goto(BASE);
  return { ctx, page };
}
const text = (page, sel) => page.locator(sel).innerText();

// ---------------------------------------------------------- J1 first run
{
  const J = 'first-run';
  const { ctx, page } = await freshPage();
  rec(J, 'setup view visible', await page.locator('#setup').isVisible());
  rec(J, 'Box pattern pre-selected', (await page.locator('#patterns button[aria-pressed="true"]').innerText()).includes('Box'));
  rec(J, '3 minutes pre-selected', (await page.locator('#durations button[aria-pressed="true"]').innerText()).trim() === '3');
  const streakLine = await text(page, '#streak-line');
  rec(J, 'empty state invites the first sit', streakLine === 'Your first sit is the whole practice.', streakLine);
  await shot(page, J, 'setup');
  await ctx.close();
}

// ---------------------------------------------------------- J2 happy path
{
  const J = 'happy-path';
  const { ctx, page } = await freshPage();
  await page.locator('#patterns button[data-value="relax"]').click();
  rec(J, '4-7-8 selects', (await page.locator('#patterns button[data-value="relax"]').getAttribute('aria-pressed')) === 'true');
  await page.locator('#durations button[data-value="60"]').click();
  rec(J, '1 minute selects', (await page.locator('#durations button[data-value="60"]').getAttribute('aria-pressed')) === 'true');
  await shot(page, J, 'choices-made');

  const t0 = Date.now();
  await page.locator('#begin').click();
  rec(J, 'live view appears', await page.locator('#live').isVisible());
  rec(J, 'phase starts at breathe in', (await text(page, '#phase-word')) === 'breathe in');
  const clock0 = await text(page, '#clock');
  rec(J, 'clock starts near 1:00', clock0 === '1:00' || clock0 === '0:59', clock0);
  const dotStart = await page.locator('#tracer').getAttribute('cy');
  await shot(page, J, 'inhale');

  await page.waitForFunction(() => document.querySelector('#phase-word').textContent === 'hold', null, { timeout: 6000 });
  rec(J, 'advances to hold after the 4s inhale', true, `${((Date.now() - t0) / 1000).toFixed(1)}s in`);
  const dotHold = await page.locator('#tracer').getAttribute('cy');
  rec(J, 'tracer dot moved along the box', dotStart !== dotHold, `cy ${dotStart} → ${dotHold}`);
  await shot(page, J, 'hold');

  await page.waitForFunction(() => document.querySelector('#phase-word').textContent === 'breathe out', null, { timeout: 9000 });
  rec(J, 'advances to breathe out after the 7s hold', true, `${((Date.now() - t0) / 1000).toFixed(1)}s in`);
  await shot(page, J, 'exhale');

  // Cross the 30s record threshold, then end early.
  await page.waitForTimeout(Math.max(0, 31_000 - (Date.now() - t0)));
  await page.locator('#end').click();
  rec(J, 'done view appears', await page.locator('#done').isVisible());
  const summary = await text(page, '#done-summary');
  rec(J, 'early end past 30s still counts', /an honest start counts/.test(summary), summary);
  await shot(page, J, 'done');

  await page.locator('#again').click();
  const streakLine = await text(page, '#streak-line');
  rec(J, 'streak shows the recorded sit', /1 day streak · 1 sit ·/.test(streakLine), streakLine);
  await shot(page, J, 'streak');
  await ctx.close();
}

// ---------------------------------------------------------- J3 completion
{
  const J = 'completion';
  const { ctx, page } = await freshPage();
  await page.locator('#durations button[data-value="60"]').click();
  await page.locator('#begin').click();
  await page.waitForFunction(() => !document.querySelector('#done').hidden, null, { timeout: 70_000 });
  const summary = await text(page, '#done-summary');
  rec(J, 'session runs to completion on its own', /1:00 of box breathing\. Well sat\./.test(summary), summary);
  await shot(page, J, 'well-sat');
  await page.locator('#again').click();
  rec(J, 'completed sit recorded', /1 day streak · 1 sit · 1 quiet minute/.test(await text(page, '#streak-line')), await text(page, '#streak-line'));
  await shot(page, J, 'streak');
  await ctx.close();
}

// ---------------------------------------------------------- J4 persistence
{
  const J = 'persistence';
  const { ctx, page } = await freshPage();
  await page.locator('#durations button[data-value="60"]').click();
  await page.locator('#begin').click();
  await page.waitForTimeout(31_000);
  await page.locator('#end').click();
  await page.reload();
  const streakLine = await text(page, '#streak-line');
  rec(J, 'sit survives a reload', /1 day streak · 1 sit/.test(streakLine), streakLine);
  await shot(page, J, 'after-reload');
  await ctx.close();
}

// ---------------------------------------------------------- J5 negative
{
  const J = 'short-sit-not-recorded';
  const { ctx, page } = await freshPage();
  await page.locator('#begin').click();
  await page.waitForTimeout(3000);
  await page.locator('#end').click();
  const summary = await text(page, '#done-summary');
  rec(J, 'sub-30s end gets the gentle line', summary === 'Even one breath is not nothing.', summary);
  await shot(page, J, 'gentle-line');
  await page.locator('#again').click();
  const streakLine = await text(page, '#streak-line');
  rec(J, 'no session recorded — streaks not inflatable', streakLine === 'Your first sit is the whole practice.', streakLine);
  await shot(page, J, 'still-first-run');
  await ctx.close();
}

await browser.close();
server.close();

// ---------------------------------------------------------------- report
const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
fs.writeFileSync(path.join(root, 'report.json'), JSON.stringify({ passed, failed, results }, null, 2));
const byJourney = {};
for (const r of results) (byJourney[r.journey] = byJourney[r.journey] || []).push(r);
let md = `# stillpoint proof pack\n\n**${passed} passed / ${failed} failed** · real Chrome, 390×844 phone viewport, real static server\n`;
for (const [j, steps] of Object.entries(byJourney)) {
  md += `\n## ${j}\n\n`;
  for (const s of steps) md += `- ${s.ok ? '✅' : '❌'} ${s.step}${s.note ? ` — ${s.note}` : ''}\n`;
}
fs.writeFileSync(path.join(root, 'REPORT.md'), md);
console.log(`\n${passed}/${results.length} steps passed`);
process.exit(failed > 0 ? 1 : 0);
