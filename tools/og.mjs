// The link-preview image (WhatsApp, X, Facebook...): the rendered hero shot
// with the name and the promise, set in the app's own display face.
//   node tools/og.mjs <hero png> <out png>
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const [hero, out] = process.argv.slice(2);
const b64 = (p) => readFileSync(p).toString('base64');
const font = b64(new URL('../node_modules/@fontsource-variable/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2', import.meta.url));
const plex = b64(new URL('../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2', import.meta.url));

const html = `<!doctype html><html><head><style>
@font-face { font-family: Display; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
@font-face { font-family: Plex; src: url(data:font/woff2;base64,${plex}) format('woff2'); font-weight: 500; }
html, body { margin: 0; width: 1200px; height: 630px; background: #0c0e12; overflow: hidden; }
.shot { position: absolute; inset: 0; background: url(data:image/png;base64,${b64(hero)}) 70% 55% / cover; }
.shade { position: absolute; inset: 0; background: linear-gradient(to right, #0c0e12 0%, rgba(12,14,18,.92) 30%, rgba(12,14,18,.35) 58%, transparent 75%); }
.copy { position: absolute; left: 72px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
.brand { font: 800 30px/1 Display; letter-spacing: .04em; color: #f1ede4; display: flex; gap: 12px; align-items: center; }
.brand i { width: 18px; height: 18px; background: #e5484d; transform: rotate(45deg); border-radius: 3px; }
h1 { margin: 0; font: 900 118px/.86 Display; text-transform: uppercase; color: #f1ede4; letter-spacing: -.01em; }
h1 span { color: #f0c04a; display: block; }
p { margin: 0; font: 500 26px/1.35 Plex; color: rgba(241,237,228,.78); max-width: 470px; }
</style></head><body><div class="shot"></div><div class="shade"></div>
<div class="copy"><div class="brand"><i></i>TRUE COUNT</div><h1>Count cards.<span>For real.</span></h1>
<p>Learn Hi-Lo step by step, drill it, then play it at a live table. Free.</p></div></body></html>`;

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11'] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: out.endsWith('.jpg') ? 'jpeg' : 'png', quality: out.endsWith('.jpg') ? 86 : undefined });
await browser.close();
console.log('wrote', out);
