// بعد البناء: يحط رقم الإصدار وقائمة ملفات التطبيق جوه docs/sw.js
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
const out = process.argv[2] || 'docs';
const files = [];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
  const p = path.join(dir, d.name);
  if (d.isDirectory()) walk(p);
  else files.push(path.relative(out, p).split(path.sep).join('/'));
});
walk(out);
const list = files.filter((f) => f !== 'sw.js' && f !== '.nojekyll' && !f.endsWith('.map'));
const hash = crypto.createHash('sha256');
list.sort().forEach((f) => hash.update(f).update(fs.readFileSync(path.join(out, f))));
const version = hash.digest('hex').slice(0, 12);
const precache = ['./', ...list.map((f) => `./${f}`)];
const swPath = path.join(out, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8').replace("'__VERSION__'", JSON.stringify(version)).replace('__PRECACHE__', JSON.stringify(precache));
fs.writeFileSync(swPath, sw);
if (!fs.existsSync(path.join(out, '.nojekyll'))) fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`sw.js: version ${version}, ${precache.length} files`);
