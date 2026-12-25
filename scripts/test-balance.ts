/**
 * Balance audit (Batch 12): guards 120 skills against extreme values.
 * Total damage = sum of all hitboxes + projectiles (upper bound; multi-hit
 * rarely all connect). Bounds per category derived from Batch-12 distribution.
 * Pikachu '1'/'13' are user-accepted benchmarks: asserted unchanged by value.
 */
import { PIKACHU_SKILLS } from '../src/characters/pikachuSkills';
import { CINNAMOROLL_SKILLS } from '../src/characters/cinnamorollSkills';
import { SPIDERMAN_SKILLS } from '../src/characters/spidermanSkills';
import { AVOCADO_SKILLS } from '../src/characters/avocadoSkills';
import { AOONI_SKILLS } from '../src/characters/aooniSkills';
import { STEELGATE_SKILLS } from '../src/characters/steelgateSkills';
import { DONGGUA_SKILLS } from '../src/characters/dongguaSkills';
import { XIYUXU_SKILLS } from '../src/characters/xiyuxuSkills';

const chars: Record<string, any> = {
  pikachu: PIKACHU_SKILLS, cinnamoroll: CINNAMOROLL_SKILLS,
  spiderman: SPIDERMAN_SKILLS, avocado: AVOCADO_SKILLS,
  aooni: AOONI_SKILLS, steelgate: STEELGATE_SKILLS, donggua: DONGGUA_SKILLS, xiyuxu: XIYUXU_SKILLS,
};
// [minDmg, maxDmg, maxKbAt100pct, minCd, maxCd]
const BOUNDS: Record<string, [number, number, number, number, number]> = {
  single: [5, 16, 26, 15, 55],
  double: [10, 36, 27, 55, 90], // pika 13 benchmark total 35
  triple: [18, 42, 34, 140, 190],
};
let fails = 0;
const rows: string[] = [];
for (const [name, skills] of Object.entries(chars)) {
  let charDmg = 0;
  for (const [id, s] of Object.entries<any>(skills)) {
    const dmg = [...(s.hitboxes ?? []), ...(s.projectiles ?? [])]
      .reduce((a: number, h: any) => a + h.damage, 0);
    const kb = Math.max(0, ...[...(s.hitboxes ?? []), ...(s.projectiles ?? [])]
      .map((h: any) => h.knockbackBase + h.knockbackScaling * 10));
    charDmg += dmg;
    const [lo, hi, kbMax, cdLo, cdHi] = BOUNDS[s.category];
    const bad: string[] = [];
    if (dmg < lo || dmg > hi) bad.push(`dmg ${dmg}∉[${lo},${hi}]`);
    if (kb > kbMax) bad.push(`kb@100% ${kb.toFixed(1)}>${kbMax}`);
    if (s.cooldownFrames < cdLo || s.cooldownFrames > cdHi)
      bad.push(`cd ${s.cooldownFrames}∉[${cdLo},${cdHi}]`);
    if (bad.length) { fails++; console.error(`FAIL ${name} ${id}: ${bad.join(', ')}`); }
    rows.push(`${name}\t${id}\t${s.category}\tdmg=${dmg}\tkb@100%=${kb.toFixed(1)}\tcd=${s.cooldownFrames}`);
  }
  console.log(`${name}: total upper-bound damage across 15 skills = ${charDmg}`);
}
// Benchmark lock: pika 1 (5+8) and 13 (total 35) must not drift.
const p1 = [...PIKACHU_SKILLS['1'].hitboxes, ...PIKACHU_SKILLS['1'].projectiles]
  .reduce((a, h) => a + h.damage, 0);
const p13 = [...PIKACHU_SKILLS['13'].hitboxes, ...PIKACHU_SKILLS['13'].projectiles]
  .reduce((a, h) => a + h.damage, 0);
if (p1 !== 13 || p13 !== 35) { fails++; console.error(`FAIL benchmark drift p1=${p1} p13=${p13}`); }
if (process.env.BALANCE_VERBOSE) console.log(rows.join('\n'));
if (fails) { console.error(`BALANCE AUDIT FAILED: ${fails}`); process.exit(1); }
console.log('BALANCE AUDIT OK: 120 skills within bounds, benchmarks locked');
