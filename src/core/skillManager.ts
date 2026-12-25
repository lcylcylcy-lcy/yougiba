/**
 * Pure deterministic 3-Skill Sequence Recognizer.
 *
 * Collects unique button presses from [1], [2], [3] inside a short commit window
 * and maps the exact ORDER directly to a standalone IndependentSkillDef ID:
 *   Singles: '1', '2', '3'
 *   Doubles: '12', '21', '13', '31', '23', '32'
 *   Triples: '123', '132', '213', '231', '312', '321'
 *
 * Triple combinations execute IMMEDIATELY on the 3rd distinct press.
 * Duplicate keys are ignored in the current sequence per spec.
 */

import { getCharacter } from '../characters/registry';
import { IndependentSkillDef, SkillSequenceId, SkillSlotKey } from './skillTypes';
import { FighterSnapshot, FrameInput } from './types';

export const SKILL_WINDOW_FRAMES = 22; // sequence window in neutral
export const BUFFER_WINDOW_FRAMES = 40; // input buffer while attacking: early press waits for cancel window

export function collectSkillPresses(
  f: FighterSnapshot,
  input: FrameInput
): void {
  const fresh: SkillSlotKey[] = [];
  if (input.skill1 && !f.prevInput.skill1) fresh.push('1');
  if (input.skill2 && !f.prevInput.skill2) fresh.push('2');
  if (input.skill3 && !f.prevInput.skill3) fresh.push('3');

  if (fresh.length === 0) return;

  for (const key of fresh) {
    // Reject duplicates in current permutation sequence
    if (f.skillQueue.includes(key)) continue;
    if (f.skillQueue.length < 3) {
      f.skillQueue.push(key);
      f.skillQueueTimer = f.state === 'attack' ? BUFFER_WINDOW_FRAMES : SKILL_WINDOW_FRAMES;
    }
  }
}

export function resolveReadySkill(
  f: FighterSnapshot
): IndependentSkillDef | null {
  if (f.skillQueue.length === 0) return null;

  const def = getCharacter(f.characterId);
  const seq = f.skillQueue.join('') as SkillSequenceId;

  // If the fighter doesn't yet have multi-key skills authored (e.g. Phases 3-5),
  // commit cleanly on the first single key instead of stalling!
  const hasAnyCombo = Boolean(def.skills['12'] || def.skills['21'] || def.skills['123']);
  const shouldCommitNow =
    f.skillQueue.length === 3 ||
    !hasAnyCombo ||
    f.skillQueueTimer <= 0;

  if (!shouldCommitNow) return null;

  // Clear queue and resolve exact independent skill ID
  f.skillQueue = [];
  f.skillQueueTimer = 0;

  const candidate = def.skills[seq];
  if (candidate && (f.skillCooldowns[candidate.id] ?? 0) <= 0) {
    return candidate;
  }

  // Fallback gracefully to the last key's single skill if combo is on cooldown
  const fallbackKey = seq[seq.length - 1] as SkillSequenceId;
  const fallback = def.skills[fallbackKey];
  if (fallback && (f.skillCooldowns[fallback.id] ?? 0) <= 0) {
    return fallback;
  }

  return null;
}

export function tickSkillCooldowns(f: FighterSnapshot): void {
  if (f.skillQueueTimer > 0) {
    f.skillQueueTimer--;
  }
  for (const key of Object.keys(f.skillCooldowns) as SkillSequenceId[]) {
    const val = f.skillCooldowns[key] ?? 0;
    if (val > 1) f.skillCooldowns[key] = val - 1;
    else delete f.skillCooldowns[key];
  }
}
