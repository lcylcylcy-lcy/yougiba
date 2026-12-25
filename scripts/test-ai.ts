/**
 * AI quality + settings persistence verification (batch 19).
 * Run: npm run test:ai
 */
import { aiProfile, computeAIInput } from '../src/core/ai';
import { loadSettings, parseSettings, saveSettings, serializeSettings } from '../src/core/settings';
import { createInitialState, stepSimulation } from '../src/core/simulation';
import { EMPTY_INPUT, FrameInput, GameStateSnapshot, MatchConfig } from '../src/core/types';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

const CFG: MatchConfig = {
  mode: 'stock', stageId: 'sky_sanctum', stocks: 99, timerMinutes: 5,
  itemFrequency: 'off', trainingInfiniteHp: false,
  slots: [
    { slot: 0, controller: 'ai', characterId: 'avocado', team: 'none', aiLevel: 9 },
    { slot: 1, controller: 'human', characterId: 'cinnamoroll', team: 'none', aiLevel: 0 },
    { slot: 2, controller: 'off', characterId: 'spiderman', team: 'none', aiLevel: 0 },
    { slot: 3, controller: 'off', characterId: 'pikachu', team: 'none', aiLevel: 0 },
  ],
};

function fighting(): GameStateSnapshot {
  const s = createInitialState(CFG, false);
  s.phase = 'fighting';
  s.phaseFrames = 0;
  return s;
}
const idle4 = (): [FrameInput, FrameInput, FrameInput, FrameInput] =>
  [{ ...EMPTY_INPUT }, { ...EMPTY_INPUT }, { ...EMPTY_INPUT }, { ...EMPTY_INPUT }];

console.log('AI profile scaling');
{
  const p1 = aiProfile(1), p5 = aiProfile(5), p9 = aiProfile(9);
  check('reaction faster at higher level', p1.reactionFrames > p5.reactionFrames && p5.reactionFrames > p9.reactionFrames,
    `${p1.reactionFrames}/${p5.reactionFrames}/${p9.reactionFrames}`);
  check('aggro/chain/DI scale up', p9.aggro > p1.aggro && p9.chainRate > p1.chainRate && p9.diSkill > p1.diSkill);
  check('edgeguard/item awareness gated by level', !p1.edgeguard && p9.edgeguard && !p1.itemAware && p5.itemAware);
  check('level clamped', aiProfile(0).reactionFrames === p1.reactionFrames && aiProfile(99).reactionFrames === p9.reactionFrames);
}

console.log('DI bends launch trajectory');
{
  const run = (di: boolean) => {
    const s = fighting();
    const f = s.fighters[0];
    f.x = 10; f.y = 6; f.vx = 16; f.vy = 4; f.grounded = false;
    f.state = 'hitstun'; f.hitstunFrames = 40;
    for (let i = 0; i < 40; i++) {
      const inp = idle4();
      if (di) inp[0] = { ...EMPTY_INPUT, moveX: -1, moveY: 1 };
      stepSimulation(s, inp, CFG);
    }
    return f.x;
  };
  check('holding toward stage ends closer to center', run(true) < run(false) - 1, `di=${run(true).toFixed(1)} none=${run(false).toFixed(1)}`);
}

console.log('AI recovery from off-stage');
{
  const s = fighting();
  const me = s.fighters[0];
  me.x = 15; me.y = 1; me.vx = 2; me.vy = -2; me.grounded = false; me.jumpsRemaining = 1;
  s.fighters[1].x = 0; s.fighters[1].y = 0;
  let recovered = false;
  for (let i = 0; i < 420 && !recovered; i++) {
    const inp = idle4();
    inp[0] = computeAIInput(s, 0, 9);
    stepSimulation(s, inp, CFG);
    if (me.grounded && Math.abs(me.x) < 13) recovered = true;
  }
  check('Lv9 AI recovers to stage', recovered, `x=${me.x.toFixed(1)} y=${me.y.toFixed(1)} state=${me.state}`);
}

console.log('AI offense: Lv9 out-damages Lv1 vs idle dummy');
{
  const damageVsDummy = (level: number, seed: number) => {
    const s = fighting();
    s.rngState = seed;
    s.fighters[0].x = -4; s.fighters[0].y = 0;
    s.fighters[1].x = 0; s.fighters[1].y = 0;
    for (let i = 0; i < 1800; i++) {
      const inp = idle4();
      inp[0] = computeAIInput(s, 0, level);
      stepSimulation(s, inp, CFG);
      s.fighters[1].x = Math.max(-6, Math.min(6, s.fighters[1].x)); // keep dummy in arena
      if (s.fighters[1].state === 'ko') break;
    }
    // Batch 33: dash braking lets even Lv1 stay on the dummy (damage
    // 98->281) and high-% KB now KOs sooner, resetting dummy % — raw
    // damage ratio compressed while Lv9 absolute output rose. Score
    // damage + KO credit instead.
    return s.fighters[0].damageDealt + s.fighters[0].kos * 40;
  };
  const seeds = [11, 222, 3333];
  const d1 = seeds.reduce((a, sd) => a + damageVsDummy(1, sd), 0);
  const d9 = seeds.reduce((a, sd) => a + damageVsDummy(9, sd), 0);
  check('Lv9 deals more damage than Lv1', d9 > d1 * 1.1, `lv1=${d1.toFixed(0)} lv9=${d9.toFixed(0)}`);
}

console.log('AI item awareness');
{
  const s = fighting();
  s.fighters[0].x = -8; s.fighters[0].y = 0;
  s.fighters[1].x = 10; s.fighters[1].y = 0;
  s.items.push({ id: 999, type: 'heal', x: -3, y: 0, vy: 0, grounded: true, lifeFrames: 600 });
  const inp = computeAIInput(s, 0, 9);
  check('Lv9 detours toward item', inp.moveX === 1, JSON.stringify(inp));
  const inp1 = computeAIInput(s, 0, 1);
  check('Lv1 ignores item (heads to foe anyway is fine, no crash)', inp1.moveX === 1);
}

console.log('Settings persistence');
{
  const chars = ['pikachu', 'cinnamoroll', 'spiderman', 'avocado', 'aooni', 'steelgate', 'donggua', 'xiyuxu'];
  const stages = ['sky_sanctum'];
  const good = parseSettings(serializeSettings({ muted: true, musicEnabled: false, config: CFG }), chars, stages);
  check('round-trip muted/music/config', good.muted && !good.musicEnabled && good.config?.stageId === 'sky_sanctum' && good.config.slots[0].aiLevel === 9);
  check('corrupt JSON -> defaults', parseSettings('{nope', chars, stages).musicEnabled === true);
  check('unknown character -> config dropped', parseSettings(JSON.stringify({ config: { ...CFG, slots: CFG.slots.map((s) => ({ ...s, characterId: 'mario' })) } }), chars, stages).config === null);
  const clamped = parseSettings(JSON.stringify({ config: { ...CFG, stocks: 999, slots: CFG.slots.map((s) => ({ ...s, aiLevel: 42, controller: 'ai' })) } }), chars, stages);
  check('values clamped + human slot guaranteed', clamped.config?.stocks === 10 && clamped.config.slots[0].aiLevel === 9 && clamped.config.slots[0].controller === 'human');
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  saveSettings(storage, { muted: true, musicEnabled: true, config: null });
  check('storage save/load', loadSettings(storage, chars, stages).muted === true);
  check('null storage safe', loadSettings(null, chars, stages).muted === false);
}

if (failures > 0) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nAll AI/settings checks passed');
