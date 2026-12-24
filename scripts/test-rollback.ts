/**
 * Deterministic rollback / loopback impairment test.
 *
 * Two RollbackSessions exchange inputs through LoopbackTransports with
 * injected delay / jitter (reorder) / loss / duplication. After all
 * inputs are confirmed, both peers' full-state hash AND canonical state
 * must equal an offline reference simulation fed the true inputs.
 * Same seeds => same delivery schedule => reproducible failures.
 *
 * Run: npm run test:rollback
 */
import { createInitialState, stepSimulation } from '../src/core/simulation';
import {
  LoopbackOptions,
  LoopbackTransport,
  RollbackBuffer,
  RollbackSession,
  cloneSnapshot,
  computeStateHash,
} from '../src/core/netcode';
import { EMPTY_INPUT, FrameInput, MatchConfig } from '../src/core/types';

let failures = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

function xorshift(seed: number) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    return x / 0x100000000;
  };
}

/** Scripted pseudo-random inputs: movement runs, jumps, skill presses, shield. */
function scriptedInputs(seed: number, frames: number): FrameInput[] {
  const rnd = xorshift(seed);
  const inputs: FrameInput[] = [];
  let moveX: -1 | 0 | 1 = 0;
  let hold = 0;
  for (let f = 0; f < frames; f++) {
    if (hold-- <= 0) {
      moveX = ([-1, 0, 1] as const)[Math.floor(rnd() * 3)];
      hold = 10 + Math.floor(rnd() * 40);
    }
    const r = rnd();
    inputs.push({
      ...EMPTY_INPUT,
      moveX,
      moveY: rnd() < 0.05 ? -1 : 0,
      jump: rnd() < 0.04,
      skill1: r < 0.03,
      skill2: r >= 0.03 && r < 0.055,
      skill3: r >= 0.055 && r < 0.075,
      shield: rnd() < 0.03,
      dash: rnd() < 0.02,
      item: rnd() < 0.01,
    });
  }
  return inputs;
}

const CONFIG: MatchConfig = {
  mode: 'stock',
  stageId: 'sky_sanctum',
  stocks: 3,
  timerMinutes: 5,
  itemFrequency: 'normal',
  trainingInfiniteHp: false,
  slots: [
    { slot: 0, controller: 'human', characterId: 'avocado', team: 'none', aiLevel: 0 },
    { slot: 1, controller: 'human', characterId: 'cinnamoroll', team: 'none', aiLevel: 0 },
    { slot: 2, controller: 'off', characterId: 'spiderman', team: 'none', aiLevel: 0 },
    { slot: 3, controller: 'off', characterId: 'avocado', team: 'none', aiLevel: 0 },
  ],
};

function canonical(state: unknown): string {
  const s = cloneSnapshot(state as never) as unknown as Record<string, unknown>;
  delete s.events;
  return JSON.stringify(s);
}

interface Scenario {
  name: string;
  impairment: LoopbackOptions;
  frames?: number;
}

function runScenario({ name, impairment, frames = 900 }: Scenario) {
  console.log(`\nScenario: ${name}`);
  const flush = 90; // extra empty-input frames so late packets land & confirm
  const total = frames + flush;
  const inputsA = scriptedInputs(0xa11ce, total);
  const inputsB = scriptedInputs(0xb0b5, total);
  for (let f = frames; f < total; f++) {
    inputsA[f] = { ...EMPTY_INPUT };
    inputsB[f] = { ...EMPTY_INPUT };
  }

  // Offline reference: true inputs, no prediction.
  const ref = createInitialState(CONFIG, false);
  for (let f = 0; f < total; f++) {
    stepSimulation(ref, [inputsA[f], inputsB[f], EMPTY_INPUT, EMPTY_INPUT], CONFIG);
  }
  const refHash = computeStateHash(ref);

  const peerA = new RollbackSession(CONFIG, 0);
  const peerB = new RollbackSession(CONFIG, 1);
  const wireAB = new LoopbackTransport({ ...impairment, seed: 101, localSlot: 0 });
  const wireBA = new LoopbackTransport({ ...impairment, seed: 202, localSlot: 1 });
  wireAB.connectTo(wireBA);
  wireBA.connectTo(wireAB);
  wireBA.onRemoteInput((p) => peerB.receive(p));
  wireAB.onRemoteInput((p) => peerA.receive(p));

  for (let f = 0; f < total; f++) {
    wireAB.sendInput(peerA.advance(inputsA[f]));
    wireBA.sendInput(peerB.advance(inputsB[f]));
    wireAB.tick(f + 1);
    wireBA.tick(f + 1);
  }
  // Drain anything still in flight.
  wireAB.tick(total + 1000);
  wireBA.tick(total + 1000);

  console.log(
    `  A: rollbacks=${peerA.stats.rollbacks} resim=${peerA.stats.resimulatedFrames} ` +
      `mispredict=${peerA.stats.mispredictions} dup=${peerA.stats.duplicateInputs} tooOld=${peerA.stats.tooOldInputs}`
  );
  console.log(
    `  B: rollbacks=${peerB.stats.rollbacks} resim=${peerB.stats.resimulatedFrames} ` +
      `mispredict=${peerB.stats.mispredictions} dup=${peerB.stats.duplicateInputs} tooOld=${peerB.stats.tooOldInputs}`
  );
  console.log(
    `  wire A→B dropped=${wireAB.stats.dropped} duplicated=${wireAB.stats.duplicated}; ` +
      `B→A dropped=${wireBA.stats.dropped} duplicated=${wireBA.stats.duplicated}`
  );

  check('peer A hash == reference', peerA.hash() === refHash,
    `A=${peerA.hash().toString(16)} ref=${refHash.toString(16)}`);
  check('peer B hash == reference', peerB.hash() === refHash,
    `B=${peerB.hash().toString(16)} ref=${refHash.toString(16)}`);
  check('peer A full state == reference', canonical(peerA.state) === canonical(ref));
  check('peer B full state == reference', canonical(peerB.state) === canonical(ref));
  check('all remote inputs confirmed (no gaps)',
    peerA.confirmedThrough(1) >= total && peerB.confirmedThrough(0) >= total,
    `A=${peerA.confirmedThrough(1)} B=${peerB.confirmedThrough(0)} total=${total}`);
  check('no too-old inputs', peerA.stats.tooOldInputs === 0 && peerB.stats.tooOldInputs === 0);
  if ((impairment.delayFrames ?? 0) > 0) {
    check('rollback actually exercised', peerA.stats.rollbacks > 0 && peerB.stats.rollbacks > 0);
  }
  if ((impairment.lossRate ?? 0) > 0) {
    check('loss actually injected', wireAB.stats.dropped + wireBA.stats.dropped > 0);
  }
}

console.log('Unit checks:');
{
  // Hash sensitivity: fields the old hash ignored must change the hash.
  const base = createInitialState(CONFIG, false);
  const h0 = computeStateHash(base);
  const withProj = cloneSnapshot(base);
  withProj.projectiles.push({
    id: 99, ownerSlot: 0, team: 'none', x: 1, y: 2, vx: 3, vy: 0, radius: 0.4,
    lifeFrames: 60, damage: 5, knockbackBase: 100, knockbackScaling: 50,
    angleDeg: 45, hitstun: 10, hitstop: 2, color: '#fff', shape: 'orb',
  });
  check('hash sees projectiles', computeStateHash(withProj) !== h0);
  const withCd = cloneSnapshot(base);
  withCd.fighters[0].skillCooldowns = { '12': 30 };
  check('hash sees skill cooldowns', computeStateHash(withCd) !== h0);
  const withQueue = cloneSnapshot(base);
  withQueue.fighters[0].skillQueue = ['1' as never];
  check('hash sees skill queue', computeStateHash(withQueue) !== h0);
  check('hash is stable for identical state', computeStateHash(cloneSnapshot(base)) === h0);

  // Buffer: unrecorded input must not read back as a real empty input.
  const buf = new RollbackBuffer(10);
  check('unrecorded input is null', buf.getInput(5, 1) === null && !buf.hasInput(5, 1));
  buf.recordInput(5, 1, EMPTY_INPUT);
  check('recorded empty input is present', buf.hasInput(5, 1) && buf.getInput(5, 1) !== null);
  // Eviction removes everything older than capacity, even with frame gaps.
  const s = createInitialState(CONFIG, false);
  buf.saveState(s);
  s.frame = 100;
  buf.saveState(s);
  check('eviction drops stale snapshots', !buf.hasState(0) && buf.hasState(100));
}

runScenario({ name: 'zero delay (baseline)', impairment: {} });
runScenario({ name: 'delay 6f (~100ms)', impairment: { delayFrames: 6 } });
runScenario({ name: 'delay 12f + jitter 5f (reorder)', impairment: { delayFrames: 12, jitterFrames: 5 } });
runScenario({
  name: 'delay 8f + jitter 4f + loss 20% + duplicate 10%',
  impairment: { delayFrames: 8, jitterFrames: 4, lossRate: 0.2, duplicateRate: 0.1 },
});
runScenario({
  name: 'harsh: delay 18f + jitter 8f + loss 35%',
  impairment: { delayFrames: 18, jitterFrames: 8, lossRate: 0.35 },
});

// Batch 17: >12 consecutive lost packets (connection stall) must recover
// via ack + resend. Redundancy history alone (12 frames) permanently
// loses frames 200..234 here; confirmedThrough sticks and hashes diverge.
{
  console.log('\nScenario: 46-frame stall A->B (ack + resend recovery)');
  const frames = 320;
  const flush = 60;
  const total = frames + flush;
  const inputsA = scriptedInputs(0x57a11, total);
  const inputsB = scriptedInputs(0xb57a11, total);
  for (let f = frames; f < total; f++) {
    inputsA[f] = { ...EMPTY_INPUT };
    inputsB[f] = { ...EMPTY_INPUT };
  }
  const ref = createInitialState(CONFIG, false);
  for (let f = 0; f < total; f++) {
    stepSimulation(ref, [inputsA[f], inputsB[f], EMPTY_INPUT, EMPTY_INPUT], CONFIG);
  }
  const ref260 = createInitialState(CONFIG, false);
  for (let f = 0; f < 260; f++) {
    stepSimulation(ref260, [inputsA[f], inputsB[f], EMPTY_INPUT, EMPTY_INPUT], CONFIG);
  }
  const peerA = new RollbackSession(CONFIG, 0);
  const peerB = new RollbackSession(CONFIG, 1);
  let hashB260 = 0;
  // 3-frame delivery delay both ways; A->B packets for frames 200..245
  // are dropped entirely (stall), then the link resumes.
  const queue: { at: number; to: RollbackSession; pkt: ReturnType<RollbackSession['advance']> }[] = [];
  for (let f = 1; f <= total; f++) {
    const pktA = peerA.advance(inputsA[f - 1]);
    const pktB = peerB.advance(inputsB[f - 1]);
    if (f < 200 || f > 245) queue.push({ at: f + 3, to: peerB, pkt: pktA });
    queue.push({ at: f + 3, to: peerA, pkt: pktB });
    for (const q of queue.filter((x) => x.at === f)) q.to.receive(q.pkt);
    if (f === 260) {
      // Deliver in-flight A packets first: B must have *recovered* by
      // now (ack round-trip + resend chunk), not merely converge later.
      for (const q of queue.filter((x) => x.to === peerB && x.pkt.frame <= 260)) peerB.receive(q.pkt);
      hashB260 = peerB.hash();
    }
  }
  for (const q of queue.filter((x) => x.at > total)) q.to.receive(q.pkt);
  console.log(
    `  B confirmedThrough(0)=${peerB.confirmedThrough(0)}/${total} rollbacks=${peerB.stats.rollbacks} tooOld=${peerB.stats.tooOldInputs}`,
  );
  check('stall: B confirms every A input after resend', peerB.confirmedThrough(0) >= total,
    `got ${peerB.confirmedThrough(0)}`);
  check('stall: peer A hash == reference', peerA.hash() === computeStateHash(ref));
  check('stall: peer B hash == reference', peerB.hash() === computeStateHash(ref),
    `B=${peerB.hash().toString(16)} ref=${computeStateHash(ref).toString(16)}`);
  check('stall: peer B full state == reference', canonical(peerB.state) === canonical(ref));
  check('stall: B hash at frame 260 == reference (recovered, not converged later)',
    hashB260 === computeStateHash(ref260),
    `B=${hashB260.toString(16)} ref=${computeStateHash(ref260).toString(16)}`);
  check('stall: no too-old inputs', peerA.stats.tooOldInputs === 0 && peerB.stats.tooOldInputs === 0);
}

// Dead peer: ack frozen at 0 forever. Resend must arm while recovery is
// possible, then stop once the gap exceeds rollback capacity instead of
// bloating every packet / scanning an unbounded gap.
{
  const peer = new RollbackSession(CONFIG, 0);
  peer.receive({ frame: 1, slot: 1, packedBits: 0, acks: [0, 1, 0, 0] });
  let pkt = peer.advance(EMPTY_INPUT);
  for (let f = 2; f <= 100; f++) pkt = peer.advance(EMPTY_INPUT);
  check('dead peer: resend chunk armed while recoverable', (pkt.history?.length ?? 0) > 12,
    `history=${pkt.history?.length}`);
  for (let f = 101; f <= 400; f++) pkt = peer.advance(EMPTY_INPUT);
  check('dead peer: resend stops beyond capacity', (pkt.history?.length ?? 0) === 12,
    `history=${pkt.history?.length}`);
}

console.log(failures === 0 ? '\nALL ROLLBACK TESTS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
