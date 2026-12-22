// Turns the public-domain Vector Playing Cards SVGs (Byron Knoll, via
// github.com/notpeter/Vector-Playing-Cards) into small transparent PNGs at the
// app's 10:14 card shape. Headless Chrome draws them on the GPU.
//   node tools/rasterize-cards.mjs <svg dir> <png out dir> [width]
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const [src, out, width = '300'] = process.argv.slice(2);
const W = Number(width);
const H = Math.round(W * 1.4);
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=d3d11'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
for (const file of readdirSync(src).filter((f) => /^(10|[2-9AJQK])[CDHS]\.svg$/.test(f))) {
  // Stretch to the app's card shape; the corners stay inside the rounded clip.
  const svg = readFileSync(join(src, file), 'utf8').replace(/<svg\b/, '<svg preserveAspectRatio="none"');
  const url = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  await page.setContent(`<html><body style="margin:0;background:transparent"><img src="${url}" style="display:block;width:${W}px;height:${H}px"></body></html>`);
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({ path: join(out, file.replace('.svg', '.png')), omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
}
await browser.close();
console.log('done', W, 'x', H);
