import { ItemFrequency } from './types';

export const FIXED_DT = 1 / 60;
export const GRAVITY = -36;
export const GROUND_FRICTION = 42; // Smash: stop with a short slide, not instant halt
export const AIR_DRAG = 7;
export const HITSTUN_DRAG = 4.6; // launch air-friction: arcs decelerate, no instant blast-zone trips
/** Smash-feel movement (batch 31): snappy ground accel/turnaround, strong
 *  air control that preserves run momentum, variable jump height. */
export const GROUND_ACCEL = 50; // Smash: ~0.2s ease-in to run speed, not 6-frame teleport
export const DASH_BURST = 5.2; // initial dash burst on fresh direction press
export const GROUND_TURN_ACCEL = 96; // turnaround skid: momentum bleeds before reversing
export const AIR_ACCEL = 46;
export const AIR_TURN_ACCEL = 62;
export const JUMP_HELD_GRAVITY = 0.8; // full hop: floatier rise while held
export const JUMP_CUT_GRAVITY = 1.45; // short hop: release early = drop fast
export const APEX_GRAVITY = 0.68; // hang time near jump apex
export const FALL_GRAVITY = 1.16; // snappier descent
export const FAST_FALL_MULT = 1.14;

export const INPUT_BUFFER_FRAMES = 9;
export const SHIELD_DRAIN_PER_SEC = 22;
export const SHIELD_REGEN_PER_SEC = 18;
export const SHIELD_RADIUS = 1.48;
export const DODGE_FRAMES = 16;
export const DODGE_INVULN: [number, number] = [1, 12];
export const DODGE_SPEED = 19.5;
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
  // Smash hitstop freezes only attacker+victim (per-fighter freezeFrames),
  // never the whole match, so it can be felt properly: light 2f, medium
  // 3-4f, heavy 5-6f, super 7f. Others keep playing (no 4P stutter).
  if (authoredHitstop >= 10) return 7;
  if (authoredHitstop >= 8) return 6;
  if (authoredHitstop >= 6) return 5;
  if (authoredHitstop >= 4) return 4;
  if (authoredHitstop >= 2) return 3;
  return 2;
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
 * Knockback curve (batch 32, li phone retest: "you one-shot me, I one-shot
 * you"). The old formula multiplied the % term by 16.5, so a medium hit at
 * 0% already launched at ~41 u/s and KO'd from centre stage, and at 50%
 * launch speeds were in the hundreds. Smash pacing instead:
 *   0-50%   chip phase — hits pop you a few units, combos, no KO
 *   60-85%  edge pressure — launches reach offstage, recovery still works
 *   90-130% kill window — heavy/triple finishers KO, esp. near the edge
 *   150%+   almost anything sends you out
 * Authored base/scaling per skill are unchanged (incl. Pikachu 1/13);
 * only the central mapping changed. Weight effect is softened to a 0.7
 * power so light fighters are not deleted and heavies are not immortal.
 * Quantified (Pikachu weight 82, centre stage, no DI/recovery):
 *   single avg  kb 8.6@0% / 13.8@50% / 19.2@90% / 25.7@130% (dx 1.9/5/9.7/17)
 *   double avg  kb 11.2 / 18.0 / 24.9 / 33.2 (edge KO ~130%)
 *   triple avg  kb 15.6 / 24.9 / 34.5 / 45.8 (edge KO ~90%, centre ~110%)
 */
/** Authored skill damage totals run hot (single ~10, double ~19, triple
 *  ~30 upper bound): ~5 clean hits to 100%. Smash pacing needs roughly
 *  twice that, so applied damage is scaled centrally; authored data and
 *  the Pikachu 1/13 benchmarks stay untouched. */
export const DAMAGE_SCALE = 0.55;
export function computeKnockbackSpeed(
  knockbackBase: number,
  knockbackScaling: number,
  damagePercent: number,
  weight: number,
  powerMultiplier = 1.0
): number {
  const safeWeight = Math.max(62, weight);
  const pct = Math.max(0, damagePercent);
  // Batch 33 (li: ">100% still on stage"): low% unchanged, high% much
  // steeper past 55% so kill window actually kills (see table below).
  const over = Math.max(0, pct - 55);
  const pctTerm = knockbackScaling * (pct * 0.105 + over * over * 0.0022 + pct * pct * 0.00015);
  return (knockbackBase * 0.75 + pctTerm) * Math.pow(100 / safeWeight, 0.7) * powerMultiplier;
}

export function nextRandom(rngState: number): { value: number; nextState: number } {
  let t = (rngState + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (rngState + 1) | 0 };
}

/** High-% launches flatten toward horizontal (batch 33): authored angles
 *  average 47-67deg, so at 110%+ victims popped straight up and landed
 *  back on stage. Past 70% the angle eases down up to 16deg (floor 32deg),
 *  converting vertical pop into side blast-zone travel. Low% untouched. */
export function effectiveLaunchAngleDeg(angleDeg: number, damagePercent: number): number {
  if (angleDeg <= 45) return angleDeg;
  const flatten = Math.min(16, Math.max(0, damagePercent - 70) * 0.27);
  return Math.max(32, angleDeg - flatten);
}
