/**
 * Deterministic combat-system verification.
 * Covers: knockback scaling with damage %, hit/whiff, shield block,
 * invulnerability (respawn + dodge i-frames), skill cooldown gating,
 * blast-zone KO (stocks/respawn/killer credit/final KO phase),
 * and a 4-player brawl stability + determinism simulation.
 *
 * Run: npm run test:combat
 */
import { KO_HITSTOP_FRAMES, computeKnockbackSpeed, effectiveHitstopFrames } from '../src/core/rules';
import { createInitialState, stepSimulation } from '../src/core/simulation';
import { computeStateHash } from '../src/core/netcode';
import { EMPTY_INPUT, FrameInput, GameStateSnapshot, MatchConfig } from '../src/core/types';
import { computeAIInput } from '../src/core/ai';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

function config(slots: MatchConfig['slots'], stocks = 3): MatchConfig {
  return {
    mode: 'stock',
    stageId: 'sky_sanctum',
    stocks,
    timerMinutes: 5,
    itemFrequency: 'off',
    trainingInfiniteHp: false,
    slots,
  };
}

const DUEL = config([
  { slot: 0, controller: 'human', characterId: 'avocado', team: 'none', aiLevel: 0 },
  { slot: 1, controller: 'human', characterId: 'cinnamoroll', team: 'none', aiLevel: 0 },
  { slot: 2, controller: 'off', characterId: 'spiderman', team: 'none', aiLevel: 0 },
  { slot: 3, controller: 'off', characterId: 'pikachu', team: 'none', aiLevel: 0 },
]);

function fightingState(cfg: MatchConfig): GameStateSnapshot {
  const s = createInitialState(cfg, false);
  s.phase = 'fighting';
  s.phaseFrames = 0;
  return s;
}

const IDLE: [FrameInput, FrameInput, FrameInput, FrameInput] = [
  EMPTY_INPUT, EMPTY_INPUT, EMPTY_INPUT, EMPTY_INPUT,
];

function step(s: GameStateSnapshot, cfg: MatchConfig, inputs = IDLE) {
  stepSimulation(s, inputs, cfg);
}

/** Avocado forced skill '3' (radial hitbox) vs victim at dx, preset damage %. */
function forcedHit(
  victimDamage: number,
  dx: number,
  mutate?: (s: GameStateSnapshot) => void,
  victimInput?: (frame: number) => FrameInput
) {
  const s = fightingState(DUEL);
  const atk = s.fighters[0];
  const vic = s.fighters[1];
  atk.x = 0; atk.y = 0; atk.facing = 1;
  vic.x = dx; vic.y = 0; vic.damagePercent = victimDamage;
  mutate?.(s);
  atk.forcedSkillId = '3';
  let hitEvent = false;
  let blocked = false;
  let maxHitstop = 0;
  let maxLaunch = 0;
  for (let f = 0; f < 40; f++) {
    step(s, DUEL, [EMPTY_INPUT, victimInput?.(f) ?? EMPTY_INPUT, EMPTY_INPUT, EMPTY_INPUT]);
    maxHitstop = Math.max(maxHitstop, s.hitstopFrames);
    maxLaunch = Math.max(maxLaunch, Math.hypot(vic.vx, vic.vy));
    for (const ev of s.events) {
      if (ev.type === 'hit' && ev.victimSlot === 1) {
        hitEvent = true;
        blocked = ev.blocked;
      }
    }
    if (hitEvent && f > 16) break;
  }
  return { s, atk, vic, hitEvent, blocked, maxHitstop, launch: maxLaunch };
}

console.log('Knockback curve');
{
  const kb = (pct: number, weight = 100) => computeKnockbackSpeed(11, 1.0, pct, weight);
  check('monotonic with damage %', kb(0) < kb(50) && kb(50) < kb(100) && kb(100) < kb(150));
  check('superlinear at high % (Smash feel)', kb(150) - kb(100) > kb(50) - kb(0));
  check('heavier fighter launches less', kb(100, 140) < kb(100, 80));
  check('finite at 999%', Number.isFinite(kb(999)));
}

console.log('Hit / whiff / launch scaling');
{
  const low = forcedHit(0, 1.2);
  check('adjacent victim is hit', low.hitEvent && low.vic.damagePercent > 0,
    `dmg=${low.vic.damagePercent}`);
  const high = forcedHit(120, 1.2);
  check('launch speed grows with victim %', high.launch > low.launch * 1.5,
    `low=${low.launch.toFixed(1)} high=${high.launch.toFixed(1)}`);
  const whiff = forcedHit(0, 12);
  check('far victim whiffs (no damage)', !whiff.hitEvent && whiff.vic.damagePercent === 0);
}

console.log('Hitstop feel (Smash: freeze attacker+victim only, never whole match)');
{
  check('light authored hitstop -> 2-3f per-fighter freeze',
    [0, 1].every((h) => effectiveHitstopFrames(h) === 2) && effectiveHitstopFrames(3) === 3);
  check('heavy authored hitstop -> 5-6f per-fighter freeze',
    effectiveHitstopFrames(6) === 5 && effectiveHitstopFrames(8) === 6);
  check('super authored hitstop -> capped at 7f',
    [10, 11, 12, 13, 99].every((h) => effectiveHitstopFrames(h) === 7));
  // Avocado '3' authors hitstop 8: whole-match hitstop must stay 0.
  const heavy = forcedHit(0, 1.2);
  check('heavy launch never freezes whole match',
    heavy.hitEvent && heavy.maxHitstop === 0, `maxHitstop=${heavy.maxHitstop}`);
  const blockedHit = forcedHit(0, 1.2, undefined, () => ({ ...EMPTY_INPUT, shield: true }));
  check('shield block never freezes', blockedHit.blocked && blockedHit.maxHitstop === 0,
    `maxHitstop=${blockedHit.maxHitstop}`);
}

console.log('Shield / invulnerability');
{
  const shielded = forcedHit(0, 1.2, undefined, () => ({ ...EMPTY_INPUT, shield: true }));
  check('shield blocks damage, drains shield', shielded.blocked &&
    shielded.vic.damagePercent === 0 && shielded.vic.shieldHp < 100,
    `dmg=${shielded.vic.damagePercent} shield=${shielded.vic.shieldHp}`);

  const invuln = forcedHit(0, 1.2, (s) => { s.fighters[1].invulnFrames = 90; });
  check('respawn invulnerability negates hit', !invuln.hitEvent && invuln.vic.damagePercent === 0);

  // Dodge toward the attacker at frame 6 so i-frames [2,13] cover the
  // hitbox activation (frame 12) while staying inside its radius.
  const dodge = forcedHit(0, 1.2, (s) => { s.fighters[1].facing = -1; }, (f) =>
    f === 6 ? { ...EMPTY_INPUT, dash: true, moveX: -1 as const } : EMPTY_INPUT
  );
  check('dodge i-frames negate hit', dodge.vic.damagePercent === 0,
    `dmg=${dodge.vic.damagePercent}`);
}

console.log('Skill cooldown gating');
{
  const s = fightingState(DUEL);
  const atk = s.fighters[0];
  atk.x = 0; atk.y = 0;
  s.fighters[1].x = 14; s.fighters[1].y = 0;
  const casts: number[] = [];
  const press3 = { ...EMPTY_INPUT, skill3: true };
  // Press skill3 at frame 0 (commits ~22, cd=48 expires ~70, total=34),
  // press again at 40 (commit resolves ~62, still on cooldown), then at 130.
  for (let f = 0; f < 220; f++) {
    const input = f === 0 || f === 40 || f === 130 ? press3 : EMPTY_INPUT;
    step(s, DUEL, [input, EMPTY_INPUT, EMPTY_INPUT, EMPTY_INPUT]);
    for (const ev of s.events) if (ev.type === 'skill_cast' && ev.slot === 0) casts.push(f);
  }
  check('first press casts after commit window', casts.length >= 1 && casts[0] >= 20 && casts[0] <= 26,
    `casts=${casts.join(',')}`);
  check('press during cooldown does not recast', casts.length === 2,
    `casts=${casts.join(',')}`);
  check('cast again after cooldown expiry', casts.length === 2 && casts[1] > 130,
    `casts=${casts.join(',')}`);
}

console.log('Blast-zone KO');
{
  const s = fightingState(DUEL);
  const vic = s.fighters[1];
  vic.x = 40; vic.y = 4; vic.vx = 30; vic.vy = 6; // beyond right blast zone (34)
  vic.lastAttackerSlot = 0;
  vic.lastAttackerTimer = 120;
  const stocksBefore = vic.stocks;
  step(s, DUEL);
  const ko = s.events.find((e) => e.type === 'ko');
  check('KO event emitted', Boolean(ko));
  check('fall + stock deducted', vic.falls === 1 && vic.stocks === stocksBefore - 1);
  check('killer credited', s.fighters[0].kos === 1);
  check('respawned with invulnerability', vic.state === 'respawn' && vic.invulnFrames > 0 &&
    vic.damagePercent === 0);
  check('KO triggers screen shake', s.screenShake > 0.5, `shake=${s.screenShake}`);
  check('KO keeps only a small hitstop pause', s.hitstopFrames === KO_HITSTOP_FRAMES && KO_HITSTOP_FRAMES <= 4,
    `hitstop=${s.hitstopFrames}`);
  if (ko && ko.type === 'ko') {
    check('KO event carries killer + exit direction',
      ko.killerSlot === 0 && ko.dirX > 0.5,
      JSON.stringify(ko));
  }

  // Final stock KO -> ko_slow phase
  const s2 = fightingState(config(DUEL.slots, 1));
  const v2 = s2.fighters[1];
  v2.x = -40; v2.y = 4; v2.vx = -30;
  step(s2, DUEL);
  check('final KO enters ko_slow', s2.phase === 'ko_slow' && v2.state === 'ko',
    `phase=${s2.phase} state=${v2.state}`);
  check('winner is survivor', s2.winnerSlot === 0);
}

console.log('4-player brawl stability + determinism');
{
  const BRAWL = config([
    { slot: 0, controller: 'human', characterId: 'pikachu', team: 'none', aiLevel: 0 },
    { slot: 1, controller: 'human', characterId: 'cinnamoroll', team: 'none', aiLevel: 0 },
    { slot: 2, controller: 'human', characterId: 'spiderman', team: 'none', aiLevel: 0 },
    { slot: 3, controller: 'human', characterId: 'avocado', team: 'none', aiLevel: 0 },
  ], 5);
  BRAWL.itemFrequency = 'normal';

  function xorshift(seed: number) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13; x >>>= 0;
      x ^= x >> 17;
      x ^= x << 5; x >>>= 0;
      return x / 0x100000000;
    };
  }

  function runBrawl() {
    const s = fightingState(BRAWL);
    const rnds = [xorshift(11), xorshift(222), xorshift(3333), xorshift(44444)];
    let koEvents = 0;
    let hitEvents = 0;
    for (let f = 0; f < 3600; f++) {
      const inputs = rnds.map((rnd) => {
        const r = rnd();
        return {
          ...EMPTY_INPUT,
          moveX: (rnd() < 0.4 ? -1 : rnd() < 0.7 ? 1 : 0) as -1 | 0 | 1,
          jump: rnd() < 0.05,
          skill1: r < 0.04,
          skill2: r >= 0.04 && r < 0.07,
          skill3: r >= 0.07 && r < 0.1,
          shield: rnd() < 0.04,
          dash: rnd() < 0.02,
          item: rnd() < 0.02,
        };
      }) as [FrameInput, FrameInput, FrameInput, FrameInput];
      step(s, BRAWL, inputs);
      for (const ev of s.events) {
        if (ev.type === 'ko') koEvents++;
        if (ev.type === 'hit' && !ev.blocked) hitEvents++;
      }
      if (s.phase === 'ko_slow' || s.phase === 'match_over') break;
    }
    return { s, koEvents, hitEvents, hash: computeStateHash(s) };
  }

  const a = runBrawl();
  const b = runBrawl();
  check('brawl actually fights (hits land)', a.hitEvents > 10, `hits=${a.hitEvents}`);
  check('deterministic: identical hash across runs', a.hash === b.hash);
  const sane = a.s.fighters.every((f) =>
    Number.isFinite(f.x) && Number.isFinite(f.y) &&
    Number.isFinite(f.vx) && Number.isFinite(f.vy) &&
    f.damagePercent >= 0 && f.damagePercent <= 999 && f.stocks >= 0);
  check('all fighter state finite & in range', sane);
  check('projectiles bounded', a.s.projectiles.length < 200,
    `proj=${a.s.projectiles.length}`);
  console.log(`  (brawl: hits=${a.hitEvents} kos=${a.koEvents} phase=${a.s.phase} frame=${a.s.frame})`);
}

console.log('218FS newcomers AI brawl (aooni/steelgate/donggua/xiyuxu)');
{
  const NEWBRAWL = config([
    { slot: 0, controller: 'ai', characterId: 'aooni', team: 'none', aiLevel: 7 },
    { slot: 1, controller: 'ai', characterId: 'steelgate', team: 'none', aiLevel: 7 },
    { slot: 2, controller: 'ai', characterId: 'donggua', team: 'none', aiLevel: 7 },
    { slot: 3, controller: 'ai', characterId: 'xiyuxu', team: 'none', aiLevel: 7 },
  ], 5);
  function runNew() {
    const s = fightingState(NEWBRAWL);
    let hits = 0; let kos = 0;
    for (let f = 0; f < 3600; f++) {
      const inputs = [0, 1, 2, 3].map((slot) =>
        computeAIInput(s, slot as 0 | 1 | 2 | 3, 7)) as [FrameInput, FrameInput, FrameInput, FrameInput];
      step(s, NEWBRAWL, inputs);
      for (const ev of s.events) {
        if (ev.type === 'hit' && !ev.blocked) hits++;
        if (ev.type === 'ko') kos++;
      }
      if (s.phase === 'ko_slow' || s.phase === 'match_over') break;
    }
    return { s, hits, kos, hash: computeStateHash(s) };
  }
  const a = runNew();
  const b = runNew();
  check('newcomers AI actually fights', a.hits > 10, `hits=${a.hits}`);
  check('newcomers deterministic hash', a.hash === b.hash);
  check('newcomers state finite', a.s.fighters.every((f) =>
    Number.isFinite(f.x) && Number.isFinite(f.y) && f.damagePercent <= 999));
  console.log(`  (newcomers: hits=${a.hits} kos=${a.kos} phase=${a.s.phase} frame=${a.s.frame})`);
}

if (failures > 0) {
  console.error(`\nCOMBAT TEST FAILED: ${failures} check(s)`);
  process.exit(1);
}
console.log('\nCOMBAT TEST OK');
