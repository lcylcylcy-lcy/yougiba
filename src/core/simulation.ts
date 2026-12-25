/**
 * Deterministic 60Hz 4-Player Platform Party Fighting Simulation (優級吧！).
 * Powered by the Independent 3-Skill Permutation Engine (`skillManager.ts`).
 */

import { getCharacter } from '../characters/registry';
import { getStage } from '../stages/registry';
import {
  AIR_ACCEL,
  AIR_DRAG,
  AIR_TURN_ACCEL,
  APEX_GRAVITY,
  COMBO_RESET_FRAMES,
  DASH_BURST,
  DAMAGE_SCALE,
  DODGE_FRAMES,
  DODGE_INVULN,
  DODGE_SPEED,
  FALL_GRAVITY,
  FAST_FALL_MULT,
  FIXED_DT,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  GROUND_TURN_ACCEL,
  GUARD_BREAK_FRAMES,
  HITSTUN_DRAG,
  INTRO_FRAMES,
  JUMP_CUT_GRAVITY,
  JUMP_HELD_GRAVITY,
  ITEM_BUFF_FRAMES,
  ITEM_RADIUS,
  KO_HITSTOP_FRAMES,
  KO_SLOW_FRAMES,
  LAST_ATTACKER_MEMORY,
  RESPAWN_INVULN_FRAMES,
  SHIELD_DRAIN_PER_SEC,
  SHIELD_RADIUS,
  SHIELD_REGEN_PER_SEC,
  SUPER_CAST_HITSTOP_FRAMES,
  SUPER_CUTSCENE_FRAMES,
  computeKnockbackSpeed,
  effectiveHitstopFrames,
  effectiveLaunchAngleDeg,
  getItemSpawnInterval,
  nextRandom,
} from './rules';
import { collectSkillPresses, resolveReadySkill, tickSkillCooldowns } from './skillManager';
import { recommendedNext } from '../characters/comboRoutes';
import { IndependentSkillDef, SkillSequenceId } from './skillTypes';
import {
  EMPTY_INPUT,
  FighterSnapshot,
  FrameInput,
  GameStateSnapshot,
  ItemType,
  MatchConfig,
  PlayerSlotConfig,
  ProjectileSnapshot,
  SimEvent,
  StageDef,
  TeamColor,
} from './types';

/**
 * Shared deterministic single-step projectile physics used by BOTH live multiplayer/combat
 * simulation and the isolated Encyclopedia 3D preview (single source of truth).
 * Returns false if the projectile exhausted its bounces or lifespan and should be removed.
 */
export function stepProjectileMotion(
  p: ProjectileSnapshot,
  stage: StageDef,
  events: SimEvent[]
): boolean {
  p.lifeFrames--;
  const grav = p.isBomb ? 0.65 : (p.gravityScale ?? 0);
  const prevY = p.y;
  if (grav !== 0) {
    p.vy += GRAVITY * grav * FIXED_DT;
  }
  p.x += p.vx * FIXED_DT;
  p.y += p.vy * FIXED_DT;

  // Deterministic stage-edge reflection for wall-bouncing projectiles (e.g. Static Hop)
  if (p.wallBounce) {
    const edgeLimit = stage.mainWidth * 0.5 - p.radius * 0.4;
    if (p.x > edgeLimit && p.vx > 0) {
      p.x = edgeLimit;
      p.vx = -p.vx * 0.92;
      p.bounceCount = (p.bounceCount ?? 0) + 1;
      events.push({
        type: 'projectile_bounce',
        projId: p.id,
        x: p.x,
        y: Math.max(stage.mainGroundY, p.y),
        color: p.color,
        bounceIndex: p.bounceCount,
        visualVariant: p.visualVariant,
      });
    } else if (p.x < -edgeLimit && p.vx < 0) {
      p.x = -edgeLimit;
      p.vx = -p.vx * 0.92;
      p.bounceCount = (p.bounceCount ?? 0) + 1;
      events.push({
        type: 'projectile_bounce',
        projId: p.id,
        x: p.x,
        y: Math.max(stage.mainGroundY, p.y),
        color: p.color,
        bounceIndex: p.bounceCount,
        visualVariant: p.visualVariant,
      });
    }
  }

  // Deterministic ground & platform bounce physics
  if (p.bouncesRemaining !== undefined && p.vy < 0) {
    let hitFloorY: number | null = null;
    if (Math.abs(p.x) <= stage.mainWidth * 0.5 + 0.25) {
      if (prevY >= stage.mainGroundY + p.radius * 0.55 - 0.35 && p.y <= stage.mainGroundY + p.radius * 0.6) {
        hitFloorY = stage.mainGroundY;
      }
    }
    if (hitFloorY === null) {
      for (const plat of stage.platforms) {
        if (Math.abs(p.x - plat.x) <= plat.width * 0.5 + 0.2) {
          if (prevY >= plat.y + p.radius * 0.55 - 0.25 && p.y <= plat.y + p.radius * 0.6) {
            hitFloorY = plat.y;
            break;
          }
        }
      }
    }

    if (hitFloorY !== null) {
      if (p.bouncesRemaining > 0) {
        p.y = hitFloorY + p.radius * 0.62;
        const rest = p.restitution ?? 0.82;
        p.vy = Math.max(6.2, Math.abs(p.vy) * rest);
        p.vx *= 0.96;
        p.bouncesRemaining--;
        p.bounceCount = (p.bounceCount ?? 0) + 1;
        events.push({
          type: 'projectile_bounce',
          projId: p.id,
          x: p.x,
          y: hitFloorY,
          color: p.color,
          bounceIndex: p.bounceCount,
          visualVariant: p.visualVariant,
        });
      } else {
        events.push({
          type: 'projectile_expire',
          projId: p.id,
          x: p.x,
          y: hitFloorY + p.radius * 0.5,
          color: p.color,
          visualVariant: p.visualVariant,
          hitTarget: false,
        });
        return false;
      }
    }
  }

  if (p.lifeFrames <= 0 || Math.abs(p.x) >= 42 || Math.abs(p.y) >= 32) {
    if (p.visualVariant) {
      events.push({
        type: 'projectile_expire',
        projId: p.id,
        x: p.x,
        y: p.y,
        color: p.color,
        visualVariant: p.visualVariant,
        hitTarget: false,
      });
    }
    return false;
  }
  return true;
}

function makeFighter(
  slotCfg: PlayerSlotConfig,
  stage: StageDef,
  stocks: number,
  mode: MatchConfig['mode']
): FighterSnapshot {
  const def = getCharacter(slotCfg.characterId);
  const active = slotCfg.controller !== 'off';
  const team: TeamColor =
    mode === 'team' ? (slotCfg.team === 'none' ? (slotCfg.slot % 2 === 0 ? 'red' : 'blue') : slotCfg.team) : 'none';
  return {
    slot: slotCfg.slot,
    active,
    characterId: def.id,
    team,
    x: stage.spawnPoints[slotCfg.slot],
    y: stage.mainGroundY,
    vx: 0,
    vy: 0,
    facing: slotCfg.slot < 2 ? 1 : -1,
    grounded: true,
    onPassThrough: false,
    dropThroughFrames: 0,
    jumpsRemaining: def.stats.maxJumps,
    state: 'idle',
    stateFrame: 0,
    activeSkillId: null,
    skillQueue: [],
    skillQueueTimer: 0,
    skillCooldowns: {},
    moveHasHitIds: [],
    spawnedProjIndices: [],
    appliedLungeIndices: [],
    damagePercent: 0,
    stocks: active ? stocks : 0,
    energy: 30,
    shieldHp: 100,
    hitstunFrames: 0,
    invulnFrames: 0,
    hitFlashFrames: 0,
    comboCount: 0,
    comboTimerFrames: 0,
    lastAttackerSlot: null,
    lastAttackerTimer: 0,
    heldItem: null,
    powerBuffFrames: 0,
    speedBuffFrames: 0,
    slowFrames: 0,
    freezeFrames: 0,
    chargeFrames: 0,
    kos: 0,
    falls: 0,
    damageDealt: 0,
    maxLaunch: 0,
    prevInput: { ...EMPTY_INPUT },
    dodgeDir: 0,
    landBounceFrames: 0,
    tumbleAngle: 0,
    forcedSkillId: null,
  };
}

export function createInitialState(config: MatchConfig, attract = false): GameStateSnapshot {
  const stage = getStage(config.stageId);
  return {
    frame: 0,
    mode: config.mode,
    stageId: stage.id,
    phase: attract ? 'attract' : 'intro',
    phaseFrames: 0,
    timerFrames: config.timerMinutes * 60 * 60,
    hitstopFrames: 0,
    superCutsceneFrames: 0,
    superFocusSlot: null,
    screenShake: 0,
    winnerSlot: null,
    winnerTeam: 'none',
    rngState: 981273,
    nextEntityId: 1,
    itemSpawnCooldown: Math.min(260, getItemSpawnInterval(config.itemFrequency)),
    fighters: [
      makeFighter(config.slots[0], stage, config.stocks, config.mode),
      makeFighter(config.slots[1], stage, config.stocks, config.mode),
      makeFighter(config.slots[2], stage, config.stocks, config.mode),
      makeFighter(config.slots[3], stage, config.stocks, config.mode),
    ],
    projectiles: [],
    items: [],
    events: [],
  };
}

export function resetPositions(state: GameStateSnapshot): void {
  const stage = getStage(state.stageId);
  state.projectiles = [];
  state.items = [];
  state.hitstopFrames = 0;
  state.superCutsceneFrames = 0;
  state.superFocusSlot = null;
  for (const f of state.fighters) {
    if (!f.active) continue;
    const def = getCharacter(f.characterId);
    f.x = stage.spawnPoints[f.slot];
    f.y = stage.mainGroundY;
    f.vx = 0;
    f.vy = 0;
    f.grounded = true;
    f.damagePercent = 0;
    f.shieldHp = 100;
    f.hitstunFrames = 0;
    f.slowFrames = 0;
    f.freezeFrames = 0;
    f.chargeFrames = 0;
    f.invulnFrames = 45;
    f.jumpsRemaining = def.stats.maxJumps;
    f.state = 'idle';
    f.stateFrame = 0;
    f.activeSkillId = null;
    f.skillQueue = [];
    f.skillQueueTimer = 0;
    f.skillCooldowns = {};
    f.spawnedProjIndices = [];
    f.appliedLungeIndices = [];
    f.moveHasHitIds = [];
    f.tumbleAngle = 0;
    f.heldItem = null;
    f.powerBuffFrames = 0;
    f.speedBuffFrames = 0;
    f.forcedSkillId = null;
  }
}

function areTeammates(state: GameStateSnapshot, a: FighterSnapshot, b: FighterSnapshot): boolean {
  if (a.slot === b.slot) return true;
  if (state.mode !== 'team') return false;
  return a.team !== 'none' && a.team === b.team;
}

function executeSkill(state: GameStateSnapshot, f: FighterSnapshot, skill: IndependentSkillDef): void {
  f.state = 'attack';
  f.stateFrame = 0;
  f.activeSkillId = skill.id;
  f.skillQueue = [];
  f.skillQueueTimer = 0;
  f.moveHasHitIds = [];
  f.spawnedProjIndices = [];
  f.appliedLungeIndices = [];
  f.chargeFrames = 0;
  f.skillCooldowns[skill.id] = skill.cooldownFrames;

  if (skill.category === 'triple') {
    state.superCutsceneFrames = SUPER_CUTSCENE_FRAMES;
    state.superFocusSlot = f.slot;
    state.hitstopFrames = Math.max(state.hitstopFrames, SUPER_CAST_HITSTOP_FRAMES);
    state.screenShake = Math.max(state.screenShake, 0.55);
  }

  state.events.push({
    type: 'skill_cast',
    slot: f.slot,
    skillId: skill.id,
    label: skill.label,
    vfxStyle: skill.vfxStyle,
    sfxKey: skill.sfxKey,
    color: skill.fxColor,
    x: f.x,
    y: f.y + 1.0,
    facing: f.facing,
  });
}

function useHeldItem(state: GameStateSnapshot, f: FighterSnapshot): void {
  const item = f.heldItem;
  if (!item) return;
  f.heldItem = null;
  state.events.push({ type: 'item_use', x: f.x, y: f.y + 1.4, itemType: item });

  if (item === 'heal') {
    f.damagePercent = Math.max(0, f.damagePercent - 25); // heal vs batch-32 damage pacing
  } else if (item === 'power') {
    f.powerBuffFrames = ITEM_BUFF_FRAMES;
  } else if (item === 'speed') {
    f.speedBuffFrames = ITEM_BUFF_FRAMES;
  } else if (item === 'bomb') {
    state.projectiles.push({
      id: state.nextEntityId++,
      ownerSlot: f.slot,
      team: f.team,
      x: f.x + f.facing * 0.9,
      y: f.y + 1.5,
      vx: f.facing * 14.5,
      vy: 8.5,
      radius: 0.65,
      lifeFrames: 95,
      damage: 24,
      knockbackBase: 16.5,
      knockbackScaling: 1.35,
      angleDeg: 58,
      hitstun: 34,
      hitstop: 10,
      color: '#ff5722',
      shape: 'orb',
      isBomb: true,
    });
    state.events.push({ type: 'projectile_spawn', x: f.x, y: f.y + 1.5, color: '#ff5722' });
  }
}

function startDodge(state: GameStateSnapshot, f: FighterSnapshot, dir: -1 | 0 | 1): void {
  f.state = 'dodge';
  f.stateFrame = 0;
  f.activeSkillId = null;
  f.skillQueue = [];
  f.skillQueueTimer = 0;
  f.dodgeDir = dir !== 0 ? dir : f.facing;
  f.vx = f.dodgeDir * DODGE_SPEED * (f.speedBuffFrames > 0 ? 1.25 : 1);
  if (!f.grounded && Math.abs(f.vy) < 4) f.vy = 2.2;
  state.events.push({ type: 'dash', x: f.x, y: f.y + 0.6, dir: f.dodgeDir === -1 ? -1 : 1 });
}

function respawnFighter(f: FighterSnapshot, stage: StageDef): void {
  const def = getCharacter(f.characterId);
  f.x = stage.spawnPoints[f.slot] * 0.5;
  f.y = 10.5;
  f.vx = 0;
  f.vy = 0;
  f.grounded = false;
  f.onPassThrough = false;
  f.jumpsRemaining = def.stats.maxJumps;
  f.state = 'respawn';
  f.stateFrame = 0;
  f.activeSkillId = null;
  f.skillQueue = [];
  f.skillQueueTimer = 0;
  f.damagePercent = 0;
  f.shieldHp = 100;
  f.hitstunFrames = 0;
  f.invulnFrames = RESPAWN_INVULN_FRAMES;
  f.tumbleAngle = 0;
  f.lastAttackerSlot = null;
  f.lastAttackerTimer = 0;
}

function applyHit(
  state: GameStateSnapshot,
  attacker: FighterSnapshot,
  victim: FighterSnapshot,
  hitbox: {
    id: string;
    damage: number;
    knockbackBase: number;
    knockbackScaling: number;
    angleDeg: number;
    hitstun: number;
    hitstop: number;
    shieldDamage: number;
    fxColor: string;
    impact: 'light' | 'medium' | 'heavy' | 'super';
    effect?: { kind: 'slow' | 'trip' | 'push'; frames: number };
    skillId?: SkillSequenceId | null;
  },
  attackDirX: 1 | -1,
  cx: number,
  cy: number,
  config: MatchConfig
): void {
  if (!victim.active || victim.state === 'ko' || victim.invulnFrames > 0) return;
  if (areTeammates(state, attacker, victim)) return;

  const vDef = getCharacter(victim.characterId);
  if (victim.state === 'dodge' && victim.stateFrame >= DODGE_INVULN[0] && victim.stateFrame <= DODGE_INVULN[1]) {
    return;
  }
  if (victim.state === 'attack' && victim.activeSkillId) {
    const vm = vDef.skills[victim.activeSkillId];
    if (vm?.invulnFrames && victim.stateFrame >= vm.invulnFrames[0] && victim.stateFrame <= vm.invulnFrames[1]) {
      return;
    }
  }

  // Shield block
  if (victim.state === 'shield' && victim.shieldHp > 0) {
    victim.shieldHp = Math.max(0, victim.shieldHp - hitbox.shieldDamage * 1.45);
    victim.vx = attackDirX * Math.min(10.5, hitbox.knockbackBase * 0.52);
    victim.hitFlashFrames = 3;
    attacker.energy = Math.min(100, attacker.energy + hitbox.damage * 0.3);
    // Blocked hits never freeze the match (batch 30 smoothness).
    state.events.push({
      type: 'hit',
      x: cx,
      y: cy,
      dirX: attackDirX,
      dirY: 0,
      damage: 0,
      color: '#38bdf8',
      impact: 'light',
      blocked: true,
      victimSlot: victim.slot,
      attackerSlot: attacker.slot,
      attackerCharacterId: attacker.characterId,
      skillId: hitbox.skillId ?? attacker.activeSkillId,
    });
    if (victim.shieldHp <= 0) {
      victim.state = 'guard_break';
      victim.stateFrame = 0;
      victim.hitstunFrames = GUARD_BREAK_FRAMES;
      victim.vy = 8;
      victim.grounded = false;
      state.screenShake = Math.max(state.screenShake, 0.52);
      state.events.push({ type: 'guard_break', slot: victim.slot, x: victim.x, y: victim.y + 1.4 });
    }
    return;
  }

  const powerMult = attacker.powerBuffFrames > 0 ? 1.38 : 1.0;
  const finalDmg = hitbox.damage * DAMAGE_SCALE * powerMult; // batch 32 pacing, see rules.ts

  if (!config.trainingInfiniteHp) {
    victim.damagePercent = Math.min(999, victim.damagePercent + finalDmg);
  }
  attacker.damageDealt += finalDmg;
  attacker.energy = Math.min(100, attacker.energy + finalDmg * 0.9 + 3);
  victim.energy = Math.min(100, victim.energy + finalDmg * 0.42);
  victim.lastAttackerSlot = attacker.slot;
  victim.lastAttackerTimer = LAST_ATTACKER_MEMORY;
  victim.hitFlashFrames = 8;

  attacker.comboCount = victim.comboTimerFrames > 0 ? attacker.comboCount + 1 : 1;
  attacker.comboTimerFrames = COMBO_RESET_FRAMES;
  victim.comboTimerFrames = COMBO_RESET_FRAMES;

  let hasArmor = false;
  if (victim.state === 'attack' && victim.activeSkillId) {
    const vm = vDef.skills[victim.activeSkillId];
    if (vm?.armorFrames && victim.stateFrame >= vm.armorFrames[0] && victim.stateFrame <= vm.armorFrames[1]) {
      hasArmor = true;
    }
  }

  const rad = (effectiveLaunchAngleDeg(hitbox.angleDeg, victim.damagePercent) * Math.PI) / 180; // batch 33 high-% flatten
  const dirX = Math.cos(rad) * attackDirX;
  const dirY = Math.sin(rad);

  if (!hasArmor) {
    const kb = computeKnockbackSpeed(
      hitbox.knockbackBase,
      hitbox.knockbackScaling,
      victim.damagePercent,
      vDef.stats.weight,
      powerMult
    );
    victim.vx = dirX * kb;
    victim.vy = dirY * kb;
    attacker.maxLaunch = Math.max(attacker.maxLaunch, Math.round(kb));
    if (dirY > 0.14 || kb > 10) victim.grounded = false;
    victim.state = 'hitstun';
    victim.stateFrame = 0;
    victim.activeSkillId = null;
    victim.skillQueue = [];
    victim.skillQueueTimer = 0;
    // Hitstun grows with % but stays escapable at low % (batch 32):
    // authored ~20f -> ~19f at 0%, ~30f at 90%, cap 60f.
    victim.hitstunFrames = Math.min(60, Math.round(hitbox.hitstun * 0.85 + victim.damagePercent * 0.08 + kb * 0.18));
    victim.tumbleAngle = Math.atan2(victim.vy, victim.vx);
    // Kirby-style distinct mechanics (Aooni rework): sticky/gaze slow,
    // low trip that kneels grounded victims, corridor shove.
    if (hitbox.effect?.kind === 'slow') {
      victim.slowFrames = Math.max(victim.slowFrames, hitbox.effect.frames);
    } else if (hitbox.effect?.kind === 'trip' && victim.grounded) {
      victim.vx *= 0.22; victim.vy = 0; victim.grounded = true;
      victim.hitstunFrames = Math.max(victim.hitstunFrames, hitbox.effect.frames);
      victim.tumbleAngle = 0;
    } else if (hitbox.effect?.kind === 'push') {
      victim.vx = attackDirX * Math.max(Math.abs(victim.vx), 13.5);
      victim.vy = Math.min(victim.vy, 2.5);
    }
  }

  // Smash hitstop: freeze only attacker+victim, match keeps flowing.
  const freeze = effectiveHitstopFrames(hitbox.hitstop);
  attacker.freezeFrames = Math.max(attacker.freezeFrames, freeze);
  if (!hasArmor) victim.freezeFrames = Math.max(victim.freezeFrames, freeze);
  const shakeMap = { light: 0.05, medium: 0.12, heavy: 0.26, super: 0.5 }; // batch 32: shake only punctuates heavies
  state.screenShake = Math.max(state.screenShake, shakeMap[hitbox.impact]);

  state.events.push({
    type: 'hit',
    x: cx,
    y: cy,
    dirX,
    dirY,
    damage: finalDmg,
    color: hitbox.fxColor,
    impact: hitbox.impact,
    blocked: false,
    victimSlot: victim.slot,
    attackerSlot: attacker.slot,
    attackerCharacterId: attacker.characterId,
    skillId: hitbox.skillId ?? attacker.activeSkillId,
  });
}

function handleKO(state: GameStateSnapshot, f: FighterSnapshot, stage: StageDef, config: MatchConfig): void {
  f.falls++;
  if (f.lastAttackerSlot !== null && f.lastAttackerTimer > 0) {
    state.fighters[f.lastAttackerSlot].kos++;
  }
  const def = getCharacter(f.characterId);
  const speed = Math.hypot(f.vx, f.vy);
  const dirX = speed > 0.01 ? f.vx / speed : Math.sign(f.x) || 1;
  const dirY = speed > 0.01 ? f.vy / speed : 0;
  const killerSlot =
    f.lastAttackerSlot !== null && f.lastAttackerTimer > 0 ? f.lastAttackerSlot : null;
  const stocksLeft =
    state.phase === 'attract' || config.trainingInfiniteHp || config.mode === 'timed'
      ? f.stocks
      : Math.max(0, f.stocks - 1);
  state.events.push({
    type: 'ko',
    slot: f.slot,
    x: Math.max(stage.blastZones.left + 2, Math.min(stage.blastZones.right - 2, f.x)),
    y: Math.max(stage.blastZones.bottom + 2, Math.min(stage.blastZones.top - 2, f.y)),
    color: def.seriesColor,
    killerSlot,
    dirX,
    dirY,
    stocksLeft,
  });
  // Smash-style blast: strongest shake in the game, scaled by launch speed.
  state.screenShake = Math.max(state.screenShake, Math.min(1.25, 0.92 + speed * 0.008));
  state.hitstopFrames = Math.max(state.hitstopFrames, KO_HITSTOP_FRAMES);

  if (state.phase === 'attract' || config.trainingInfiniteHp || config.mode === 'timed') {
    respawnFighter(f, stage);
    return;
  }

  f.stocks = Math.max(0, f.stocks - 1);
  if (f.stocks > 0) {
    respawnFighter(f, stage);
  } else {
    f.state = 'ko';
    f.vx = 0;
    f.vy = 0;
    f.activeSkillId = null;
    checkWinCondition(state, false);
  }
}

function checkWinCondition(state: GameStateSnapshot, timeUp: boolean): void {
  const active = state.fighters.filter((f) => f.active);
  if (state.mode === 'team') {
    const redAlive = active.filter((f) => f.team === 'red' && f.stocks > 0);
    const blueAlive = active.filter((f) => f.team === 'blue' && f.stocks > 0);
    if (redAlive.length === 0 || blueAlive.length === 0 || timeUp) {
      let winTeam: TeamColor = 'red';
      if (redAlive.length === 0 && blueAlive.length > 0) winTeam = 'blue';
      else if (blueAlive.length === 0 && redAlive.length > 0) winTeam = 'red';
      else {
        const rScore = active.filter((f) => f.team === 'red').reduce((s, f) => s + f.stocks * 10 + f.kos, 0);
        const bScore = active.filter((f) => f.team === 'blue').reduce((s, f) => s + f.stocks * 10 + f.kos, 0);
        winTeam = rScore >= bScore ? 'red' : 'blue';
      }
      state.winnerTeam = winTeam;
      state.winnerSlot = active.find((f) => f.team === winTeam)?.slot ?? 0;
      state.phase = 'ko_slow';
      state.phaseFrames = 0;
      state.events.push({ type: 'phase_change', phase: 'ko_slow', winnerSlot: state.winnerSlot, winnerTeam: winTeam });
    }
    return;
  }

  if (state.mode === 'stock') {
    const alive = active.filter((f) => f.stocks > 0);
    if (alive.length <= 1 || timeUp) {
      const sorted = [...active].sort((a, b) =>
        a.stocks !== b.stocks ? b.stocks - a.stocks : a.kos !== b.kos ? b.kos - a.kos : a.damagePercent - b.damagePercent
      );
      state.winnerSlot = sorted[0]?.slot ?? 0;
      state.winnerTeam = 'none';
      state.phase = 'ko_slow';
      state.phaseFrames = 0;
      state.events.push({ type: 'phase_change', phase: 'ko_slow', winnerSlot: state.winnerSlot, winnerTeam: 'none' });
    }
    return;
  }

  if (timeUp) {
    const sorted = [...active].sort((a, b) =>
      a.kos !== b.kos ? b.kos - a.kos : a.falls !== b.falls ? a.falls - b.falls : b.damageDealt - a.damageDealt
    );
    state.winnerSlot = sorted[0]?.slot ?? 0;
    state.winnerTeam = 'none';
    state.phase = 'ko_slow';
    state.phaseFrames = 0;
    state.events.push({ type: 'phase_change', phase: 'ko_slow', winnerSlot: state.winnerSlot, winnerTeam: 'none' });
  }
}

export function stepSimulation(
  state: GameStateSnapshot,
  inputs: [FrameInput, FrameInput, FrameInput, FrameInput],
  config: MatchConfig
): void {
  state.events = [];
  state.frame++;
  state.phaseFrames++;

  if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - FIXED_DT * 3.8);
  if (state.superCutsceneFrames > 0) state.superCutsceneFrames--;

  // Phase gating
  if (state.phase === 'intro') {
    if (state.phaseFrames >= INTRO_FRAMES) {
      state.phase = 'fighting';
      state.phaseFrames = 0;
      state.events.push({ type: 'phase_change', phase: 'fighting', winnerSlot: null, winnerTeam: 'none' });
    }
    for (const f of state.fighters) f.prevInput = { ...inputs[f.slot] };
    return;
  }

  if (state.phase === 'ko_slow') {
    if (state.phaseFrames >= KO_SLOW_FRAMES) {
      state.phase = 'match_over';
      state.phaseFrames = 0;
      state.events.push({
        type: 'phase_change',
        phase: 'match_over',
        winnerSlot: state.winnerSlot,
        winnerTeam: state.winnerTeam,
      });
    }
    return;
  }

  if (state.phase === 'match_over') return;

  if (state.hitstopFrames > 0) {
    state.hitstopFrames--;
    for (const f of state.fighters) {
      if (f.active) collectSkillPresses(f, inputs[f.slot]);
      f.prevInput = { ...inputs[f.slot] };
    }
    return;
  }

  const stage = getStage(state.stageId);

  if (state.phase === 'fighting' && !config.trainingInfiniteHp) {
    state.timerFrames = Math.max(0, state.timerFrames - 1);
    if (state.timerFrames <= 0) {
      checkWinCondition(state, true);
      return;
    }
  }

  // Random item spawning
  if (config.itemFrequency !== 'off' && state.items.length < 3) {
    state.itemSpawnCooldown--;
    if (state.itemSpawnCooldown <= 0) {
      const r1 = nextRandom(state.rngState);
      state.rngState = r1.nextState;
      const r2 = nextRandom(state.rngState);
      state.rngState = r2.nextState;
      const types: ItemType[] = ['heal', 'power', 'bomb', 'speed'];
      const type = types[Math.floor(r1.value * types.length)];
      const spawnX = (r2.value - 0.5) * (stage.mainWidth * 0.72);
      state.items.push({
        id: state.nextEntityId++,
        type,
        x: spawnX,
        y: 12.5,
        vy: 0,
        grounded: false,
        lifeFrames: 780,
      });
      state.events.push({ type: 'item_spawn', x: spawnX, y: 12.5, itemType: type });
      state.itemSpawnCooldown = getItemSpawnInterval(config.itemFrequency);
    }
  }

  // Step fighters
  for (const f of state.fighters) {
    if (!f.active || f.state === 'ko') continue;
    const def = getCharacter(f.characterId);
    const input = inputs[f.slot];
    if (f.freezeFrames > 0) {
      // Hitstop: this fighter hangs in place (victim shakes, then launches);
      // inputs still buffer so cancels feel responsive after the pause.
      f.freezeFrames--;
      collectSkillPresses(f, input);
      f.prevInput = { ...input };
      continue;
    }
    const spdBuff = (f.speedBuffFrames > 0 ? 1.24 : 1.0) * (f.slowFrames > 0 ? 0.55 : 1.0);

    f.stateFrame++;
    if (f.invulnFrames > 0) f.invulnFrames--;
    if (f.hitFlashFrames > 0) f.hitFlashFrames--;
    if (f.dropThroughFrames > 0) f.dropThroughFrames--;
    if (f.landBounceFrames > 0) f.landBounceFrames--;
    if (f.powerBuffFrames > 0) f.powerBuffFrames--;
    if (f.speedBuffFrames > 0) f.speedBuffFrames--;
    if (f.slowFrames > 0) f.slowFrames--;
    if (f.lastAttackerTimer > 0) {
      f.lastAttackerTimer--;
      if (f.lastAttackerTimer <= 0) f.lastAttackerSlot = null;
    }
    if (f.comboTimerFrames > 0) {
      f.comboTimerFrames--;
      if (f.comboTimerFrames <= 0) f.comboCount = 0;
    }

    tickSkillCooldowns(f);

    if (f.state !== 'shield') {
      f.shieldHp = Math.min(100, f.shieldHp + SHIELD_REGEN_PER_SEC * FIXED_DT);
    }

    // Collect 1/2/3 sequence presses
    collectSkillPresses(f, input);

    // Forced showcase skill trigger (from the 15-Skill Inspector Drawer!)
    if (f.forcedSkillId) {
      const sk = def.skills[f.forcedSkillId];
      f.forcedSkillId = null;
      if (sk) {
        f.skillCooldowns[sk.id] = 0;
        executeSkill(state, f, sk);
        f.prevInput = { ...input };
        continue;
      }
    }

    // Item use button
    const itemPressed = input.item && !f.prevInput.item;
    if (itemPressed && f.heldItem && f.state !== 'hitstun' && f.state !== 'guard_break') {
      useHeldItem(state, f);
    }

    const canAct =
      f.state === 'idle' ||
      f.state === 'walk' ||
      f.state === 'run' ||
      f.state === 'jump' ||
      f.state === 'fall' ||
      f.state === 'respawn';

    if (f.state === 'hitstun' || f.state === 'guard_break') {
      // Directional Influence (Smash-style): while launched, holding a
      // direction bends the trajectory — toward the stage to survive,
      // up to counter a side launch. Input-driven, so rollback-safe.
      if (f.state === 'hitstun' && !f.grounded) {
        f.vx += input.moveX * 21 * FIXED_DT;
        if (input.moveY > 0) f.vy += 13 * FIXED_DT;
        else if (input.moveY < 0) f.vy -= 7 * FIXED_DT;
      }
      f.hitstunFrames--;
      f.tumbleAngle += 0.28 * (f.vx >= 0 ? -1 : 1);
      if (f.hitstunFrames <= 0) {
        f.state = f.grounded ? 'idle' : 'fall';
        f.stateFrame = 0;
        f.tumbleAngle = 0;
      }
    } else if (f.state === 'dodge') {
      // Burst then settle: full speed early (i-frames), decay into the end
      // so the fighter doesn't ice-skate out of the dodge.
      if (f.stateFrame >= 8) f.vx *= 0.84;
      if (f.stateFrame >= DODGE_FRAMES) {
        f.state = f.grounded ? 'idle' : 'fall';
        f.stateFrame = 0;
      }
    } else if (f.state === 'attack' && f.activeSkillId) {
      const skill = def.skills[f.activeSkillId];
      if (!skill) {
        f.state = f.grounded ? 'idle' : 'fall';
        f.activeSkillId = null;
      } else if (skill.charge && f.stateFrame === skill.charge.holdFrame
        && (input.skill1 || input.skill2 || input.skill3)
        && f.chargeFrames < skill.charge.maxFrames) {
        // Charge (Aooni thunder thrust): hold to thicken the bolt.
        f.chargeFrames++;
        f.stateFrame--; // hold anticipation pose; deterministic, rollback-safe
        f.vx *= 0.8;
      } else {
        // Multi-beat lunges & teleports
        for (let li = 0; li < skill.lunges.length; li++) {
          if (f.appliedLungeIndices.includes(li)) continue;
          const lg = skill.lunges[li];
          if (f.stateFrame >= lg.frame) {
            f.appliedLungeIndices.push(li);
            if (lg.blinkX) {
              f.x += lg.blinkX * f.facing;
              // Batch 33: a blink must not teleport you past the ledge into
              // the blast zone (li: dash skills keep falling out).
              const blinkLimit = stage.mainWidth * 0.5 + 3;
              f.x = Math.max(-blinkLimit, Math.min(blinkLimit, f.x));
            }
            if (lg.blinkY) f.y += lg.blinkY;
            // Batch 33: authored lunge vx runs to 28 u/s with almost no
            // braking, so dash skills suicide offstage. Cap the burst;
            // attack-state friction/drag below does the braking.
            f.vx = Math.sign(lg.vx) * Math.min(Math.abs(lg.vx), 17) * f.facing;
            if (lg.vy !== undefined) {
              f.vy = lg.overrideY ? lg.vy : f.vy + lg.vy;
              if (lg.vy > 1) f.grounded = false;
            }
          }
        }

        // Multi-projectile spawns
        for (let pi = 0; pi < skill.projectiles.length; pi++) {
          if (f.spawnedProjIndices.includes(pi)) continue;
          const pd = skill.projectiles[pi];
          if (f.stateFrame >= pd.spawnFrame) {
            f.spawnedProjIndices.push(pi);
            state.projectiles.push({
              id: state.nextEntityId++,
              ownerSlot: f.slot,
              team: f.team,
              x: f.x + pd.offsetX * f.facing,
              y: f.y + pd.offsetY,
              vx: pd.speedX * f.facing,
              vy: pd.speedY,
              radius: pd.radius,
              lifeFrames: pd.lifeFrames,
              damage: pd.damage,
              knockbackBase: pd.knockbackBase,
              knockbackScaling: pd.knockbackScaling,
              angleDeg: pd.angleDeg,
              hitstun: pd.hitstun,
              hitstop: pd.hitstop,
              color: pd.color,
              shape: pd.shape,
              gravityScale: pd.gravityScale,
              bouncesRemaining: pd.maxBounces,
              bounceCount: 0,
              restitution: pd.restitution,
              wallBounce: pd.wallBounce,
              visualVariant: pd.visualVariant,
              effect: pd.effect,
              pierce: pd.pierce,
              sourceSkillId: skill.id,
            });
            if (skill.charge && f.chargeFrames > 0) {
              const spawned = state.projectiles[state.projectiles.length - 1];
              const bonus = 1 + (f.chargeFrames / skill.charge.maxFrames) * 0.9;
              spawned.damage *= bonus;
              spawned.radius *= 1 + (bonus - 1) * 0.75;
              spawned.knockbackBase *= 1 + (bonus - 1) * 0.6;
            }
            state.events.push({
              type: 'projectile_spawn',
              x: f.x + pd.offsetX * f.facing,
              y: f.y + pd.offsetY,
              color: pd.color,
            });
          }
        }

        // Hit-confirm cancel: authored cancelWindow, else a derived window
        // into the recommended combo route, so every fighter can chain.
        // Presses are buffered in skillQueue during the move, so an early
        // press fires the moment the window opens (input buffer).
        const cw = skill.cancelWindow ?? {
          start: Math.max(10, Math.floor(skill.totalFrames * 0.45)),
          end: skill.totalFrames,
          into: recommendedNext(f.characterId, skill.id),
        };
        if (cw.into.length > 0 && f.skillQueue.length > 0
          && f.stateFrame >= cw.start
          && f.stateFrame <= cw.end
          && (f.moveHasHitIds.length > 0 || f.spawnedProjIndices.length > 0)) {
          const seq = f.skillQueue.join('') as SkillSequenceId;
          const isPrefix = cw.into.some((id) => id.startsWith(seq) && id !== seq);
          if (!isPrefix && cw.into.includes(seq)) {
            const next = def.skills[seq];
            if (next && (f.skillCooldowns[next.id] ?? 0) <= 0) {
              executeSkill(state, f, next);
              f.prevInput = { ...input };
              continue;
            }
          }
        }

        // Anti-stuck (li: barrier ate the button and froze in place):
        // recovery can always be cancelled by movement/dash/jump, and no
        // skill may lock a fighter past its totalFrames.
        const recoveryStart = Math.max(cw.start, Math.floor(skill.totalFrames * 0.62));
        if (f.stateFrame >= recoveryStart
          && (input.moveX !== 0 || input.dash || (input.jump && !f.prevInput.jump))) {
          f.state = f.grounded ? 'idle' : 'fall';
          f.stateFrame = 0;
          f.activeSkillId = null;
          f.chargeFrames = 0;
          f.skillQueue = []; // buffer was for the cancel window only
          f.skillQueueTimer = 0;
        }

        if (f.stateFrame >= skill.totalFrames) {
          // Batch 33: an air dash/lunge hands back one jump + a soft float
          // so using it offstage is a recovery tool, not a death sentence.
          if (!f.grounded && skill.lunges.some((lg) => Math.abs(lg.vx) >= 10)) {
            f.jumpsRemaining = Math.max(f.jumpsRemaining, 1);
            f.vy = Math.max(f.vy, -5);
          }
          f.state = f.grounded ? 'idle' : 'fall';
          f.stateFrame = 0;
          f.activeSkillId = null;
          f.skillQueue = []; // buffered press expires with the move
          f.skillQueueTimer = 0;
        }
      }
    } else if (f.state === 'shield') {
      f.shieldHp = Math.max(0, f.shieldHp - SHIELD_DRAIN_PER_SEC * FIXED_DT);
      if (input.dash && !f.prevInput.dash) {
        startDodge(state, f, input.moveX);
      } else if (!input.shield || f.shieldHp <= 0) {
        f.state = 'idle';
        f.stateFrame = 0;
      } else {
        const readySkill = resolveReadySkill(f);
        if (readySkill) executeSkill(state, f, readySkill);
      }
    } else if (canAct) {
      if (input.dash && !f.prevInput.dash) {
        startDodge(state, f, input.moveX);
      } else if (input.shield && f.grounded && f.shieldHp > 10) {
        f.state = 'shield';
        f.stateFrame = 0;
        f.vx *= 0.12;
        state.events.push({ type: 'shield_up', x: f.x, y: f.y + 1.1 });
      } else {
        const readySkill = f.landBounceFrames > 4 ? null : resolveReadySkill(f);
        if (readySkill) {
          executeSkill(state, f, readySkill);
        } else {
          // Movement & Jump
          const jumpPressed = input.jump && !f.prevInput.jump;
          if (jumpPressed && f.jumpsRemaining > 0) {
            const doubleJ = !f.grounded;
            f.vy = doubleJ ? def.stats.doubleJumpForce : def.stats.jumpForce;
            f.grounded = false;
            f.onPassThrough = false;
            f.jumpsRemaining--;
            f.state = 'jump';
            f.stateFrame = 0;
            state.events.push({ type: 'jump', x: f.x, y: f.y, doubleJump: doubleJ });
          }

          if (input.moveX !== 0) {
            const reversing = Math.sign(f.vx) !== 0 && Math.sign(f.vx) !== input.moveX && Math.abs(f.vx) > 3;
            if (reversing && f.grounded && Math.abs(f.vx) > 7.5) {
              state.events.push({ type: 'skid', x: f.x, y: f.y + 0.12, dir: input.moveX });
            }
            f.facing = input.moveX;
            // Smash two-stage ground speed: light tilt walks, full tilt
            // (dash flag) runs. Fresh full-tilt press gets the initial
            // dash burst, then eases into run speed.
            if (f.grounded && input.run && f.prevInput.moveX !== input.moveX && Math.abs(f.vx) < def.stats.walkSpeed) {
              f.vx = input.moveX * Math.max(Math.abs(f.vx), DASH_BURST);
              state.events.push({ type: 'skid', x: f.x, y: f.y + 0.12, dir: input.moveX });
            }
            const groundSpd = input.run ? def.stats.runSpeed : Math.max(def.stats.walkSpeed, def.stats.runSpeed * 0.62);
            const targetSpd = (f.grounded ? groundSpd : def.stats.airSpeed) * spdBuff;
            const baseAccel = f.grounded
              ? reversing ? GROUND_TURN_ACCEL : GROUND_ACCEL
              : reversing ? AIR_TURN_ACCEL : AIR_ACCEL;
            // Ease-out curve: strong first step, gentler near top speed,
            // so movement reads as acceleration, not displacement.
            const accel = baseAccel * (1 - 0.45 * Math.min(1, Math.abs(f.vx) / Math.max(1, targetSpd)));
            const targetVx = input.moveX * targetSpd;
            // Preserve run momentum into the air (Smash): steering the same
            // way never brakes you down to airSpeed, only drag bleeds it.
            const preserving = !f.grounded && Math.sign(f.vx) === input.moveX && Math.abs(f.vx) > targetSpd;
            if (!preserving) {
              if (f.vx < targetVx) f.vx = Math.min(targetVx, f.vx + accel * FIXED_DT);
              else if (f.vx > targetVx) f.vx = Math.max(targetVx, f.vx - accel * FIXED_DT);
            }

            if (f.grounded && f.state !== 'attack') {
              f.state = Math.abs(f.vx) > def.stats.walkSpeed * 0.9 ? 'run' : 'walk';
            }
          } else if (f.grounded && f.state !== 'attack') {
            f.state = 'idle';
          }

          if (f.grounded && f.onPassThrough && input.moveY < 0 && !f.prevInput.moveY) {
            f.dropThroughFrames = 14;
            f.grounded = false;
            f.onPassThrough = false;
            f.y -= 0.08;
            f.vy = -3.5;
          }
          if (!f.grounded && f.vy < 0 && input.moveY < 0) {
            f.vy = Math.min(f.vy, -def.stats.fastFallSpeed * FAST_FALL_MULT);
          }
        }
      }
    }

    // Physics integration
    const prevY = f.y;
    const isGravityAffected = !(f.state === 'respawn' && f.stateFrame < 25);
    if (isGravityAffected) {
      // Variable gravity = Smash jump feel: held rise floats, released
      // rise cuts short (short hop), apex hangs, descent snaps down.
      // Launch/hitstun keeps near-normal gravity so KO arcs stay readable.
      let gravMult = 1;
      if (f.state === 'jump' || f.state === 'fall') {
        if (f.vy > 3) gravMult = input.jump ? JUMP_HELD_GRAVITY : JUMP_CUT_GRAVITY;
        else if (f.vy > -3) gravMult = APEX_GRAVITY;
        else gravMult = FALL_GRAVITY;
      } else if (f.state === 'hitstun') {
        gravMult = 0.92;
      }
      f.vy += GRAVITY * def.stats.gravityScale * gravMult * FIXED_DT;
    }

    if (f.grounded) {
      if (f.state !== 'run' && f.state !== 'walk' && f.state !== 'dodge' && f.state !== 'attack') {
        const drop = GROUND_FRICTION * FIXED_DT;
        if (Math.abs(f.vx) <= drop) f.vx = 0;
        else f.vx -= Math.sign(f.vx) * drop;
      } else if (f.state === 'attack') {
        const drop = GROUND_FRICTION * 0.6 * FIXED_DT; // batch 33 dash braking (was 0.2: ice-skate offstage)
        if (Math.abs(f.vx) <= drop) f.vx = 0;
        else f.vx -= Math.sign(f.vx) * drop;
      }
    } else {
      const drag = (f.state === 'hitstun' ? HITSTUN_DRAG : f.state === 'attack' ? 16 : AIR_DRAG) * FIXED_DT; // batch 33 air-lunge braking
      if (Math.abs(f.vx) <= drag) f.vx = 0;
      else f.vx -= Math.sign(f.vx) * drag;
    }

    // Batch 33 ledge brake: a grounded attack slide stops at the main
    // platform edge instead of carrying you off (running off on purpose
    // in idle/run state still works).
    if (f.grounded && f.state === 'attack' && !f.onPassThrough) {
      const ledge = stage.mainWidth * 0.5 + 0.25;
      if (f.x > ledge - 1.0 && f.vx > 0) f.vx = Math.min(f.vx, Math.max(0, (ledge - f.x) * 8));
      else if (f.x < -ledge + 1.0 && f.vx < 0) f.vx = Math.max(f.vx, Math.min(0, (-ledge - f.x) * 8));
    }

    f.x += f.vx * FIXED_DT;
    f.y += f.vy * FIXED_DT;

    // Platform collisions
    let landed = false;
    let onPass = false;
    const halfMain = stage.mainWidth * 0.5;
    if (f.vy <= 0 && Math.abs(f.x) <= halfMain + 0.35) {
      if (prevY >= stage.mainGroundY - 0.15 && f.y <= stage.mainGroundY) {
        f.y = stage.mainGroundY;
        landed = true;
      }
    }
    if (!landed && f.vy <= 0 && f.dropThroughFrames <= 0) {
      for (const plat of stage.platforms) {
        if (Math.abs(f.x - plat.x) <= plat.width * 0.5 + 0.3) {
          if (prevY >= plat.y - 0.18 && f.y <= plat.y) {
            f.y = plat.y;
            landed = true;
            onPass = plat.passThrough;
            break;
          }
        }
      }
    }

    if (landed) {
      if (!f.grounded && Math.abs(f.vy) > 6) {
        // Landing lag scales with fall speed (4-10f); skills buffer through
        // it (see landBounceFrames gate above), movement stays free.
        f.landBounceFrames = Math.min(10, 4 + Math.floor(Math.abs(f.vy) / 4));
        state.events.push({ type: 'land', x: f.x, y: f.y, speed: Math.abs(f.vy) });
      }
      f.vy = 0;
      f.grounded = true;
      f.onPassThrough = onPass;
      f.jumpsRemaining = def.stats.maxJumps;
      if (f.state === 'jump' || f.state === 'fall' || f.state === 'respawn') {
        f.state = 'idle';
        f.stateFrame = 0;
      }
    } else {
      f.grounded = false;
      if (f.state === 'idle' || f.state === 'walk' || f.state === 'run') {
        f.state = f.vy > 0 ? 'jump' : 'fall';
      }
    }

    // Blast zone KO check
    const bz = stage.blastZones;
    if (f.x < bz.left || f.x > bz.right || f.y > bz.top || f.y < bz.bottom) {
      handleKO(state, f, stage, config);
    }

    f.prevInput = { ...input };
  }

  // Soft body separation so fighters don't stack identically
  for (let i = 0; i < 4; i++) {
    const a = state.fighters[i];
    if (!a.active || a.state === 'ko' || a.state === 'dodge') continue;
    for (let j = i + 1; j < 4; j++) {
      const b = state.fighters[j];
      if (!b.active || b.state === 'ko' || b.state === 'dodge') continue;
      if (Math.abs(a.y - b.y) > 1.8) continue;
      const dx = b.x - a.x;
      const minDist = 1.05;
      if (Math.abs(dx) < minDist) {
        const push = (minDist - Math.abs(dx)) * 0.5;
        const dir = dx >= 0 ? 1 : -1;
        a.x -= dir * push * 0.4;
        b.x += dir * push * 0.4;
      }
    }
  }

  // Item physics & auto-pickup
  const aliveItems = [];
  for (const it of state.items) {
    it.lifeFrames--;
    if (it.lifeFrames <= 0) continue;
    if (!it.grounded) {
      it.vy += GRAVITY * 0.55 * FIXED_DT;
      const prevY = it.y;
      it.y += it.vy * FIXED_DT;
      if (it.vy <= 0 && Math.abs(it.x) <= stage.mainWidth * 0.5 && prevY >= stage.mainGroundY - 0.1 && it.y <= stage.mainGroundY) {
        it.y = stage.mainGroundY;
        it.vy = 0;
        it.grounded = true;
      }
    }
    let picked = false;
    for (const f of state.fighters) {
      if (!f.active || f.state === 'ko' || f.heldItem) continue;
      const dist = Math.hypot(f.x - it.x, f.y + 1.0 - (it.y + 0.6));
      if (dist <= ITEM_RADIUS + 0.95) {
        if (it.type === 'heal' || it.type === 'power' || it.type === 'speed') {
          f.heldItem = it.type;
          useHeldItem(state, f);
        } else {
          f.heldItem = it.type;
          state.events.push({ type: 'item_pickup', x: it.x, y: it.y + 0.6, itemType: it.type });
        }
        picked = true;
        break;
      }
    }
    if (!picked) aliveItems.push(it);
  }
  state.items = aliveItems;

  // Hitbox vs Hurtbox detection (all active independent skills)
  for (const atk of state.fighters) {
    if (!atk.active || atk.state !== 'attack' || !atk.activeSkillId) continue;
    const def = getCharacter(atk.characterId);
    const skill = def.skills[atk.activeSkillId];
    if (!skill) continue;

    for (const h of skill.hitboxes) {
      if (atk.stateFrame < h.activeStart || atk.stateFrame > h.activeEnd) continue;
      const hx = atk.x + h.offsetX * atk.facing * def.rig.bodyScale;
      const hy = atk.y + h.offsetY * def.rig.bodyScale;
      const hr = h.radius * def.rig.bodyScale;

      for (const vic of state.fighters) {
        if (!vic.active || vic.slot === atk.slot || vic.state === 'ko') continue;
        const hitKey = `${h.id}_${vic.slot}`;
        if (atk.moveHasHitIds.includes(hitKey)) continue;

        const vDef = getCharacter(vic.characterId);
        const vcx = vic.x;
        const vcy = vic.y + vDef.stats.hurtboxHeight * 0.5;
        const vHalfW = vDef.stats.hurtboxWidth * 0.5;
        const vHalfH = vDef.stats.hurtboxHeight * 0.5;

        const closestX = Math.max(vcx - vHalfW, Math.min(hx, vcx + vHalfW));
        const closestY = Math.max(vcy - vHalfH, Math.min(hy, vcy + vHalfH));
        const dist = Math.hypot(hx - closestX, hy - closestY);
        const targetRadius = vic.state === 'shield' ? SHIELD_RADIUS : 0;

        if (dist <= hr + targetRadius) {
          atk.moveHasHitIds.push(hitKey);
          const dirX: 1 | -1 = vic.x >= atk.x ? 1 : -1;
          applyHit(state, atk, vic, h, dirX, closestX, closestY, config);
        }
      }
    }
  }

  // Projectiles & bombs
  const aliveProj = [];
  for (const p of state.projectiles) {
    const keepMoving = stepProjectileMotion(p, stage, state.events);
    let exploded = false;
    let hitTarget = false;

    if (p.isBomb && p.y <= stage.mainGroundY + 0.3 && Math.abs(p.x) <= stage.mainWidth * 0.5) {
      exploded = true;
    }

    // Projectile guard (Aooni barrier reflect / orbit-egg block)
    if (!exploded && !p.isBomb) {
      for (const guard of state.fighters) {
        if (!guard.active || guard.slot === p.ownerSlot || guard.state !== 'attack' || !guard.activeSkillId) continue;
        if (areTeammates(state, state.fighters[p.ownerSlot], guard)) continue;
        const gSkill = getCharacter(guard.characterId).skills[guard.activeSkillId];
        const pg = gSkill?.projectileGuard;
        if (!pg || guard.stateFrame < pg.frames[0] || guard.stateFrame > pg.frames[1]) continue;
        if (Math.hypot(p.x - guard.x, p.y - (guard.y + 1.1)) > pg.radius + p.radius) continue;
        if (pg.mode === 'reflect') {
          p.ownerSlot = guard.slot; p.team = guard.team;
          p.vx = -p.vx * 1.18; p.vy = Math.abs(p.vy) * 0.6 + 2;
          p.lastHitSlot = undefined;
          p.lifeFrames = Math.max(p.lifeFrames, 55);
        } else {
          hitTarget = true; // orbit eggs eat the projectile
        }
        state.events.push({ type: 'projectile_bounce', projId: p.id, x: p.x, y: p.y, color: '#2dd4bf', bounceIndex: 1, visualVariant: p.visualVariant });
        break;
      }
    }

    if (!exploded && !hitTarget) {
      for (const vic of state.fighters) {
        if (!vic.active || vic.slot === p.ownerSlot || vic.state === 'ko') continue;
        if ((p.visualVariant === 'aooni_egg' || p.pierce) && vic.slot === p.lastHitSlot) continue;
        if (areTeammates(state, state.fighters[p.ownerSlot], vic)) continue;
        const vDef = getCharacter(vic.characterId);
        const vicMidY = vic.y + vDef.stats.hurtboxHeight * 0.5;
        const dist = Math.hypot(p.x - vic.x, p.y - vicMidY);
        if (dist <= p.radius + vDef.stats.hurtboxWidth * 0.52) {
          if (p.isBomb) {
            exploded = true;
          } else {
            applyHit(
              state,
              state.fighters[p.ownerSlot],
              vic,
              {
                id: `proj_${p.id}`,
                damage: p.damage,
                knockbackBase: p.knockbackBase,
                knockbackScaling: p.knockbackScaling,
                angleDeg: p.angleDeg,
                hitstun: p.hitstun,
                hitstop: p.hitstop,
                shieldDamage: p.damage * 1.1,
                fxColor: p.color,
                impact: 'medium',
                effect: p.effect,
                skillId: p.sourceSkillId ?? null,
              },
              p.vx >= 0 ? 1 : -1,
              p.x,
              p.y,
              config
            );
            // Aooni egg (218FS eggBounce): bounces off the victim and keeps
            // hunting (3 bounces, sticky slow via hitstun) instead of dying.
            if (p.visualVariant === 'aooni_egg' && (p.bouncesRemaining ?? 0) > 0) {
              p.bouncesRemaining = (p.bouncesRemaining ?? 0) - 1;
              p.bounceCount = (p.bounceCount ?? 0) + 1;
              p.lastHitSlot = vic.slot;
              p.vx = -p.vx * 0.68;
              p.vy = 7.8;
              p.y = vicMidY + 0.6;
              state.events.push({
                type: 'projectile_bounce', projId: p.id, x: p.x, y: p.y,
                color: p.color, bounceIndex: p.bounceCount, visualVariant: p.visualVariant,
              });
            } else if (p.pierce && vic.slot !== p.lastHitSlot) {
              p.lastHitSlot = vic.slot; // piercing bolt flies through
            } else if (!p.pierce) {
              hitTarget = true;
            }
            if (p.visualVariant && hitTarget) {
              state.events.push({
                type: 'projectile_expire',
                projId: p.id,
                x: p.x,
                y: p.y,
                color: p.color,
                visualVariant: p.visualVariant,
                hitTarget: true,
                targetX: vic.x,
                targetY: vicMidY,
              });
            }
          }
          break;
        }
      }
    }

    if (exploded) {
      state.events.push({ type: 'explosion', x: p.x, y: p.y, color: '#ff5722' });
      state.screenShake = Math.max(state.screenShake, 0.85);
      for (const vic of state.fighters) {
        if (!vic.active || vic.state === 'ko') continue;
        const dist = Math.hypot(p.x - vic.x, p.y - (vic.y + 1.0));
        if (dist <= 4.6) {
          applyHit(
            state,
            state.fighters[p.ownerSlot],
            vic,
            {
              id: `bomb_${p.id}_${vic.slot}`,
              damage: p.damage,
              knockbackBase: p.knockbackBase,
              knockbackScaling: p.knockbackScaling,
              angleDeg: p.angleDeg,
              hitstun: p.hitstun,
              hitstop: p.hitstop,
              shieldDamage: 32,
              fxColor: '#ff5722',
              impact: 'super',
            },
            vic.x >= p.x ? 1 : -1,
            vic.x,
            vic.y + 1.0,
            config
          );
        }
      }
      continue;
    }

    if (!hitTarget && keepMoving) {
      aliveProj.push(p);
    }
  }
  state.projectiles = aliveProj;
}
