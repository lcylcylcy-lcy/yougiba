import { getCharacter } from '../characters/registry';
import { getStage } from '../stages/registry';
import { nextRandom } from './rules';
import { EMPTY_INPUT, FrameInput, GameStateSnapshot } from './types';

/**
 * Multi-fighter AI opponent (CP Level 1 - 9) adapted for the 1/2/3 Skill System.
 * Pikachu AI will even execute double/triple permutation sequences (e.g. 12, 23, 123)!
 */
export function computeAIInput(
  state: GameStateSnapshot,
  slot: 0 | 1 | 2 | 3,
  aiLevel: number
): FrameInput {
  const me = state.fighters[slot];
  if (!me.active || me.state === 'ko') return { ...EMPTY_INPUT };
  if (state.phase !== 'fighting' && state.phase !== 'attract') return { ...EMPTY_INPUT };

  const stage = getStage(state.stageId);
  const def = getCharacter(me.characterId);
  const input: FrameInput = { ...EMPTY_INPUT };

  const lvl = Math.max(1, Math.min(9, aiLevel));
  const aggro = 0.24 + (lvl / 9) * 0.7;

  const r = nextRandom(state.rngState + state.frame * 29 + slot * 131);
  const roll = r.value;
  state.rngState = r.nextState;

  // 1. Off-stage recovery
  const half = stage.mainWidth * 0.5;
  if (Math.abs(me.x) > half - 1.0 || me.y < -1.0) {
    input.moveX = me.x > 0 ? -1 : 1;
    if (me.y < 1.5 && me.vy < 1.8) {
      if (me.jumpsRemaining > 0 && me.stateFrame % 8 === 0) input.jump = true;
      else if (me.jumpsRemaining === 0 && me.vy < -1.8) {
        input.skill2 = true;
      }
    }
    return input;
  }

  // 2. Throw bomb if holding
  if (me.heldItem === 'bomb' && roll < 0.08) {
    input.item = true;
  }

  // 3. Find closest enemy
  let target = null;
  let bestDist = Infinity;
  for (const f of state.fighters) {
    if (!f.active || f.slot === slot || f.state === 'ko') continue;
    if (state.mode === 'team' && me.team !== 'none' && f.team === me.team) continue;
    const d = Math.hypot(f.x - me.x, f.y - me.y);
    if (d < bestDist) {
      bestDist = d;
      target = f;
    }
  }
  if (!target) return input;

  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const absX = Math.abs(dx);

  // If currently queueing a combo sequence, chain next key cleanly!
  if (me.skillQueue.length > 0 && me.skillQueue.length < 3 && def.skillsReady) {
    if (me.stateFrame % 6 === 0 && roll < 0.62) {
      if (!me.skillQueue.includes('1')) input.skill1 = true;
      else if (!me.skillQueue.includes('2')) input.skill2 = true;
      else if (!me.skillQueue.includes('3')) input.skill3 = true;
      return input;
    }
  }

  // Movement & spacing
  if (absX > 3.6) {
    input.moveX = dx > 0 ? 1 : -1;
    if (roll < 0.025 * aggro && me.grounded) input.jump = true;
  } else if (absX > 1.8) {
    input.moveX = dx > 0 ? 1 : -1;
  }

  if (dy > 2.2 && me.jumpsRemaining > 0 && roll < 0.07) {
    input.jump = true;
  }

  // Shield / Dodge reaction
  if (target.state === 'attack' && absX < 3.4 && roll < 0.14 * aggro) {
    if (roll < 0.05) input.dash = true;
    else input.shield = true;
    return input;
  }

  // Attack selection using 1/2/3 keys
  if (me.state === 'idle' || me.state === 'walk' || me.state === 'run' || me.state === 'jump' || me.state === 'fall') {
    if (absX < 3.2 && Math.abs(dy) < 2.6 && roll < 0.095 * aggro) {
      if (roll < 0.032) input.skill3 = true;
      else if (roll < 0.068) input.skill2 = true;
      else input.skill1 = true;
    } else if (absX >= 3.2 && absX < 9.5 && Math.abs(dy) < 2.4 && roll < 0.038 * aggro) {
      input.skill1 = true;
    }
  }

  return input;
}
