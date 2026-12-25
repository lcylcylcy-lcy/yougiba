import { getCharacter } from '../characters/registry';
import { getStage } from '../stages/registry';
import { nextRandom } from './rules';
import { EMPTY_INPUT, FighterSnapshot, FrameInput, GameStateSnapshot } from './types';

/**
 * CPU opponent, Smash-style levels 1-9. Level changes *how well* it plays,
 * not its stats: reaction interval, DI quality, recovery discipline,
 * combo-chain rate, edgeguarding, item awareness and target selection.
 * Deterministic: randomness comes from state.rngState only.
 */
export interface AiProfile {
  reactionFrames: number;
  aggro: number;
  chainRate: number;
  diSkill: number;
  edgeguard: boolean;
  itemAware: boolean;
  finisherInstinct: number;
}

export function aiProfile(level: number): AiProfile {
  const lvl = Math.max(1, Math.min(9, Math.round(level)));
  const t = (lvl - 1) / 8;
  return {
    reactionFrames: Math.round(16 - t * 13),
    aggro: 0.3 + t * 0.85,
    chainRate: 0.25 + t * 0.7,
    diSkill: 0.25 + t * 0.75,
    edgeguard: lvl >= 6,
    itemAware: lvl >= 4,
    finisherInstinct: t * 0.06,
  };
}

function isEnemy(state: GameStateSnapshot, me: FighterSnapshot, f: FighterSnapshot): boolean {
  if (!f.active || f.slot === me.slot || f.state === 'ko') return false;
  if (state.mode === 'team' && me.team !== 'none' && f.team === me.team) return false;
  return true;
}

export function computeAIInput(
  state: GameStateSnapshot,
  slot: 0 | 1 | 2 | 3,
  aiLevel: number
): FrameInput {
  const me = state.fighters[slot];
  if (aiLevel <= 0) return { ...EMPTY_INPUT }; // LV0 = practice dummy, never moves
  if (!me.active || me.state === 'ko') return { ...EMPTY_INPUT };
  if (state.phase !== 'fighting' && state.phase !== 'attract') return { ...EMPTY_INPUT };

  const stage = getStage(state.stageId);
  const def = getCharacter(me.characterId);
  const prof = aiProfile(aiLevel);
  const input: FrameInput = { ...EMPTY_INPUT };
  const half = stage.mainWidth * 0.5;

  const r = nextRandom(state.rngState + state.frame * 29 + slot * 131);
  const roll = r.value;
  state.rngState = r.nextState;
  const r2 = nextRandom(state.rngState + slot * 17);
  const roll2 = r2.value;
  state.rngState = r2.nextState;

  // Launched: DI toward the stage (better CPUs DI harder)
  if (me.state === 'hitstun') {
    if (roll < prof.diSkill) {
      input.moveX = me.x > 0 ? -1 : 1;
      if (Math.abs(me.vx) > Math.abs(me.vy)) input.moveY = 1;
    }
    return input;
  }

  // Off-stage recovery: drift in, save double jump until falling below
  // ledge height, skill-2 last resort only when out of jumps.
  const offStage = Math.abs(me.x) > half - 0.6 || me.y < stage.mainGroundY - 0.5;
  if (offStage && !me.grounded) {
    input.moveX = me.x > 0 ? -1 : 1;
    const belowLedge = me.y < stage.mainGroundY + 0.4;
    if (belowLedge && me.vy < 0.5) {
      if (me.jumpsRemaining > 0) {
        if (me.vy < -1.2 || me.y < stage.mainGroundY - 1.6) input.jump = true;
      } else if (me.vy < -2.2 && def.skillsReady) {
        input.skill2 = true;
      }
    }
    return input;
  }

  // Target selection: nearest, biased to finish high-% opponents
  let target: FighterSnapshot | null = null;
  let bestScore = Infinity;
  for (const f of state.fighters) {
    if (!isEnemy(state, me, f)) continue;
    const d = Math.hypot(f.x - me.x, f.y - me.y);
    const score = d - f.damagePercent * prof.finisherInstinct - (f.stocks === 1 ? prof.finisherInstinct * 15 : 0);
    if (score < bestScore) {
      bestScore = score;
      target = f;
    }
  }
  if (!target) return input;

  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const absX = Math.abs(dx);
  const dist = Math.hypot(dx, dy);
  const decisionFrame = (state.frame + slot * 7) % prof.reactionFrames === 0;

  // Edgeguard: foe recovering off-stage -> meet them at the ledge
  if (
    prof.edgeguard &&
    me.grounded &&
    Math.abs(target.x) > half - 0.5 &&
    target.y < stage.mainGroundY + 2.5 &&
    target.state !== 'respawn'
  ) {
    const ledgeX = Math.sign(target.x) * (half - 1.2);
    if (Math.abs(me.x - ledgeX) > 0.8) {
      input.moveX = me.x < ledgeX ? 1 : -1;
    } else if (decisionFrame && absX < 4.2 && roll < 0.5 * prof.aggro) {
      input.skill3 = true;
    }
    return input;
  }

  // Item awareness: detour to a grounded item when no foe is close
  if (prof.itemAware && !me.heldItem && dist > 5) {
    const item = state.items.find((it) => it.grounded && Math.abs(it.x) < half - 0.5);
    if (item) {
      if (Math.abs(item.x - me.x) > 0.5) input.moveX = item.x > me.x ? 1 : -1;
      if (item.y > me.y + 1.6 && me.jumpsRemaining > 0 && roll < 0.2) input.jump = true;
      return input;
    }
  }

  // Held bomb: throw when foe is in blast range, not randomly
  if (me.heldItem === 'bomb' && dist < 7 && decisionFrame && roll < 0.65) {
    input.moveX = dx > 0 ? 1 : -1;
    input.item = true;
    return input;
  }

  // Combo chaining: varied next key (permutations, not always 1-2-3)
  if (me.skillQueue.length > 0 && me.skillQueue.length < 3 && def.skillsReady) {
    if (me.stateFrame % 5 === 0 && roll < prof.chainRate) {
      const remaining = (['1', '2', '3'] as const).filter((k) => !me.skillQueue.includes(k));
      const pick = remaining[Math.min(remaining.length - 1, Math.floor(roll2 * remaining.length))];
      if (pick === '1') input.skill1 = true;
      else if (pick === '2') input.skill2 = true;
      else input.skill3 = true;
      return input;
    }
    input.moveX = absX > 2.6 ? (dx > 0 ? 1 : -1) : 0;
    return input;
  }

  // Defense: react to attacking foe or incoming projectile
  const incomingProj = state.projectiles.some(
    (p) =>
      p.ownerSlot !== slot &&
      !(state.mode === 'team' && me.team !== 'none' && p.team === me.team) &&
      Math.sign(p.vx) === Math.sign(me.x - p.x) &&
      Math.abs(p.x - me.x) < 3.2 &&
      Math.abs(p.y - (me.y + 1)) < 1.6
  );
  if (decisionFrame && me.grounded && ((target.state === 'attack' && absX < 3.4) || incomingProj)) {
    if (roll < 0.16 * prof.aggro + (incomingProj ? 0.25 * prof.aggro : 0)) {
      if (roll2 < 0.3) {
        input.dash = true;
        input.moveX = dx > 0 ? -1 : 1;
      } else {
        input.shield = true;
      }
      return input;
    }
  }

  // Movement & spacing; high-% CPUs keep distance
  const cautious = me.damagePercent > 110 && aiLevel >= 5;
  const desiredRange = cautious ? 3.4 : 1.9;
  if (absX > desiredRange + 1.6) {
    input.moveX = dx > 0 ? 1 : -1;
    input.run = absX > desiredRange + 3;
    if (decisionFrame && roll < 0.05 * prof.aggro && me.grounded) input.jump = true;
  } else if (absX > desiredRange) {
    input.moveX = dx > 0 ? 1 : -1;
  } else if (cautious && absX < 1.6) {
    input.moveX = dx > 0 ? -1 : 1;
  }
  if (dy > 2.2 && me.jumpsRemaining > 0 && decisionFrame && roll < 0.12 * prof.aggro) {
    input.jump = true;
  }
  if (me.grounded && me.onPassThrough && dy < -2.4 && absX < 2 && roll < 0.3) {
    input.moveY = -1;
  }

  // Attack selection on decision frames only (reaction time)
  const canAttack = ['idle', 'walk', 'run', 'jump', 'fall'].includes(me.state);
  if (canAttack && decisionFrame) {
    if (absX < 3.2 && Math.abs(dy) < 2.6 && roll < 0.55 * prof.aggro) {
      const heavyBias = target.damagePercent > 90 ? 0.18 : 0;
      if (roll2 < 0.3 + heavyBias) input.skill3 = true;
      else if (roll2 < 0.62) input.skill2 = true;
      else input.skill1 = true;
    } else if (absX >= 3.2 && absX < 9.5 && Math.abs(dy) < 2.4 && roll < 0.3 * prof.aggro) {
      input.skill1 = true;
    } else if (!me.grounded && dy < -1 && absX < 2.4 && roll < 0.4 * prof.aggro) {
      input.skill2 = true;
    }
  }

  return input;
}
