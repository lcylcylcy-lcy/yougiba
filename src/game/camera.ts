/**
 * Battle camera framing (yae 2026-12-24: 運鏡不要太晃，只要跟隨玩家，
 * 保留一點點打擊震動).
 *
 * Pure math, no Three.js/DOM, so it is unit-testable (scripts/test-camera.ts).
 * The renderer owns the smoothed position; this module only decides where
 * the camera wants to be and how fast it may get there.
 *
 * Design:
 * - Follow the local player first: the target is mostly the focus fighter,
 *   blended with the group midpoint so opponents stay in frame.
 * - Zoom barely moves: narrow range, half the old separation response, and
 *   a much slower smoothing rate than panning, so distance changes read as
 *   a gentle drift instead of pumping in/out as fighters move.
 * - No dramatic super-move zoom-in; the camera just keeps following.
 * - Impact shake is a small, smooth, short offset (sine-based, not random
 *   per-frame jitter), capped well below the old amplitude.
 */

export interface CameraFighter {
  x: number;
  y: number;
  active: boolean;
  state: string;
}

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
}

/** Weight of the focus (local) player vs the whole-group midpoint. */
export const FOCUS_WEIGHT = 0.62;
/** Pan smoothing rate (1/s). Old value was 6.0 for everything. */
export const PAN_RATE = 3.6;
/** Zoom smoothing rate (1/s) — deliberately much slower than panning. */
export const ZOOM_RATE = 2.4;
/** Deadbands: ignore target wiggles smaller than these (world units). */
export const PAN_DEADBAND = 0.14;
export const ZOOM_DEADBAND = 0.45;
/** Zoom range. Old range was 27.5..44.5 driven hard by separation. */
export const ZOOM_MIN = 18.5;
export const ZOOM_MAX = 33.0;
/** Hard cap on impact-shake offset in world units (old: up to ~0.47). */
export const SHAKE_MAX_OFFSET = 0.12;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Where the battle camera wants to be.
 * `focusSlot` is the local human's slot (online slot when online);
 * pass -1 when there is no local human (attract / all-AI) to frame the group.
 */
export function battleCameraTarget(
  fighters: readonly CameraFighter[],
  focusSlot: number,
  attract = false,
): CameraTarget | null {
  const active = fighters.filter((f) => f.active && f.state !== 'ko');
  if (active.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const f of active) {
    minX = Math.min(minX, f.x);
    maxX = Math.max(maxX, f.x);
    minY = Math.min(minY, f.y);
    maxY = Math.max(maxY, f.y + 2.2);
  }
  const midX = (minX + maxX) * 0.5;
  const midY = Math.max(2.0, (minY + maxY) * 0.5 + 1.15);
  const sepX = maxX - minX;
  const sepY = maxY - minY;

  const focus =
    focusSlot >= 0 && fighters[focusSlot]?.active && fighters[focusSlot].state !== 'ko'
      ? fighters[focusSlot]
      : null;

  // Mostly follow the local player; the group midpoint only nudges framing.
  const followX = focus ? focus.x * FOCUS_WEIGHT + midX * (1 - FOCUS_WEIGHT) : midX;
  const followY = focus ? (focus.y + 1.6) * FOCUS_WEIGHT + midY * (1 - FOCUS_WEIGHT) : midY;

  let targetX = clamp(followX * 0.82, -10.5, 10.5);
  let targetY = clamp(followY + 0.55, 3.6, 8.6);
  // Gentle zoom: half the old separation response inside a narrow range.
  let targetZ = clamp(18.8 + sepX * 0.44 + sepY * 0.32, ZOOM_MIN, ZOOM_MAX); // Smash-style: close in melee, pull back as fighters separate

  if (attract) {
    // Title-screen showcase: much closer than battle framing so the four
    // paper fighters read large behind the menu instead of tiny specks.
    // Offset camera right so fighters sit in the title's empty left half,
    // clear of the menu stack on the right.
    targetX = targetX * 0.35 + 4.6;
    targetY = 3.7;
    targetZ = clamp(17.8 + sepX * 0.15, 18, 23);
  }
  return { x: targetX, y: targetY, z: targetZ };
}

/**
 * One smoothing step toward the target. Frame-rate independent exponential
 * damping, slower for zoom, with deadbands so micro-movement of fighters
 * does not make the camera tremble.
 */
export function stepCamera(pos: CameraTarget, target: CameraTarget, dt: number, rateMult = 1): CameraTarget {
  const pan = 1 - Math.exp(-PAN_RATE * rateMult * dt);
  const zoom = 1 - Math.exp(-ZOOM_RATE * rateMult * dt);
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dz = target.z - pos.z;
  return {
    x: rateMult === 1 && Math.abs(dx) < PAN_DEADBAND ? pos.x : pos.x + dx * pan,
    y: rateMult === 1 && Math.abs(dy) < PAN_DEADBAND ? pos.y : pos.y + dy * pan,
    z: rateMult === 1 && Math.abs(dz) < ZOOM_DEADBAND ? pos.z : pos.z + dz * zoom,
  };
}

/**
 * Small, smooth impact shake. `shake` is the simulation's screenShake
 * value (0..~1.25, decays in the sim); we only scale how it is presented,
 * so determinism/rollback hashes are untouched. Sine-based so consecutive
 * frames move coherently instead of random jitter.
 */
export function shakeOffset(shake: number, timeSec: number): { x: number; y: number } {
  if (shake <= 0) return { x: 0, y: 0 };
  const amp = Math.min(SHAKE_MAX_OFFSET, shake * 0.1);
  return {
    x: Math.sin(timeSec * 46.0) * amp,
    y: Math.cos(timeSec * 54.0) * amp * 0.8,
  };
}
