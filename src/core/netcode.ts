/**
 * Pluggable Netcode & Rollback Abstraction Layer (4-Player Ready).
 *
 * Determinism contract: the simulation core (simulation.ts) is a pure
 * function of (initial state, per-frame inputs). This layer therefore only
 * has to guarantee that every peer eventually steps with the *same* input
 * tuple for every frame:
 *  - local inputs are known immediately,
 *  - remote inputs are predicted (repeat last confirmed) until the real
 *    input arrives, then the session rolls back and re-simulates,
 *  - every packet redundantly carries the last N inputs so packet loss
 *    does not permanently lose an input.
 * `computeStateHash` covers the full deterministic state so peers can
 * detect desyncs instead of silently diverging.
 */

import { createInitialState, stepSimulation } from './simulation';
import {
  EMPTY_INPUT,
  FrameInput,
  GameStateSnapshot,
  MatchConfig,
  packInput,
  unpackInput,
} from './types';

export interface InputPacket {
  frame: number;
  slot: 0 | 1 | 2 | 3;
  packedBits: number;
  stateHash?: number;
  /** Redundant copies of recent inputs (newest last) for loss recovery. */
  history?: { frame: number; packedBits: number }[];
  /**
   * Sender's confirmedThrough per slot: acks[slot] is the highest frame
   * whose inputs from `slot` the sender has contiguously confirmed.
   * Receivers use acks[theirSlot] to resend inputs the sender missed
   * beyond the redundancy window (stall / staggered start >12 frames).
   */
  acks?: number[];
  /**
   * Reconnect fill (Batch 18): declares that every input in
   * [from, to] from this slot equals packedBits. A peer rejoining from
   * a snapshot uses this to confirm the frames it was absent for —
   * the snapshot already embodies peers predicting exactly this
   * repeated input, so confirming it must not trigger a rollback.
   * Compact range form because an absence can exceed the resend
   * capacity (240 frames) by any amount.
   */
  fillRange?: { from: number; to: number; packedBits: number };
}

/**
 * Serializable session snapshot for reconnect resync (Batch 18).
 * `state` is the full deterministic state at `frame`; the receiver
 * adopts it wholesale instead of replaying inputs from frame 1
 * (impossible once the absence exceeds rollback capacity).
 * confirmedThrough/lastConfirmed are the *sender's* view: for the
 * rejoining slot they say which of its inputs the sender had actually
 * confirmed and which repeated input it predicted for the rest.
 */
export interface SessionSnapshot {
  frame: number;
  state: GameStateSnapshot;
  confirmedThrough: number[];
  lastConfirmed: (number | null)[];
  hash: number;
}

export interface NetTransport {
  readonly connected: boolean;
  readonly localSlot: 0 | 1 | 2 | 3;
  sendInput(packet: InputPacket): void;
  onRemoteInput(handler: (packet: InputPacket) => void): () => void;
  disconnect(): void;
}

/**
 * Full-state deterministic hash (FNV-1a over a canonical field walk).
 * Covers every field that can influence future simulation steps —
 * fighters (incl. skill queue/cooldowns/hit ids), projectiles, items,
 * timers and RNG — so a hash match is meaningful desync evidence.
 * Floats are quantized to 1e-4 to avoid representation noise.
 */
export function computeStateHash(state: GameStateSnapshot): number {
  let hash = 2166136261;
  const mixInt = (v: number) => {
    let x = v | 0;
    for (let i = 0; i < 4; i++) {
      hash ^= x & 0xff;
      hash = Math.imul(hash, 16777619);
      x >>= 8;
    }
  };
  const mixNum = (n: number) => mixInt(Math.round(n * 10000));
  const mixStr = (s: string) => {
    mixInt(s.length);
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i) & 0xff;
      hash = Math.imul(hash, 16777619);
    }
  };
  const mixBool = (b: boolean) => mixInt(b ? 1 : 0);

  mixInt(state.frame);
  mixStr(state.mode);
  mixStr(state.stageId);
  mixStr(state.phase);
  mixInt(state.phaseFrames);
  mixInt(state.timerFrames);
  mixInt(state.hitstopFrames);
  mixInt(state.superCutsceneFrames);
  mixInt(state.superFocusSlot ?? -1);
  mixNum(state.screenShake);
  mixInt(state.winnerSlot ?? -1);
  mixStr(state.winnerTeam);
  mixInt(state.rngState);
  mixInt(state.nextEntityId);
  mixInt(state.itemSpawnCooldown);

  for (const f of state.fighters) {
    mixInt(f.slot);
    mixBool(f.active);
    if (!f.active) continue;
    mixStr(f.characterId);
    mixStr(f.team);
    mixNum(f.x); mixNum(f.y); mixNum(f.vx); mixNum(f.vy);
    mixInt(f.facing);
    mixBool(f.grounded);
    mixBool(f.onPassThrough);
    mixInt(f.dropThroughFrames);
    mixInt(f.jumpsRemaining);
    mixStr(f.state);
    mixInt(f.stateFrame);
    mixStr(f.activeSkillId ?? '');
    mixInt(f.skillQueue.length);
    for (const k of f.skillQueue) mixStr(String(k));
    mixInt(f.skillQueueTimer);
    const cdKeys = Object.keys(f.skillCooldowns).sort();
    mixInt(cdKeys.length);
    for (const k of cdKeys) {
      mixStr(k);
      mixInt(f.skillCooldowns[k as keyof typeof f.skillCooldowns] ?? 0);
    }
    mixInt(f.moveHasHitIds.length);
    for (const id of f.moveHasHitIds) mixStr(id);
    mixInt(f.spawnedProjIndices.length);
    for (const i of f.spawnedProjIndices) mixInt(i);
    mixInt(f.appliedLungeIndices.length);
    for (const i of f.appliedLungeIndices) mixInt(i);
    mixNum(f.damagePercent);
    mixInt(f.stocks);
    mixNum(f.energy);
    mixNum(f.shieldHp);
    mixInt(f.hitstunFrames);
    mixInt(f.invulnFrames);
    mixInt(f.hitFlashFrames);
    mixInt(f.comboCount);
    mixInt(f.comboTimerFrames);
    mixInt(f.lastAttackerSlot ?? -1);
    mixInt(f.lastAttackerTimer);
    mixStr(f.heldItem ?? '');
    mixInt(f.powerBuffFrames);
    mixInt(f.speedBuffFrames);
    mixInt(f.slowFrames ?? 0);
    mixInt(f.chargeFrames ?? 0);
    mixInt(f.freezeFrames ?? 0);
    mixInt(f.kos);
    mixInt(f.falls);
    mixNum(f.damageDealt);
    mixNum(f.maxLaunch);
    mixInt(packInput(f.prevInput));
    mixInt(f.dodgeDir);
    mixInt(f.landBounceFrames);
    mixNum(f.tumbleAngle);
    mixStr(f.forcedSkillId ?? '');
  }

  mixInt(state.projectiles.length);
  for (const p of state.projectiles) {
    mixInt(p.id);
    mixInt(p.ownerSlot);
    mixStr(p.team);
    mixNum(p.x); mixNum(p.y); mixNum(p.vx); mixNum(p.vy);
    mixNum(p.radius);
    mixInt(p.lifeFrames);
    mixNum(p.damage);
    mixNum(p.knockbackBase);
    mixNum(p.knockbackScaling);
    mixNum(p.angleDeg);
    mixInt(p.hitstun);
    mixInt(p.hitstop);
    mixStr(p.color);
    mixStr(p.shape);
    mixBool(p.isBomb ?? false);
    mixNum(p.gravityScale ?? 0);
    mixInt(p.bouncesRemaining ?? -1);
    mixInt(p.bounceCount ?? 0);
    mixNum(p.restitution ?? 0);
    mixBool(p.wallBounce ?? false);
    mixStr(p.visualVariant ?? '');
    mixStr(p.effect?.kind ?? '');
    mixInt(p.effect?.frames ?? 0);
    mixBool(p.pierce ?? false);
    mixInt(p.lastHitSlot ?? -1);
  }

  mixInt(state.items.length);
  for (const it of state.items) {
    mixInt(it.id);
    mixStr(it.type);
    mixNum(it.x); mixNum(it.y); mixNum(it.vy);
    mixBool(it.grounded);
    mixInt(it.lifeFrames);
  }

  return hash >>> 0;
}

export function cloneSnapshot(state: GameStateSnapshot): GameStateSnapshot {
  return {
    ...state,
    fighters: state.fighters.map((f) => ({
      ...f,
      skillQueue: [...f.skillQueue],
      skillCooldowns: { ...f.skillCooldowns },
      moveHasHitIds: [...f.moveHasHitIds],
      spawnedProjIndices: [...f.spawnedProjIndices],
      appliedLungeIndices: [...f.appliedLungeIndices],
      prevInput: { ...f.prevInput },
    })) as GameStateSnapshot['fighters'],
    projectiles: state.projectiles.map((p) => ({ ...p })),
    items: state.items.map((it) => ({ ...it })),
    events: [],
  };
}

type InputTuple = [number, number, number, number];

export class RollbackBuffer {
  private readonly capacity: number;
  private snapshots = new Map<number, GameStateSnapshot>();
  private inputs = new Map<number, InputTuple>();
  /** Bitmask per frame of which slots have a *recorded* (not default) input. */
  private recordedMask = new Map<number, number>();

  constructor(capacity = 120) {
    this.capacity = capacity;
  }

  saveState(state: GameStateSnapshot): void {
    this.snapshots.set(state.frame, cloneSnapshot(state));
    this.evict(state.frame);
  }

  private evict(currentFrame: number): void {
    const oldestKept = currentFrame - this.capacity;
    for (const frame of this.snapshots.keys()) {
      if (frame < oldestKept) this.snapshots.delete(frame);
    }
    for (const frame of this.inputs.keys()) {
      if (frame < oldestKept) {
        this.inputs.delete(frame);
        this.recordedMask.delete(frame);
      }
    }
  }

  recordInput(frame: number, slot: 0 | 1 | 2 | 3, input: FrameInput): void {
    const blank = packInput(EMPTY_INPUT);
    const tuple = this.inputs.get(frame) ?? [blank, blank, blank, blank];
    tuple[slot] = packInput(input);
    this.inputs.set(frame, tuple);
    this.recordedMask.set(frame, (this.recordedMask.get(frame) ?? 0) | (1 << slot));
  }

  /** True only if an input was actually recorded for this slot/frame. */
  hasInput(frame: number, slot: 0 | 1 | 2 | 3): boolean {
    return ((this.recordedMask.get(frame) ?? 0) & (1 << slot)) !== 0;
  }

  getInput(frame: number, slot: 0 | 1 | 2 | 3): FrameInput | null {
    if (!this.hasInput(frame, slot)) return null;
    const tuple = this.inputs.get(frame);
    if (!tuple) return null;
    return unpackInput(tuple[slot]);
  }

  getPackedInput(frame: number, slot: 0 | 1 | 2 | 3): number | null {
    if (!this.hasInput(frame, slot)) return null;
    return this.inputs.get(frame)?.[slot] ?? null;
  }

  restoreState(frame: number): GameStateSnapshot | null {
    const snap = this.snapshots.get(frame);
    return snap ? cloneSnapshot(snap) : null;
  }

  hasState(frame: number): boolean {
    return this.snapshots.has(frame);
  }

  clear(): void {
    this.snapshots.clear();
    this.inputs.clear();
    this.recordedMask.clear();
  }
}

/**
 * One peer's rollback session. Frame semantics: input frame `f` is the
 * input tuple that steps the state from frame `f - 1` to frame `f`.
 * Snapshots are stored after each step, keyed by resulting frame, plus
 * the initial frame-0 snapshot, so any frame within capacity can be
 * re-simulated from its predecessor snapshot.
 */
export class RollbackSession {
  readonly localSlot: 0 | 1 | 2 | 3;
  state: GameStateSnapshot;
  stats = { rollbacks: 0, resimulatedFrames: 0, mispredictions: 0, tooOldInputs: 0, duplicateInputs: 0, resentInputs: 0 };

  private readonly config: MatchConfig;
  private readonly buffer: RollbackBuffer;
  private readonly capacity: number;
  private readonly redundancy: number;
  /** Packed input actually used per frame/slot (confirmed or predicted). */
  private usedInputs = new Map<number, InputTuple>();
  /** Last confirmed packed input per remote slot, for prediction. */
  private lastConfirmed: (number | null)[] = [null, null, null, null];
  /** Own inputs retained until every active peer acks them (bounded by capacity). */
  private localInputs = new Map<number, number>();
  /** Highest ack of my inputs reported by each remote slot; null = never heard. */
  private peerAcks: (number | null)[] = [null, null, null, null];
  /** Absence fill to declare until every known peer acks past it. */
  private pendingFill: { from: number; to: number; packedBits: number } | null = null;

  constructor(config: MatchConfig, localSlot: 0 | 1 | 2 | 3, capacity = 240, redundancy = 12) {
    this.config = config;
    this.localSlot = localSlot;
    this.capacity = capacity;
    this.redundancy = redundancy;
    this.buffer = new RollbackBuffer(capacity);
    this.state = createInitialState(config, false);
    this.buffer.saveState(this.state);
  }

  get frame(): number {
    return this.state.frame;
  }

  hash(): number {
    return computeStateHash(this.state);
  }

  /** Export a reconnect snapshot of the current state (Batch 18). */
  exportSnapshot(): SessionSnapshot {
    return {
      frame: this.state.frame,
      state: cloneSnapshot(this.state),
      confirmedThrough: [0, 1, 2, 3].map((s) => this.confirmedThrough(s as 0 | 1 | 2 | 3)),
      lastConfirmed: [...this.lastConfirmed],
      hash: this.hash(),
    };
  }

  /**
   * Rebuild a session from a peer's snapshot after reconnecting.
   * Inputs up to the snapshot frame are embodied in the state, so
   * every slot counts as confirmed through it; inputs after it arrive
   * via the normal ack+resend path (this session acks the snapshot
   * frame, senders replay from there). Own absent frames are declared
   * via fillRange as the repeated input peers predicted.
   * Throws on a corrupt/mismatched snapshot — caller must not start.
   */
  static fromSnapshot(
    config: MatchConfig,
    localSlot: 0 | 1 | 2 | 3,
    snap: SessionSnapshot,
    capacity = 240,
    redundancy = 12,
  ): RollbackSession {
    if (!snap || typeof snap.frame !== 'number' || !snap.state || snap.state.frame !== snap.frame) {
      throw new Error('fromSnapshot: malformed snapshot');
    }
    const state = cloneSnapshot(snap.state);
    // JSON transport (RTDB) drops undefined optional fields; the hash
    // walk already defaults those, so a genuine snapshot still matches.
    if (computeStateHash(state) !== snap.hash) {
      throw new Error('fromSnapshot: snapshot hash mismatch');
    }
    const session = new RollbackSession(config, localSlot, capacity, redundancy);
    session.state = state;
    session.buffer.clear();
    session.buffer.saveState(state);
    session.confirmedThroughFrame = [snap.frame, snap.frame, snap.frame, snap.frame];
    session.confirmedFrame = [snap.frame, snap.frame, snap.frame, snap.frame];
    session.lastConfirmed = [0, 1, 2, 3].map((s) => snap.lastConfirmed?.[s] ?? null);
    const ownConfirmed = snap.confirmedThrough?.[localSlot] ?? snap.frame;
    if (ownConfirmed < snap.frame) {
      session.pendingFill = {
        from: ownConfirmed + 1,
        to: snap.frame,
        packedBits: snap.lastConfirmed?.[localSlot] ?? packInput(EMPTY_INPUT),
      };
    }
    return session;
  }

  private tupleFor(frame: number): InputTuple {
    const blank = packInput(EMPTY_INPUT);
    const tuple: InputTuple = [blank, blank, blank, blank];
    for (let slot = 0 as 0 | 1 | 2 | 3; slot < 4; slot = (slot + 1) as 0 | 1 | 2 | 3) {
      const confirmed = this.buffer.getPackedInput(frame, slot);
      if (confirmed !== null) {
        tuple[slot] = confirmed;
      } else if (slot !== this.localSlot && this.lastConfirmed[slot] !== null) {
        tuple[slot] = this.lastConfirmed[slot] as number; // prediction: repeat last confirmed
      }
    }
    return tuple;
  }

  private stepFrame(frame: number): void {
    const tuple = this.tupleFor(frame);
    this.usedInputs.set(frame, tuple);
    const inputs = tuple.map((bits) => unpackInput(bits)) as [
      FrameInput, FrameInput, FrameInput, FrameInput,
    ];
    stepSimulation(this.state, inputs, this.config);
    this.buffer.saveState(this.state);
  }

  /** Advance one frame with the local player's input; returns packet to send. */
  advance(localInput: FrameInput): InputPacket {
    const frame = this.state.frame + 1;
    this.buffer.recordInput(frame, this.localSlot, localInput);
    this.advanceConfirmedThrough(this.localSlot);
    const packedBits = packInput(localInput);
    this.localInputs.set(frame, packedBits);
    this.stepFrame(frame);
    // Prune histories beyond rollback capacity: inputs older than that
    // can no longer be rolled back to on the receiving side either.
    for (const f of this.usedInputs.keys()) {
      if (f < frame - this.capacity) this.usedInputs.delete(f);
    }
    for (const f of this.localInputs.keys()) {
      if (f < frame - this.capacity) this.localInputs.delete(f);
    }
    const packet: InputPacket = {
      frame,
      slot: this.localSlot,
      packedBits,
      stateHash: this.hash(),
      history: this.buildHistory(frame),
      acks: [0, 1, 2, 3].map((slot) => this.confirmedThrough(slot as 0 | 1 | 2 | 3)),
    };
    if (this.pendingFill) {
      const knownAcks = this.config.slots
        .filter((s) => s.slot !== this.localSlot && s.controller === 'human')
        .map((s) => this.peerAcks[s.slot])
        .filter((a): a is number => a !== null);
      if (knownAcks.length > 0 && knownAcks.every((a) => a >= this.pendingFill!.to)) {
        this.pendingFill = null;
      } else {
        packet.fillRange = { ...this.pendingFill };
      }
    }
    return packet;
  }

  /**
   * Packet history: the last `redundancy` inputs (loss recovery) plus,
   * when a peer's ack lags behind that window, the oldest unacked chunk
   * (ack + resend). This is what survives a >redundancy-frame stall or
   * a peer entering the match late: the late peer acks 0, and senders
   * replay from frame 1 in chunks until the ack catches up. Peers that
   * have never acked are ignored so a ghost slot cannot force resends
   * forever; their first packet (ack included) arms resend.
   */
  private buildHistory(frame: number): { frame: number; packedBits: number }[] {
    const byFrame = new Map<number, number>();
    for (let f = Math.max(1, frame - this.redundancy + 1); f <= frame; f++) {
      const bits = this.localInputs.get(f);
      if (bits !== undefined) byFrame.set(f, bits);
    }
    const knownAcks = this.config.slots
      .filter((s) => s.slot !== this.localSlot && s.controller === 'human')
      .map((s) => this.peerAcks[s.slot])
      .filter((a): a is number => a !== null);
    if (knownAcks.length > 0) {
      const minAck = Math.min(...knownAcks);
      // Beyond capacity the receiver has no snapshot to roll back to;
      // resending cannot recover it (permanent disconnect / desync),
      // so stop instead of scanning an ever-growing gap every frame.
      if (minAck < frame - this.redundancy && minAck + 1 >= frame - this.capacity) {
        const RESEND_CHUNK = 48;
        let sent = 0;
        for (let f = minAck + 1; f <= frame && sent < RESEND_CHUNK; f++) {
          const bits = this.localInputs.get(f);
          if (bits === undefined) continue; // pruned; receiver will tooOld
          if (!byFrame.has(f)) this.stats.resentInputs++;
          byFrame.set(f, bits);
          sent++;
        }
      }
    }
    return [...byFrame.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([f, packedBits]) => ({ frame: f, packedBits }));
  }

  /**
   * Accept a remote packet (possibly delayed / reordered / duplicated,
   * with redundant history). Rolls back and re-simulates if any newly
   * confirmed input differs from what was predicted for that frame.
   * Returns false if an input arrived too late to roll back to
   * (desync — caller must resync); true otherwise.
   */
  receive(packet: InputPacket): boolean {
    if (packet.slot === this.localSlot) return true;
    const ack = packet.acks?.[this.localSlot];
    if (typeof ack === 'number' && ack > (this.peerAcks[packet.slot] ?? -1)) {
      this.peerAcks[packet.slot] = ack;
    }
    const fillEntries: { frame: number; packedBits: number }[] = [];
    const fill = packet.fillRange;
    if (
      fill &&
      Number.isInteger(fill.from) && Number.isInteger(fill.to) &&
      Number.isInteger(fill.packedBits) &&
      fill.from >= 1 && fill.to >= fill.from && fill.to - fill.from <= 36000
    ) {
      // Frames at/below confirmedThrough are already contiguous; only
      // the unconfirmed tail needs recording.
      const start = Math.max(fill.from, this.confirmedThroughFrame[packet.slot] + 1);
      for (let f = start; f <= fill.to; f++) {
        fillEntries.push({ frame: f, packedBits: fill.packedBits });
      }
    }
    const entries = [
      ...fillEntries,
      ...(packet.history ?? []),
      { frame: packet.frame, packedBits: packet.packedBits },
    ];
    let earliestMismatch = Infinity;
    let ok = true;

    for (const entry of entries) {
      const existing = this.buffer.getPackedInput(entry.frame, packet.slot);
      if (existing !== null) {
        if (existing === entry.packedBits) this.stats.duplicateInputs++;
        continue; // first confirmed input wins; duplicates are inert
      }
      this.buffer.recordInput(entry.frame, packet.slot, unpackInput(entry.packedBits));
      this.trackConfirmed(packet.slot, entry.frame, entry.packedBits);
      this.advanceConfirmedThrough(packet.slot);

      if (entry.frame <= this.frame) {
        const used = this.usedInputs.get(entry.frame)?.[packet.slot];
        if (used !== undefined && used !== entry.packedBits) {
          this.stats.mispredictions++;
          earliestMismatch = Math.min(earliestMismatch, entry.frame);
        }
      }
    }

    if (earliestMismatch !== Infinity) {
      const restored = this.buffer.restoreState(earliestMismatch - 1);
      if (!restored) {
        this.stats.tooOldInputs++;
        ok = false;
      } else {
        const targetFrame = this.frame;
        this.state = restored;
        this.stats.rollbacks++;
        for (let f = earliestMismatch; f <= targetFrame; f++) {
          this.stepFrame(f);
          this.stats.resimulatedFrames++;
        }
      }
    }
    return ok;
  }

  /**
   * Highest frame F such that every input 1..F from `slot` is confirmed.
   * Sent back to peers as packet.acks; senders resend anything older
   * than the redundancy window that is still unacked (Batch 17).
   */
  confirmedThrough(slot: 0 | 1 | 2 | 3): number {
    return this.confirmedThroughFrame[slot];
  }

  // Tracked incrementally: the buffer evicts old inputs, so this cannot
  // be recomputed by scanning from frame 1 after the fact.
  private confirmedThroughFrame: number[] = [0, 0, 0, 0];
  private advanceConfirmedThrough(slot: 0 | 1 | 2 | 3): void {
    while (this.buffer.hasInput(this.confirmedThroughFrame[slot] + 1, slot)) {
      this.confirmedThroughFrame[slot]++;
    }
  }

  private confirmedFrame: number[] = [-1, -1, -1, -1];
  private trackConfirmed(slot: number, frame: number, packedBits: number): void {
    if (frame > this.confirmedFrame[slot]) {
      this.confirmedFrame[slot] = frame;
      this.lastConfirmed[slot] = packedBits;
    }
  }
}

export interface LoopbackOptions {
  /** Base one-way delay in frames. */
  delayFrames?: number;
  /** Extra uniform jitter 0..jitterFrames (causes reordering). */
  jitterFrames?: number;
  /** Probability 0..1 a packet is dropped (history redundancy recovers it). */
  lossRate?: number;
  /** Probability 0..1 a packet is delivered twice. */
  duplicateRate?: number;
  /** Seed for the deterministic impairment RNG. */
  seed?: number;
  localSlot?: 0 | 1 | 2 | 3;
}

/**
 * In-process transport that simulates network impairment deterministically.
 * Packets are delivered when `tick(nowFrame)` reaches their delivery frame.
 * Two instances can be wired peer-to-peer via `connectTo`, or a test can
 * route packets manually. Same seed + same send sequence = same delivery
 * schedule, so failures are reproducible.
 */
export class LoopbackTransport implements NetTransport {
  readonly connected = true;
  readonly localSlot: 0 | 1 | 2 | 3;
  stats = { sent: 0, delivered: 0, dropped: 0, duplicated: 0 };

  private handlers = new Set<(packet: InputPacket) => void>();
  private queue: { deliverAt: number; seq: number; packet: InputPacket }[] = [];
  private seq = 0;
  private rngState: number;
  private peer: LoopbackTransport | null = null;
  private readonly delayFrames: number;
  private readonly jitterFrames: number;
  private readonly lossRate: number;
  private readonly duplicateRate: number;

  constructor(options: LoopbackOptions = {}) {
    this.delayFrames = options.delayFrames ?? 0;
    this.jitterFrames = options.jitterFrames ?? 0;
    this.lossRate = options.lossRate ?? 0;
    this.duplicateRate = options.duplicateRate ?? 0;
    this.localSlot = options.localSlot ?? 0;
    this.rngState = (options.seed ?? 0x9e3779b9) >>> 0;
  }

  private nextRandom(): number {
    // xorshift32 — deterministic across runs/platforms.
    let x = this.rngState;
    x ^= x << 13; x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5; x >>>= 0;
    this.rngState = x;
    return x / 0x100000000;
  }

  /** Wire this transport's sends into the peer's receive queue. */
  connectTo(peer: LoopbackTransport): void {
    this.peer = peer;
  }

  sendInput(packet: InputPacket): void {
    this.stats.sent++;
    const target = this.peer ?? this;
    if (this.nextRandom() < this.lossRate) {
      this.stats.dropped++;
      return;
    }
    const jitter = this.jitterFrames > 0 ? Math.floor(this.nextRandom() * (this.jitterFrames + 1)) : 0;
    const deliverAt = packet.frame + this.delayFrames + jitter;
    target.enqueue(deliverAt, packet);
    if (this.nextRandom() < this.duplicateRate) {
      this.stats.duplicated++;
      target.enqueue(deliverAt + 1, packet);
    }
  }

  private enqueue(deliverAt: number, packet: InputPacket): void {
    this.queue.push({ deliverAt, seq: this.seq++, packet });
  }

  /** Deliver every packet scheduled at or before `nowFrame`, in schedule order. */
  tick(nowFrame: number): void {
    const due = this.queue
      .filter((q) => q.deliverAt <= nowFrame)
      .sort((a, b) => a.deliverAt - b.deliverAt || a.seq - b.seq);
    this.queue = this.queue.filter((q) => q.deliverAt > nowFrame);
    for (const q of due) {
      this.stats.delivered++;
      for (const handler of this.handlers) handler(q.packet);
    }
  }

  get pending(): number {
    return this.queue.length;
  }

  onRemoteInput(handler: (packet: InputPacket) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  disconnect(): void {
    this.handlers.clear();
    this.queue = [];
    this.peer = null;
  }
}

/** @deprecated Use LoopbackTransport. Kept for existing imports. */
export class LoopbackTransportStub implements NetTransport {
  readonly connected = false;
  readonly localSlot: 0 | 1 | 2 | 3 = 0;
  private handlers = new Set<(packet: InputPacket) => void>();
  sendInput(_packet: InputPacket): void {}
  onRemoteInput(handler: (packet: InputPacket) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
  disconnect(): void {
    this.handlers.clear();
  }
}
