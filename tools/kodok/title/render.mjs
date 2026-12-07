// Renders the title heroes to tools/kodok/title/out/<wide|tall>_<k>.png (2x supersampled) + heroes.json.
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
const out = path.join(here, 'out');
fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch();
const page = await browser.newPage();
await page.goto('file:///' + path.join(here, 'title.html').replace(/\\/g, '/'));
const info = { ss: SS };
for (const name of ['wide', 'tall']) {
  const n = await page.evaluate((nm) => window.heroCount(nm), name);
  info[name] = await page.evaluate((nm) => window.heroInfo(nm), name);
  for (let k = 0; k < n; k++) {
    const url = await page.evaluate(([nm, kk, ss]) => window.drawHero(nm, kk, ss), [name, k, SS]);
    fs.writeFileSync(path.join(out, `${name}_${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(name, n, 'heroes');
}
fs.writeFileSync(path.join(out, 'heroes.json'), JSON.stringify(info));
await browser.close();
