/**
 * Firebase room transport (skeleton, interface-isolated).
 *
 * Deployment decision (yae, 2026-12-23): frontend on GitHub Pages
 * (/yougiba/), backend on li cy's Firebase project.
 *
 * Why Realtime Database over Firestore: 60 Hz input packets need the
 * lowest-latency last-write-wins node per player slot, plus onDisconnect
 * presence. Firestore document writes are slower, billed per write, and
 * have no onDisconnect. RTDB layout:
 *
 *   rooms/{roomCode}/
 *     meta:    { hostUid, createdAt, status: 'lobby'|'playing'|'closed',
 *                config: MatchConfig-ish JSON (stage/characters/seed) }
 *     players/{slot}: { uid, name, characterId, ready, online, lastSeen }
 *     inputs/{slot}:  latest InputPacket (overwritten each frame; the
 *                     packet's redundant `history` covers dropped frames)
 *
 * SDK decision: `firebase` is NOT installed yet. This module defines a
 * minimal RTDB-shaped adapter interface so the game compiles and runs
 * locally with zero config. When li cy provides the web config, install
 * `firebase`, implement `createRtdbAdapter()` with
 * firebase/app + firebase/database (initializeApp/getDatabase/ref/set/
 * update/onValue/onDisconnect/serverTimestamp), and pass it in.
 * Config comes from VITE_FIREBASE_* env vars at build time (GitHub Pages
 * build); never commit real credentials to the repo.
 */

import { InputPacket, NetTransport, RollbackSession, SessionSnapshot } from './netcode';
import { FrameInput, MatchConfig } from './types';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

/** Read config from build-time env; null => online play unavailable. */
export function readFirebaseConfig(
  env: Record<string, string | undefined> = import.meta.env ?? {},
): FirebaseWebConfig | null {
  const cfg = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL: env.VITE_FIREBASE_DATABASE_URL,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  if (!cfg.apiKey || !cfg.authDomain || !cfg.databaseURL || !cfg.projectId || !cfg.appId) {
    return null;
  }
  return cfg as FirebaseWebConfig;
}

/**
 * Minimal RTDB-shaped adapter. The real implementation wraps the
 * firebase/database modular SDK; tests can inject an in-memory fake.
 */
export interface RtdbAdapter {
  get(path: string): Promise<unknown>;
  set(path: string, value: unknown): Promise<void>;
  update(path: string, value: Record<string, unknown>): Promise<void>;
  /** Subscribe to value changes; returns unsubscribe. */
  onValue(path: string, handler: (value: unknown) => void): () => void;
  /** Register a write to run when this client disconnects. */
  onDisconnectSet(path: string, value: unknown): void;
}

export interface RoomPlayer {
  slot: 0 | 1 | 2 | 3;
  uid: string;
  name: string;
  characterId: string;
  ready: boolean;
  online: boolean;
}

export interface RoomInfo {
  code: string;
  hostUid: string;
  status: 'lobby' | 'playing' | 'closed';
  players: RoomPlayer[];
  /** True when joinRoom reclaimed this uid's existing slot (Batch 18). */
  reclaimed?: boolean;
  /** Parsed meta, so a rejoining peer can rebuild the match config. */
  meta?: RoomMeta;
}

/**
 * Reconnect handshake (Batch 18), carried in each player's own node —
 * database.rules.json grants players/{slot} writes to that slot's uid
 * with $other validate=true, so no rules change is needed. The
 * snapshot payload is a JSON string: RTDB coerces objects with
 * integer-like keys (skillCooldowns) into arrays, a string round-trips
 * exactly.
 */
export interface ReconnectRequest {
  matchId: number;
  nonce: string;
  requestedAt: number;
}

export interface ReconnectSnapshotMessage {
  matchId: number;
  forSlot: number;
  nonce: string;
  fromSlot: number;
  frame: number;
  hash: number;
  payload: string;
}

/** Host-owned room settings written to rooms/{code}/meta. */
export interface RoomMeta {
  hostUid: string;
  createdAt: number;
  status: 'lobby' | 'playing' | 'closed';
  stageId: string;
  mode: MatchConfig['mode'];
  stocks: number;
  timerMinutes: number;
  itemFrequency: MatchConfig['itemFrequency'];
  /** Increments each match so guests can tell a rematch from the old game. */
  matchId: number;
  /** Character per slot as chosen in the lobby (host snapshots at start). */
  characters: string[];
}

export const DEFAULT_ROOM_META: Omit<RoomMeta, 'hostUid' | 'createdAt'> = {
  status: 'lobby',
  stageId: 'sky_sanctum',
  mode: 'stock',
  stocks: 3,
  timerMinutes: 3,
  itemFrequency: 'normal',
  matchId: 0,
  characters: [],
};

/** Normalize whatever is in RTDB meta into a RoomMeta (old rooms included). */
export function parseRoomMeta(raw: unknown): RoomMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.hostUid !== 'string') return null;
  const cfg = (m.config && typeof m.config === 'object' ? m.config : {}) as Record<string, unknown>;
  const pick = (k: string) => (m[k] !== undefined ? m[k] : cfg[k]);
  const status = pick('status');
  return {
    hostUid: m.hostUid,
    createdAt: typeof m.createdAt === 'number' ? m.createdAt : 0,
    status: status === 'playing' || status === 'closed' ? status : 'lobby',
    stageId: typeof pick('stageId') === 'string' ? (pick('stageId') as string) : DEFAULT_ROOM_META.stageId,
    mode: pick('mode') === 'timed' || pick('mode') === 'team' ? (pick('mode') as MatchConfig['mode']) : 'stock',
    stocks: typeof pick('stocks') === 'number' ? (pick('stocks') as number) : 3,
    timerMinutes: typeof pick('timerMinutes') === 'number' ? (pick('timerMinutes') as number) : 3,
    itemFrequency:
      pick('itemFrequency') === 'off' || pick('itemFrequency') === 'low' || pick('itemFrequency') === 'high'
        ? (pick('itemFrequency') as MatchConfig['itemFrequency'])
        : 'normal',
    matchId: typeof pick('matchId') === 'number' ? (pick('matchId') as number) : 0,
    characters: Array.isArray(pick('characters'))
      ? (pick('characters') as unknown[]).map((c) => (typeof c === 'string' ? c : ''))
      : [],
  };
}

/**
 * Build the identical MatchConfig every peer must simulate. Present
 * players are human slots; empty slots are off. Character choice comes
 * from the host's start snapshot, falling back to the lobby roster.
 */
export function buildOnlineMatchConfig(meta: RoomMeta, players: RoomPlayer[]): MatchConfig {
  const bySlot = new Map(players.map((pl) => [pl.slot, pl]));
  // The host's start snapshot is authoritative for who is in the match:
  // rosters arrive at different times per peer, so deriving human/off
  // from the local roster can make peers simulate different matches
  // (stale roster misses P4; offline ghost stays human). A non-empty
  // snapshot character means the slot plays; '' means it does not.
  // Rooms without a snapshot (pre-start) fall back to the roster.
  const hasSnapshot = meta.characters.some((c) => c !== '');
  const slots = ([0, 1, 2, 3] as const).map((slot) => {
    const pl = bySlot.get(slot);
    const inMatch = hasSnapshot ? !!meta.characters[slot] : !!pl;
    return {
      slot,
      controller: inMatch ? ('human' as const) : ('off' as const),
      characterId: meta.characters[slot] || pl?.characterId || 'pikachu',
      team: slot % 2 === 0 ? ('red' as const) : ('blue' as const),
      aiLevel: 5,
    };
  }) as MatchConfig['slots'];
  return {
    mode: meta.mode,
    stageId: meta.stageId,
    stocks: meta.stocks,
    timerMinutes: meta.timerMinutes,
    itemFrequency: meta.itemFrequency,
    trainingInfiniteHp: false,
    slots,
  };
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRoomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * NetTransport over Firebase RTDB for one room. Input packets overwrite
 * `rooms/{code}/inputs/{slot}`; remote slots are subscribed with onValue.
 * Presence: players/{slot}/online with onDisconnectSet(false).
 */
export class FirebaseRoomTransport implements NetTransport {
  connected = false;
  readonly localSlot: 0 | 1 | 2 | 3;
  private readonly db: RtdbAdapter;
  private readonly roomCode: string;
  private readonly unsubscribers: (() => void)[] = [];
  private lastSentFrame = -1;
  private remoteHandler: ((packet: InputPacket) => void) | null = null;

  constructor(db: RtdbAdapter, roomCode: string, localSlot: 0 | 1 | 2 | 3) {
    this.db = db;
    this.roomCode = roomCode;
    this.localSlot = localSlot;
  }

  private roomPath(sub = ''): string {
    return `rooms/${this.roomCode}${sub ? `/${sub}` : ''}`;
  }

  /**
   * Mark self online, arm onDisconnect, subscribe to remote inputs.
   * Idempotent: re-starting replaces subscriptions instead of stacking
   * duplicates, so resume() can re-arm presence after a network drop
   * (the SDK reconnects subscriptions itself, but the server-side
   * onDisconnect already wrote online=false and nothing set it back).
   */
  start(onRemote: (packet: InputPacket) => void): void {
    this.connected = true;
    this.remoteHandler = onRemote;
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;
    const presencePath = this.roomPath(`players/${this.localSlot}/online`);
    void this.db.set(presencePath, true);
    this.db.onDisconnectSet(presencePath, false);
    for (let slot = 0; slot < 4; slot++) {
      if (slot === this.localSlot) continue;
      const unsub = this.db.onValue(this.roomPath(`inputs/${slot}`), (value) => {
        const packet = value as InputPacket | null;
        if (packet && typeof packet.frame === 'number') onRemote(packet);
      });
      this.unsubscribers.push(unsub);
    }
  }

  /** Restore presence + subscriptions after a drop (same session). */
  resume(): void {
    if (this.remoteHandler) this.start(this.remoteHandler);
  }

  sendInput(packet: InputPacket): void {
    if (!this.connected || packet.frame <= this.lastSentFrame) return;
    this.lastSentFrame = packet.frame;
    void this.db.set(this.roomPath(`inputs/${this.localSlot}`), packet);
  }

  onRemoteInput(handler: (packet: InputPacket) => void): () => void {
    // start() wires subscriptions; this satisfies NetTransport for
    // callers that register separately. Returns a no-op unsubscribe
    // because start() owns the subscription lifecycle.
    this.start(handler);
    return () => undefined;
  }

  /** Watch lobby roster (join/leave/ready/online changes). */
  watchPlayers(handler: (players: RoomPlayer[]) => void): () => void {
    return this.db.onValue(this.roomPath('players'), (value) => {
      const raw = (value ?? {}) as Record<string, Partial<RoomPlayer>>;
      const players = Object.entries(raw)
        .map(([slot, p]) => ({
          slot: Number(slot) as 0 | 1 | 2 | 3,
          uid: p.uid ?? '',
          name: p.name ?? '',
          characterId: p.characterId ?? '',
          ready: !!p.ready,
          online: !!p.online,
        }))
        .sort((a, b) => a.slot - b.slot);
      handler(players);
    });
  }

  /** Watch host-owned meta (stage/rules/status transitions). */
  watchMeta(handler: (meta: RoomMeta | null) => void): () => void {
    return this.db.onValue(this.roomPath('meta'), (value) => handler(parseRoomMeta(value)));
  }

  /** Update own lobby fields (character choice / ready). */
  updateOwnPlayer(patch: Partial<Pick<RoomPlayer, 'characterId' | 'ready' | 'name'>>): void {
    void this.db.update(this.roomPath(`players/${this.localSlot}`), { ...patch });
  }

  /** Host only (enforced by RTDB rules): write stage/rules/status. */
  hostUpdateMeta(patch: Partial<RoomMeta>): void {
    void this.db.update(this.roomPath('meta'), { ...patch });
  }

  /**
   * Ask in-match peers for a resync snapshot (Batch 18). Written to
   * own player node (rules-granted); any peer still in the match may
   * answer, so even the host can rejoin if a guest stayed. Returns
   * the nonce the answer must echo.
   */
  requestReconnect(matchId: number): string {
    const nonce = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    const request: ReconnectRequest = { matchId, nonce, requestedAt: Date.now() };
    void this.db.update(this.roomPath(`players/${this.localSlot}`), {
      online: true,
      reconnectRequest: request,
    });
    return nonce;
  }

  clearReconnectRequest(): void {
    void this.db.update(this.roomPath(`players/${this.localSlot}`), { reconnectRequest: null });
  }

  /** Watch other slots' reconnect requests (in-match peers answer). */
  watchReconnectRequests(
    handler: (requests: { slot: 0 | 1 | 2 | 3; request: ReconnectRequest }[]) => void,
  ): () => void {
    return this.db.onValue(this.roomPath('players'), (value) => {
      const raw = (value ?? {}) as Record<string, { reconnectRequest?: unknown }>;
      const requests: { slot: 0 | 1 | 2 | 3; request: ReconnectRequest }[] = [];
      for (const [slotKey, p] of Object.entries(raw)) {
        const slot = Number(slotKey) as 0 | 1 | 2 | 3;
        if (slot === this.localSlot) continue;
        const r = p?.reconnectRequest as Partial<ReconnectRequest> | undefined;
        if (r && typeof r.matchId === 'number' && typeof r.nonce === 'string') {
          requests.push({
            slot,
            request: { matchId: r.matchId, nonce: r.nonce, requestedAt: r.requestedAt ?? 0 },
          });
        }
      }
      handler(requests);
    });
  }

  /** Answer a reconnect request with this session's snapshot. */
  publishReconnectSnapshot(
    request: { slot: 0 | 1 | 2 | 3; request: ReconnectRequest },
    snapshot: SessionSnapshot,
  ): void {
    const message: ReconnectSnapshotMessage = {
      matchId: request.request.matchId,
      forSlot: request.slot,
      nonce: request.request.nonce,
      fromSlot: this.localSlot,
      frame: snapshot.frame,
      hash: snapshot.hash,
      payload: JSON.stringify(snapshot),
    };
    void this.db.update(this.roomPath(`players/${this.localSlot}`), {
      reconnectSnapshot: message,
    });
  }

  /**
   * Watch for a snapshot answering our request (matching nonce +
   * forSlot). Parses and shape-checks the payload; the caller still
   * hash-verifies via RollbackSession.fromSnapshot before starting.
   */
  watchReconnectSnapshot(
    nonce: string,
    handler: (snapshot: SessionSnapshot, message: ReconnectSnapshotMessage) => void,
  ): () => void {
    return this.db.onValue(this.roomPath('players'), (value) => {
      const raw = (value ?? {}) as Record<string, { reconnectSnapshot?: unknown }>;
      for (const p of Object.values(raw)) {
        const m = p?.reconnectSnapshot as Partial<ReconnectSnapshotMessage> | undefined;
        if (!m || m.nonce !== nonce || m.forSlot !== this.localSlot) continue;
        if (typeof m.payload !== 'string') continue;
        try {
          const snapshot = JSON.parse(m.payload) as SessionSnapshot;
          if (snapshot.frame === m.frame && snapshot.hash === m.hash) {
            handler(snapshot, m as ReconnectSnapshotMessage);
            return;
          }
        } catch {
          // Corrupt payload: keep waiting for another peer's answer.
        }
      }
    });
  }

  /**
   * Leave the room: mark self offline; the host also closes the room so
   * guests stop waiting. Player node is kept (rules only allow own-slot
   * writes) but online=false is the presence signal.
   */
  leave(isHost: boolean): void {
    if (isHost) this.hostUpdateMeta({ status: 'closed' });
    this.disconnect();
  }

  disconnect(): void {
    this.connected = false;
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;
    void this.db.set(this.roomPath(`players/${this.localSlot}/online`), false);
  }
}

/**
 * Create a room as host (slot 0). Retries on code collision.
 *
 * Writes are split into players/0 then meta: database.rules.json only
 * grants .write on meta / players/{slot} / inputs/{slot}, and RTDB
 * rules do not authorize a parent write from child grants, so a single
 * set(rooms/{code}) is PERMISSION_DENIED. Player first keeps the room
 * invisible to joinRoom (which requires meta) until fully created; if
 * an orphaned players/0 from a failed attempt blocks the slot, the
 * write is denied by rules and we retry with a fresh code.
 */
export async function createRoom(
  db: RtdbAdapter,
  host: { uid: string; name: string; characterId: string },
  matchConfig: Record<string, unknown>,
): Promise<RoomInfo> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRoomCode();
    const existing = await db.get(`rooms/${code}/meta`);
    if (existing) continue;
    const player: RoomPlayer = { slot: 0, ...host, ready: false, online: true };
    try {
      await db.set(`rooms/${code}/players/0`, player);
      await db.set(`rooms/${code}/meta`, {
        hostUid: host.uid,
        createdAt: Date.now(),
        ...DEFAULT_ROOM_META,
        ...(matchConfig as Partial<RoomMeta>),
      });
    } catch {
      continue; // slot/meta taken by a colliding room; try a new code
    }
    return { code, hostUid: host.uid, status: 'lobby', players: [player] };
  }
  throw new Error('createRoom: could not allocate a room code');
}

/**
 * Join an existing room; assigns the first free slot (max 4 players).
 * Batch 18 reclaim: if this uid already owns a slot, take that slot
 * back (presence online, character/ready preserved) — in the lobby
 * and mid-match alike. Rules already allow it (players/{slot} write
 * requires the slot uid to match auth.uid). A different uid still
 * cannot join a started or full room, and nobody reclaims a closed
 * room. Note the uid is the anonymous-auth uid: same browser/device
 * keeps it across reloads; a new device gets a new uid and cannot
 * reclaim (by design — no account system yet).
 */
export async function joinRoom(
  db: RtdbAdapter,
  code: string,
  guest: { uid: string; name: string; characterId: string },
): Promise<RoomInfo> {
  // Retry: two guests racing for the same slot — rules deny the loser
  // (slot uid mismatch), so re-read and take the next free slot.
  for (let attempt = 0; attempt < 4; attempt++) {
    const room = (await db.get(`rooms/${code}`)) as {
      meta?: { hostUid: string; status: RoomInfo['status'] };
      players?: Record<string, RoomPlayer>;
    } | null;
    if (!room?.meta) throw new Error(`joinRoom: room ${code} not found`);
    if (room.meta.status === 'closed') throw new Error(`joinRoom: room ${code} is closed`);
    const existingEntry = Object.entries(room.players ?? {}).find(([, p]) => p.uid === guest.uid);
    if (existingEntry) {
      const slot = Number(existingEntry[0]) as 0 | 1 | 2 | 3;
      await db.update(`rooms/${code}/players/${slot}`, { online: true });
      const players = Object.values(room.players ?? {})
        .map((p) => (Number(p.slot) === slot ? { ...p, slot, online: true } : p))
        .sort((a, b) => a.slot - b.slot);
      return {
        code,
        hostUid: room.meta.hostUid,
        status: room.meta.status,
        players,
        reclaimed: true,
        meta: parseRoomMeta(room.meta) ?? undefined,
      };
    }
    if (room.meta.status !== 'lobby') throw new Error(`joinRoom: room ${code} already started`);
    const taken = new Set(Object.keys(room.players ?? {}).map(Number));
    const slot = ([0, 1, 2, 3] as const).find((s) => !taken.has(s));
    if (slot === undefined) throw new Error(`joinRoom: room ${code} is full`);
    const player: RoomPlayer = { slot, ...guest, ready: false, online: true };
    try {
      await db.set(`rooms/${code}/players/${slot}`, player);
    } catch {
      continue;
    }
    const players = [...Object.values(room.players ?? {}), player].sort((a, b) => a.slot - b.slot);
    return {
      code,
      hostUid: room.meta.hostUid,
      status: room.meta.status,
      players,
      meta: parseRoomMeta(room.meta) ?? undefined,
    };
  }
  throw new Error(`joinRoom: room ${code} slot contention`);
}

/**
 * Glue: drive a RollbackSession over a transport.
 * Returns a per-frame function the game loop calls with local input;
 * remote packets feed session.receiveRemote automatically.
 */
export function attachSession(
  session: RollbackSession,
  transport: FirebaseRoomTransport,
): (localInput: FrameInput) => void {
  transport.start((packet) => session.receive(packet));
  return (localInput: FrameInput) => {
    const packet = session.advance(localInput);
    transport.sendInput(packet);
  };
}

/**
 * Entry point for the UI. Returns null when Firebase env config is
 * absent (local/AI play must keep working) or no adapter was provided
 * (SDK not installed yet) — callers show "online unavailable" instead
 * of crashing.
 */
export function createFirebaseTransport(
  roomCode: string,
  localSlot: 0 | 1 | 2 | 3,
  adapter?: RtdbAdapter,
): FirebaseRoomTransport | null {
  if (!readFirebaseConfig() || !adapter) return null;
  return new FirebaseRoomTransport(adapter, roomCode, localSlot);
}
