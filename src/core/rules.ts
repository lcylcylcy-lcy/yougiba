import { ItemFrequency } from './types';

export const FIXED_DT = 1 / 60;
export const GRAVITY = -36;
export const GROUND_FRICTION = 52;
export const AIR_DRAG = 13;
export const HITSTUN_DRAG = 5.2;

export const INPUT_BUFFER_FRAMES = 9;
export const SHIELD_DRAIN_PER_SEC = 22;
export const SHIELD_REGEN_PER_SEC = 18;
export const SHIELD_RADIUS = 1.48;
export const DODGE_FRAMES = 18;
export const DODGE_INVULN: [number, number] = [2, 13];
export const DODGE_SPEED = 17.5;
export const GUARD_BREAK_FRAMES = 95;
export const RESPAWN_INVULN_FRAMES = 120;
export const COMBO_RESET_FRAMES = 58;
export const LAST_ATTACKER_MEMORY = 240; // 4 seconds credit for KO

export const INTRO_FRAMES = 108; // 1.8s countdown
export const KO_SLOW_FRAMES = 84; // 1.4s dramatic GAME! freeze
export const SUPER_CUTSCENE_FRAMES = 28; // brief dramatic zoom cue

/**
 * Hitstop feel (batch 30, li phone retest: "every launch pauses, feels laggy").
 * Skill data carries authored hitstop 2–13 frames, and the sim freezes the
 * WHOLE match for that long on every hit — at 60Hz a heavy hit was a
 * 100–217ms full stop, several times a second in a 4P brawl, which reads as
 * stutter rather than impact. Authored values stay untouched (incl. the
 * accepted Pikachu 1/13); the sim maps them down centrally instead:
 * light/medium launches (raw ≤5) freeze 0 frames, heavy (6–9) 1 frame,
 * super (≥10) 2 frames. Only a KO keeps a small deliberate pause.
 */
export function effectiveHitstopFrames(authoredHitstop: number): number {
  if (authoredHitstop >= 10) return 2;
  if (authoredHitstop >= 6) return 1;
  return 0;
}
export const KO_HITSTOP_FRAMES = 4; // small KO punctuation (~67ms), kept on purpose
export const SUPER_CAST_HITSTOP_FRAMES = 2; // triple-skill cast cue (was 8)

export const ITEM_RADIUS = 0.72;
export const ITEM_BUFF_FRAMES = 600; // 10 seconds

export function getItemSpawnInterval(freq: ItemFrequency): number {
  switch (freq) {
    case 'off':
      return 999999;
    case 'low':
      return 680;
    case 'normal':
      return 410;
    case 'high':
      return 220;
  }
}

/**
 * Super Smash Bros. inspired knockback curve.
 * Damage % ramps launch distance nonlinearly so 100%+ feels explosive!
 */
export function computeKnockbackSpeed(
  knockbackBase: number,
  knockbackScaling: number,
  damagePercent: number,
  weight: number,
  powerMultiplier = 1.0
): number {
  const safeWeight = Math.max(62, weight);
  const pctTerm = (damagePercent * 0.13 + damagePercent * 0.0024 * damagePercent) * knockbackScaling;
  return (knockbackBase + pctTerm * 16.5) * (100 / safeWeight) * powerMultiplier;
}

export function nextRandom(rngState: number): { value: number; nextState: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (rngState + 1) | 0 };
}
