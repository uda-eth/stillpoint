// stillpoint viewport sweep — five sizes, four checks each: setup visible,
// no horizontal scroll, Begin works, live view fits. One shot per size.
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
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.join(appDir, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  try {
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(4174, '127.0.0.1', r));

const SIZES = [
  ['small-phone', 320, 568],
  ['phone', 390, 844],
  ['large-phone', 430, 932],
  ['tablet', 768, 1024],
  ['desktop', 1280, 800],
];
const shotsDir = path.join(root, 'shots', 'viewports');
fs.mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME });
let failed = 0;
for (const [name, width, height] of SIZES) {
  const scheme = name === 'large-phone' ? 'dark' : 'light'; // one dark sample in the sweep
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4174/');
  const checks = [];
  checks.push(['setup visible', await page.locator('#setup').isVisible()]);
  const hScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  checks.push(['no horizontal scroll', !hScroll]);
  await page.locator('#begin').click();
  checks.push(['Begin starts a session', await page.locator('#live').isVisible()]);
  const boxFits = await page.evaluate(() => {
    const r = document.getElementById('breath-box').getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.width > 100;
  });
  checks.push(['breathing box fits the viewport', boxFits]);
  await page.screenshot({ path: path.join(shotsDir, `${name}-${width}x${height}${scheme === 'dark' ? '-dark' : ''}.png`) });
  for (const [label, ok] of checks) {
    if (!ok) failed++;
    console.log(`${ok ? '✅' : '❌'} [${name} ${width}×${height} ${scheme}] ${label}`);
  }
  await ctx.close();
}
await browser.close();
server.close();
console.log(failed === 0 ? '\nall viewports clean' : `\n${failed} viewport checks failed`);
process.exit(failed > 0 ? 1 : 0);
