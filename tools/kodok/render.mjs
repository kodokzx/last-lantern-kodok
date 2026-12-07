// Renders every Kodok drawing to tools/kodok/frames/<sheet>/<anim>_<i>.png (supersampled 2x; pack.py brings it down).
// Usage: node tools/kodok/render.mjs [sheet ...]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(path.join(process.env.APPDATA || '', 'npm/node_modules/playwright'));
}
const here = path.dirname(fileURLToPath(import.meta.url));
const SS = 2;
const only = process.argv.slice(2);

const browser = await pw.chromium.launch();
const page = await browser.newPage();
await page.goto('file:///' + path.join(here, 'sheet.html').replace(/\\/g, '/'));
const list = await page.evaluate(() => window.listAnims());
const origin = await page.evaluate(() => window.ORIGIN);
const metaPath = path.join(here, 'frames', 'meta.json');
const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : { sheets: {} };
meta.ss = SS;
meta.origin = origin;
for (const [sheet, anims] of Object.entries(list)) {
  if (only.length && !only.includes(sheet)) continue;
  const dir = path.join(here, 'frames', sheet);
  fs.mkdirSync(dir, { recursive: true });
  meta.sheets[sheet] = anims;
  for (const anim of anims) {
    for (let i = 0; i < 8; i++) {
      const url = await page.evaluate(([s, a, k, ss]) => window.drawOne(s, a, k, ss), [sheet, anim, i, SS]);
      fs.writeFileSync(path.join(dir, `${anim}_${i}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(sheet, anim, 'ok');
  }
}
fs.writeFileSync(path.join(here, 'frames', 'meta.json'), JSON.stringify(meta));
await browser.close();
