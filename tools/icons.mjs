// Renders the app icons from the brand mark. Run: node tools/icons.mjs
import { writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const mark = (size, pad) => `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:${pad ? '#0e1513' : 'transparent'}">
<div style="width:${size * (pad ? 0.62 : 1)}px;height:${size * (pad ? 0.62 : 1)}px;border-radius:${pad ? 22 : 22}%;background:#f2b950;display:grid;place-items:center;
font:600 ${size * (pad ? 0.27 : 0.44)}px ui-monospace,'Cascadia Mono',Consolas,monospace;letter-spacing:-0.06em;color:#2a2210">+1</div></div></body></html>`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=d3d11'] });
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192', 192, false], ['icon-512', 512, false], ['icon-maskable-512', 512, true], ['apple-touch-icon', 180, true]]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(mark(size, pad));
  writeFileSync(`public/icons/${name}.png`, await page.screenshot({ omitBackground: !pad, type: 'png' }));
}
await browser.close();
console.log('icons written');
