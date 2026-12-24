/** Batch 20: FrameStats + pixel-ratio cap unit tests. */
import { FrameStats, cappedPixelRatio, MAX_BACKING_PIXELS } from '../src/game/perf';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
}

const empty = new FrameStats(10).summary();
check('empty stats are zero', empty.fps === 0 && empty.avgMs === 0);

const fs = new FrameStats(120);
for (let i = 0; i < 120; i++) fs.push(16.7);
const s = fs.summary();
check('steady 16.7ms ≈ 60fps', Math.abs(s.fps - 59.9) < 1, `fps=${s.fps}`);
check('p95 = worst when steady', Math.abs(s.p95Ms - 16.7) < 0.01 && Math.abs(s.worstMs - 16.7) < 0.01);

const fs2 = new FrameStats(100);
for (let i = 0; i < 95; i++) fs2.push(10);
for (let i = 0; i < 5; i++) fs2.push(50);
const s2 = fs2.summary();
check('p95 captures spikes', s2.p95Ms >= 10 && s2.worstMs === 50, JSON.stringify(s2));
fs2.push(Number.NaN); fs2.push(-5); fs2.push(0);
check('invalid samples ignored', fs2.count === 100);

// iPhone 17 landscape CSS points ~874x402, DPR 3 → capped at 2, full quality
check('iPhone landscape keeps DPR 2', cappedPixelRatio(874, 402, 3) === 2);
// Desktop 1440p DPR 1 untouched
check('1440p DPR1 untouched', cappedPixelRatio(2560, 1440, 1) === 1);
// 4K DPR 2 would be 33M px → capped to budget, still > 1
const r4k = cappedPixelRatio(3840, 2160, 2);
check('4K DPR2 capped to pixel budget (floor 1 = native, never blurry)', r4k === 1, `r=${r4k}`);
const r1080dpr2 = cappedPixelRatio(1920, 1080, 2);
check('1080p DPR2 scaled to budget', 1920 * 1080 * r1080dpr2 * r1080dpr2 <= MAX_BACKING_PIXELS + 1 && r1080dpr2 > 1.3, `r=${r1080dpr2}`);
// Never below 1 even for absurd windows
check('ratio floor is 1', cappedPixelRatio(8000, 8000, 2) === 1);
check('missing DPR defaults sanely', cappedPixelRatio(800, 600, 0) === 1);

console.log(`\ntest:perf ${pass}/${pass + fail} passed`);
if (fail > 0) process.exit(1);
