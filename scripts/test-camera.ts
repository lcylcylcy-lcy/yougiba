/**
 * Camera framing checks (yae: 運鏡不要太晃、只要跟隨玩家、保留一點點打擊震動).
 * Run: npm run test:camera
 */
import {
  PAN_DEADBAND,
  SHAKE_MAX_OFFSET,
  ZOOM_DEADBAND,
  ZOOM_MAX,
  ZOOM_MIN,
  battleCameraTarget,
  shakeOffset,
  stepCamera,
  type CameraFighter,
} from '../src/game/camera';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ok ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name} ${detail}`);
  }
}

const f = (x: number, y: number, state = 'idle'): CameraFighter => ({
  x,
  y,
  active: true,
  state,
});

// 1. Follows the local player, not just the group midpoint.
{
  const fighters = [f(8, 2), f(-8, 2)];
  const t = battleCameraTarget(fighters, 0)!;
  check('focus player pulls framing toward them', t.x > 2, `x=${t.x.toFixed(2)}`);
  const t2 = battleCameraTarget(fighters, 1)!;
  check('focus slot flips framing', t2.x < -2, `x=${t2.x.toFixed(2)}`);
  const tGroup = battleCameraTarget(fighters, -1)!;
  check('no focus = group midpoint', Math.abs(tGroup.x) < 0.01, `x=${tGroup.x}`);
}

// 2. Zoom stays in the narrow, gentle range even at max separation.
{
  const near = battleCameraTarget([f(0, 2), f(2, 2)], 0)!;
  const far = battleCameraTarget([f(-14, 0), f(14, 10), f(0, 5), f(10, 2)], 0)!;
  check('zoom within narrow range', near.z >= ZOOM_MIN && far.z <= ZOOM_MAX,
    `near=${near.z.toFixed(1)} far=${far.z.toFixed(1)}`);
  check('Smash-style zoom: close in melee, pulls back far', near.z < 21 && far.z - near.z > 8,
    `near=${near.z.toFixed(1)} delta=${(far.z - near.z).toFixed(1)}`);
}

// 3. KO'd / inactive focus falls back to group framing; empty => null.
{
  const t = battleCameraTarget([f(8, 2, 'ko'), f(-4, 2)], 0)!;
  check('KO focus falls back to group', t.x < 0, `x=${t.x.toFixed(2)}`);
  check('no active fighters => null',
    battleCameraTarget([{ x: 0, y: 0, active: false, state: 'ko' }], 0) === null);
}

// 4. Smoothing: pan converges without overshoot; zoom moves slower than pan.
{
  let pos = { x: 0, y: 4, z: 30 };
  const target = { x: 6, y: 6, z: 38 };
  let overshoot = false;
  for (let i = 0; i < 600; i++) {
    pos = stepCamera(pos, target, 1 / 60);
    if (pos.x > target.x + 1e-9 || pos.z > target.z + 1e-9) overshoot = true;
  }
  check('converges without overshoot', !overshoot && Math.abs(pos.x - 6) < PAN_DEADBAND + 0.02);

  const one = stepCamera({ x: 0, y: 4, z: 30 }, { x: 6, y: 4, z: 38 }, 1 / 60);
  const panFrac = one.x / 6;
  const zoomFrac = (one.z - 30) / 8;
  check('zoom slower than pan', zoomFrac < panFrac * 0.8,
    `pan=${panFrac.toFixed(3)} zoom=${zoomFrac.toFixed(3)}`);
}

// 5. Deadbands: micro target wiggles do not move the camera at all.
{
  const pos = { x: 1, y: 4, z: 32 };
  const next = stepCamera(pos, {
    x: 1 + PAN_DEADBAND * 0.9,
    y: 4 - PAN_DEADBAND * 0.9,
    z: 32 + ZOOM_DEADBAND * 0.9,
  }, 1 / 60);
  check('deadband holds camera still',
    next.x === pos.x && next.y === pos.y && next.z === pos.z);
}

// 6. A jittering target (fighter bouncing) yields a much steadier camera.
{
  let pos = { x: 0, y: 4, z: 32 };
  let travel = 0;
  let prev = pos.x;
  for (let i = 0; i < 240; i++) {
    const jitterX = Math.sin(i * 0.9) * 1.5; // fast back-and-forth target
    pos = stepCamera(pos, { x: jitterX, y: 4, z: 32 }, 1 / 60);
    travel += Math.abs(pos.x - prev);
    prev = pos.x;
  }
  check('jittering target => steady camera', travel < 15, `travel=${travel.toFixed(2)} over 4s`);
}

// 7. Impact shake: present but small, capped, smooth, and zero when idle.
{
  check('no shake when idle', shakeOffset(0, 1.23).x === 0 && shakeOffset(0, 1.23).y === 0);
  let maxOff = 0;
  let maxStep = 0;
  let prev = shakeOffset(1.25, 0);
  for (let i = 1; i <= 600; i++) {
    const off = shakeOffset(1.25, i / 60);
    maxOff = Math.max(maxOff, Math.abs(off.x), Math.abs(off.y));
    maxStep = Math.max(maxStep, Math.abs(off.x - prev.x));
    prev = off;
  }
  check('shake capped small', maxOff <= SHAKE_MAX_OFFSET + 1e-9, `max=${maxOff.toFixed(3)}`);
  check('shake is smooth frame-to-frame', maxStep < 0.1, `maxStep=${maxStep.toFixed(3)}`);
  const small = shakeOffset(0.3, 0.5);
  check('light hits shake less than heavy hits',
    Math.abs(small.x) <= 0.03 + 1e-9, `x=${small.x.toFixed(3)}`);
}

// 7. Attract/title showcase is much closer than battle (fighters read large).
{
  const fighters = [f(-6, 2), f(-2, 2), f(2, 2), f(6, 2)];
  const battle = battleCameraTarget(fighters, -1)!;
  const attract = battleCameraTarget(fighters, -1, true)!;
  check('attract showcase closer than battle', attract.z < battle.z - 3 && attract.z <= 26,
    `attract=${attract.z.toFixed(1)} battle=${battle.z.toFixed(1)}`);
}


// 8. Round-2 phone feedback: battle framing closer, follows self harder.
{
  const near = battleCameraTarget([f(0, 2), f(3, 2)], 0)!;
  check('battle zoom closer than round 1', near.z <= 27.5, `z=${near.z.toFixed(1)}`);
  const spread = battleCameraTarget([f(9, 2), f(-9, 2)], 0)!;
  check('focus weight pulls harder to self', spread.x > 4.5, `x=${spread.x.toFixed(2)}`);
}

console.log(`\ncamera: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
