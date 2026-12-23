/**
 * Pluggable Netcode & Rollback Abstraction Layer (4-Player Ready).
 */

import { EMPTY_INPUT, FrameInput, GameStateSnapshot, packInput, unpackInput } from './types';

export interface InputPacket {
  frame: number;
  slot: 0 | 1 | 2 | 3;
  packedBits: number;
  stateHash?: number;
}

export interface NetTransport {
  readonly connected: boolean;
  readonly localSlot: 0 | 1 | 2 | 3;
  sendInput(packet: InputPacket): void;
  onRemoteInput(handler: (packet: InputPacket) => void): () => void;
  disconnect(): void;
}

export function computeStateHash(state: GameStateSnapshot): number {
  let hash = 2166136261;
  const mix = (n: number) => {
    const v = Math.round(n * 100);
    hash ^= v & 0xffff;
    hash = Math.imul(hash, 16777619);
  };
  mix(state.frame);
  mix(state.rngState);
  for (const f of state.fighters) {
    if (!f.active) continue;
    mix(f.x);
    mix(f.y);
    mix(f.vx);
    mix(f.vy);
    mix(f.damagePercent);
    mix(f.stocks);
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

export class RollbackBuffer {
  private readonly capacity: number;
  private snapshots = new Map<number, GameStateSnapshot>();
  private inputs = new Map<number, [number, number, number, number]>();

  constructor(capacity = 120) {
    this.capacity = capacity;
  }

  saveState(state: GameStateSnapshot): void {
    this.snapshots.set(state.frame, cloneSnapshot(state));
    const oldest = state.frame - this.capacity;
    if (oldest >= 0) {
      this.snapshots.delete(oldest);
      this.inputs.delete(oldest);
    }
  }

  recordInput(frame: number, slot: 0 | 1 | 2 | 3, input: FrameInput): void {
    const blank = packInput(EMPTY_INPUT);
    const tuple = this.inputs.get(frame) ?? [blank, blank, blank, blank];
    tuple[slot] = packInput(input);
    this.inputs.set(frame, tuple);
  }

  getInput(frame: number, slot: 0 | 1 | 2 | 3): FrameInput | null {
    const tuple = this.inputs.get(frame);
    if (!tuple) return null;
    return unpackInput(tuple[slot]);
  }

  restoreState(frame: number): GameStateSnapshot | null {
    const snap = this.snapshots.get(frame);
    return snap ? cloneSnapshot(snap) : null;
  }

  clear(): void {
    this.snapshots.clear();
    this.inputs.clear();
  }
}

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
