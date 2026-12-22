// Screenshot tour of the built app. No server: requests to http://tc.test/ are
// answered straight from dist/ by request interception.
//   npm run build && node tools/shots.mjs [filter]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DIST = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const OUT = new URL('./shots-out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const ORIGIN = 'http://tc.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const filter = process.argv[2] ?? '';

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11', '--hide-scrollbars'] });

async function open(viewport, { locale = 'en', onboarded = true, progress } = {}) {
  const page = await browser.newPage();
  await page.setBypassServiceWorker(true);
  await page.setViewport(viewport);
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.origin !== ORIGIN) return req.abort();
    let file = join(DIST, decodeURIComponent(url.pathname));
    if (url.pathname.endsWith('/')) file = join(file, 'index.html');
    if (!existsSync(file)) return req.respond({ status: 404, body: 'not found' });
    req.respond({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('console', (m) => m.type() === 'error' && errors.push(`${viewport.width}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${viewport.width}: ${e.message}`));
  await page.evaluateOnNewDocument(
    (locale, onboarded, progress) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tc.settings.v1', JSON.stringify({ state: { locale, onboarded, placement: 'new' }, version: 0 }));
      if (progress) localStorage.setItem('tc.progress.v1', JSON.stringify({ state: progress, version: 0 }));
    },
    locale,
    onboarded,
    progress ?? null,
  );
  return page;
}

async function go(page, route, wait = 1600) {
  await page.goto(`${ORIGIN}/index.html#${route}`, { waitUntil: 'load' });
  await sleep(wait);
}

async function shot(page, name) {
  if (!name.includes(filter)) return;
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log('shot', name);
}

const press = async (page, key, wait = 900) => {
  await page.keyboard.press(key);
  await sleep(wait);
};

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

for (const [tag, vp] of [['d', DESKTOP], ['m', MOBILE]]) {
  for (const locale of ['en', 'he']) {
    const id = `${tag}-${locale}`;
    // A filter such as m-he or m-he-3 runs only that viewport and language.
    if (/^[dm]-(en|he)/.test(filter) && !filter.startsWith(id)) continue;

    // Welcome page, first visit.
    let page = await open(vp, { locale, onboarded: false });
    if (tag === 'd' && locale === 'en') {
      console.log('renderer:', await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'no webgl';
      }));
    }
    // The first-visit shuffle runs about three seconds before the headline settles.
    await go(page, '/learn', 4200);
    await shot(page, `${id}-01-welcome`);
    for (const [i, frac] of [[2, 1.1], [3, 2.2], [4, 3.4]]) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(vp.height * frac));
      await sleep(1700);
      await shot(page, `${id}-0${i}-welcome-scroll`);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(1500);
    await shot(page, `${id}-05-welcome-setup`);
    await page.close();

    // The app itself.
    page = await open(vp, { locale, onboarded: true });
    await go(page, '/learn', 2600);
    await shot(page, `${id}-10-learn`);

    await go(page, '/lesson/goal', 1800);
    await shot(page, `${id}-11-lesson-read`);
    await go(page, '/lesson/tags', 1200);
    for (let i = 0; i < 2; i++) await page.click('.lesson-foot .btn');
    await sleep(1400);
    await shot(page, `${id}-12-lesson-tags`);

    await go(page, '/lesson/true-count', 800);
    for (let i = 0; i < 2; i++) {
      await page.click('.lesson-foot .btn');
      await sleep(300);
    }
    await sleep(900);
    await shot(page, `${id}-13-lesson-true`);

    await go(page, '/lesson/goal', 800);
    for (let i = 0; i < 24 && !(await page.$('.lesson-done')); i++) {
      const opt = await page.$('.option[data-state="idle"]:not(:disabled)');
      if (opt) {
        await opt.click();
        await sleep(350);
      }
      if (!(await page.$('.lesson-foot .btn'))) break;
      await page.click('.lesson-foot .btn');
      await sleep(500);
    }
    await sleep(1600);
    await shot(page, `${id}-14-lesson-done`);

    await go(page, '/train', 2000);
    await shot(page, `${id}-20-train`);
    await go(page, '/train/flash', 900);
    await page.click('.lesson-foot .btn');
    await sleep(2000);
    await shot(page, `${id}-21-drill-flash`);
    for (let i = 0; i < 40 && !(await page.$('.lesson-prompt')); i++) await sleep(300);
    await press(page, '0', 150);
    await press(page, 'Enter', 900);
    await shot(page, `${id}-21b-flash-review`);
    await go(page, '/train/strategy', 900);
    await page.click('.lesson-foot .btn');
    await sleep(1700);
    await shot(page, `${id}-22-drill-strategy`);

    await go(page, '/train/bet', 900);
    await page.click('.lesson-foot .btn');
    await sleep(700);
    for (let i = 0; i < 14 && !(await page.$('.drill-done')); i++) {
      const opt = await page.$('.unit-buttons .option:not(:disabled)');
      if (opt) await opt.click();
      await sleep(950);
      const next = await page.$('.drill-run > .btn');
      if (next) await next.click();
      await sleep(300);
    }
    await sleep(1400);
    await shot(page, `${id}-23-drill-done`);

    await go(page, '/table', 2200);
    if (!globalThis.gpuLogged) {
      globalThis.gpuLogged = true;
      console.log('webgl:', await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'none';
      }), '| 3D table:', await page.evaluate(() => !!document.querySelector('.stage3-canvas')));
    }
    await shot(page, `${id}-30-table-bet`);
    await press(page, '2', 250);
    await press(page, '1', 250);
    await press(page, 'Space', 2600);
    await shot(page, `${id}-31-table-dealt`);
    // Play a few hands by the keys, whatever comes up.
    for (let round = 0; round < 4; round++) {
      for (let k = 0; k < 6; k++) {
        const phase = await page.evaluate(() => document.querySelector('.actions') ? 'player' : document.querySelector('.choice-bar') ? 'ins' : 'other');
        if (phase === 'player') await press(page, 's', 700);
        else if (phase === 'ins') await press(page, 'n', 900);
        else break;
      }
      await sleep(2200);
      if (round === 0) await shot(page, `${id}-32-table-settled`);
      const sheet = await page.$('dialog[open]');
      if (sheet) {
        await shot(page, `${id}-33-count-check`);
        await press(page, '0', 150);
        await press(page, 'Enter', 600);
        await press(page, 'Enter', 600);
      }
      await press(page, 'Space', 1500);
      await press(page, 'Space', 2600);
    }
    await page.click('.hud-tools .icon-btn:last-child');
    await sleep(700);
    await shot(page, `${id}-34-table-settings`);
    await page.close();

    page = await open(vp, { locale, onboarded: true });
    await go(page, '/profile', 1600);
    await shot(page, `${id}-40-profile`);
    await page.close();
  }
}

await browser.close();
console.log(errors.length ? `\nERRORS:\n${[...new Set(errors)].join('\n')}` : '\nno console errors');
