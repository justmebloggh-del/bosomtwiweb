// Runs after `vite build`: fills in dist/sw.js with the list of app-shell files
// (entry JS/CSS from index.html plus the page chunks readers need offline) and a
// version string that changes whenever any of them, or sw.js itself, changes.
// The admin dashboard chunk is deliberately excluded: readers never need it.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const dist = path.resolve('dist');
const swPath = path.join(dist, 'sw.js');
if (!fs.existsSync(swPath)) { console.warn('[sw] dist/sw.js not found, skipping.'); process.exit(0); }

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const entry = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]))];

const NEEDED = /^(Home|ArticleView|OfflinePage|CategoryPage)-[\w-]+\.js$/;
const chunks = fs.readdirSync(path.join(dist, 'assets')).filter(f => NEEDED.test(f)).map(f => '/assets/' + f);

const list = [...new Set([...entry, ...chunks])].sort();
const src = fs.readFileSync(swPath, 'utf8');
const version = crypto.createHash('sha1').update(list.join('|') + src).digest('hex').slice(0, 10);

const out = src
  .replace("/*VERSION*/'dev'", JSON.stringify(version))
  .replace('/*PRECACHE*/[]', JSON.stringify(list));
if (out === src) { console.warn('[sw] placeholders not found; sw.js left unchanged.'); process.exit(0); }
fs.writeFileSync(swPath, out);
console.log(`[sw] version ${version}, precaching ${list.length} files`);
