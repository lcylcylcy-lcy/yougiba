// Static visual audit: skill icon integrity (browser screenshots unavailable in CI/headless env).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const base = 'public/assets/skills';
const chars = ['pikachu','cinnamoroll','spiderman','avocado','aooni','steelgate','donggua','xiyuxu'];
const combos = ['1','2','3','12','21','13','31','23','32','123','132','213','231','312','321'];
let fail = 0; const hashes = new Map(); const sizes = {};
for (const c of chars) for (const k of combos) {
  const p = join(base, c, `${k}.png`);
  if (!existsSync(p)) { console.error('MISSING', p); fail++; continue; }
  const buf = readFileSync(p);
  if (buf.subarray(1,4).toString() !== 'PNG') { console.error('NOT PNG', p); fail++; continue; }
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  sizes[`${w}x${h}`] = (sizes[`${w}x${h}`]||0)+1;
  if (w !== h || w < 192) { console.error('BAD SIZE', p, w, h); fail++; }
  const hash = createHash('md5').update(buf).digest('hex');
  if (hashes.has(hash)) { console.error('DUPLICATE', p, hashes.get(hash)); fail++; }
  hashes.set(hash, p);
  if (buf.length < 10000) { console.error('SUSPICIOUSLY SMALL', p, buf.length); fail++; }
}
console.log('icon sizes:', sizes, 'unique:', hashes.size, '/120');
if (fail) { console.error(`VISUAL AUDIT FAIL (${fail})`); process.exit(1); }
console.log('VISUAL AUDIT OK');
