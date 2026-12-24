/**
 * Online match flow test (Batch 14) with an in-memory RTDB fake:
 * host creates room -> guest joins -> character/stage sync via meta ->
 * host starts (status playing) -> both build identical config ->
 * RollbackSessions exchange inputs through FirebaseRoomTransport ->
 * hashes match -> guest leaves / host closes.
 */
import {
  FirebaseRoomTransport,
  RtdbAdapter,
  RoomMeta,
  RoomPlayer,
  buildOnlineMatchConfig,
  createRoom,
  joinRoom,
  parseRoomMeta,
} from '../src/core/firebaseTransport';
import { RollbackSession } from '../src/core/netcode';
import { EMPTY_INPUT, FrameInput } from '../src/core/types';

let failures = 0;
function check(name: string, cond: boolean, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`);
  if (!cond) failures++;
}

/** Minimal RTDB fake: path tree + onValue listeners + onDisconnect. */
class FakeRtdb implements RtdbAdapter {
  root: Record<string, unknown> = {};
  private listeners = new Map<string, Set<(v: unknown) => void>>();
  private disconnectWrites: [string, unknown][] = [];
  writePaths: string[] = [];

  private parts(path: string) {
    return path.split('/').filter(Boolean);
  }
  private read(path: string): unknown {
    let node: unknown = this.root;
    for (const p of this.parts(path)) {
      if (!node || typeof node !== 'object') return null;
      node = (node as Record<string, unknown>)[p];
    }
    return node === undefined ? null : structuredClone(node);
  }
  private write(path: string, value: unknown) {
    const ps = this.parts(path);
    let node = this.root as Record<string, unknown>;
    for (const p of ps.slice(0, -1)) {
      if (!node[p] || typeof node[p] !== 'object') node[p] = {};
      node = node[p] as Record<string, unknown>;
    }
    node[ps[ps.length - 1]] = structuredClone(value);
    // Notify listeners on this path and ancestors.
    for (const [lp, handlers] of this.listeners) {
      if (path === lp || path.startsWith(`${lp}/`) || lp.startsWith(`${path}/`)) {
        const v = this.read(lp);
        for (const h of handlers) h(structuredClone(v));
      }
    }
  }
  async get(path: string) {
    return this.read(path);
  }
  async set(path: string, value: unknown) {
    this.writePaths.push(path);
    this.write(path, value);
  }
  async update(path: string, value: Record<string, unknown>) {
    this.writePaths.push(path);
    const cur = (this.read(path) ?? {}) as Record<string, unknown>;
    this.write(path, { ...cur, ...value });
  }
  onValue(path: string, handler: (value: unknown) => void) {
    if (!this.listeners.has(path)) this.listeners.set(path, new Set());
    this.listeners.get(path)!.add(handler);
    handler(this.read(path));
    return () => this.listeners.get(path)?.delete(handler);
  }
  onDisconnectSet(path: string, value: unknown) {
    this.writePaths.push(path);
    this.disconnectWrites.push([path, value]);
  }
  simulateDisconnect() {
    for (const [p, v] of this.disconnectWrites) this.write(p, v);
    this.disconnectWrites = [];
  }
}

async function main() {
  const db = new FakeRtdb();

  // Host creates, guest joins.
  const hostRoom = await createRoom(db, { uid: 'host', name: 'H', characterId: 'pikachu' }, {});
  check('room code 6 chars', hostRoom.code.length === 6, hostRoom.code);
  const guestRoom = await joinRoom(db, hostRoom.code, { uid: 'guest', name: 'G', characterId: 'avocado' });
  check('guest slot 1', guestRoom.players.find((p) => p.uid === 'guest')?.slot === 1);

  const hostT = new FirebaseRoomTransport(db, hostRoom.code, 0);
  const guestT = new FirebaseRoomTransport(db, hostRoom.code, 1);

  let hostPlayers: RoomPlayer[] = [];
  const guestMetaBox: { current: RoomMeta | null } = { current: null };
  hostT.watchPlayers((p) => (hostPlayers = p));
  guestT.watchMeta((m) => (guestMetaBox.current = m));

  // Character pick + ready + host stage sync through meta/players.
  guestT.updateOwnPlayer({ characterId: 'spiderman', ready: true });
  hostT.updateOwnPlayer({ ready: true });
  hostT.hostUpdateMeta({ stageId: 'solar_foundry' });
  await Promise.resolve();
  check('guest character synced', hostPlayers.find((p) => p.slot === 1)?.characterId === 'spiderman');
  check('stage synced to guest', guestMetaBox.current?.stageId === 'solar_foundry');
  check('meta still lobby', guestMetaBox.current?.status === 'lobby');

  // Host starts: status playing + character snapshot + matchId.
  const characters = [0, 1, 2, 3].map(
    (slot) => hostPlayers.find((p) => p.slot === slot)?.characterId ?? '',
  );
  hostT.hostUpdateMeta({ status: 'playing', matchId: (guestMetaBox.current?.matchId ?? 0) + 1, characters });
  await Promise.resolve();
  check('guest sees playing', guestMetaBox.current?.status === 'playing' && guestMetaBox.current?.matchId === 1);

  // Joining after start is rejected.
  let rejected = false;
  try {
    await joinRoom(db, hostRoom.code, { uid: 'late', name: 'L', characterId: 'pikachu' });
  } catch {
    rejected = true;
  }
  check('late join rejected', rejected);

  // Both peers build identical config from meta + roster.
  const meta = parseRoomMeta(await db.get(`rooms/${hostRoom.code}/meta`))!;
  const hostCfg = buildOnlineMatchConfig(meta, hostPlayers);
  const guestCfg = buildOnlineMatchConfig(guestMetaBox.current!, hostPlayers);
  check('identical config', JSON.stringify(hostCfg) === JSON.stringify(guestCfg));
  check(
    'config slots/stage',
    hostCfg.stageId === 'solar_foundry' &&
      hostCfg.slots[0].characterId === 'pikachu' &&
      hostCfg.slots[1].characterId === 'spiderman' &&
      hostCfg.slots[2].controller === 'off',
  );

  // Input sync through transports + rollback sessions.
  const hostSession = new RollbackSession(hostCfg, 0);
  const guestSession = new RollbackSession(guestCfg, 1);
  hostT.start((pkt) => hostSession.receive(pkt));
  guestT.start((pkt) => guestSession.receive(pkt));

  const script = (frame: number, slot: number): FrameInput => ({
    ...EMPTY_INPUT,
    moveX: frame % 90 < 45 ? 1 : -1,
    jump: frame % 70 === slot * 10,
    skill1: frame % 55 === slot * 7,
    skill2: frame % 130 === 20 + slot,
  });
  for (let f = 1; f <= 600; f++) {
    hostT.sendInput(hostSession.advance(script(f, 0)));
    guestT.sendInput(guestSession.advance(script(f, 1)));
  }
  check('hashes match after 600f', hostSession.hash() === guestSession.hash(),
    `${hostSession.hash()} vs ${guestSession.hash()}`);
  check('frames aligned', hostSession.frame === 600 && guestSession.frame === 600);
  check('inputs confirmed', hostSession.confirmedThrough(1) >= 599 && guestSession.confirmedThrough(0) >= 599);

  // Guest leaves -> presence offline; host closes room.
  guestT.leave(false);
  await Promise.resolve();
  check('guest offline after leave', hostPlayers.find((p) => p.slot === 1)?.online === false);
  hostT.leave(true);
  await Promise.resolve();
  check('room closed by host leave', guestMetaBox.current?.status === 'closed');

  // onDisconnect presence write is armed.
  const db2 = new FakeRtdb();
  const room2 = await createRoom(db2, { uid: 'h2', name: 'H', characterId: 'pikachu' }, {});
  const t2 = new FirebaseRoomTransport(db2, room2.code, 0);
  let roster: RoomPlayer[] = [];
  t2.watchPlayers((p) => (roster = p));
  t2.start(() => undefined);
  db2.simulateDisconnect();
  check('onDisconnect marks offline', roster.find((p) => p.slot === 0)?.online === false);

  // Rules-path audit (Batch 16): every write must land on a path
  // database.rules.json grants .write on — meta, players/{slot}
  // (+/online presence), inputs/{slot}. A write to rooms/{code}
  // itself is PERMISSION_DENIED under the published rules.
  const allowed = /^rooms\/[A-Z0-9]{6}\/(meta|players\/[0-3](\/online)?|inputs\/[0-3])$/;
  const badPaths = [...db.writePaths, ...db2.writePaths].filter((p) => !allowed.test(p));
  check('all writes on rules-granted paths', badPaths.length === 0, badPaths.join(','));
  check('createRoom splits players/0 + meta writes',
    db.writePaths.includes(`rooms/${hostRoom.code}/players/0`) &&
    db.writePaths.includes(`rooms/${hostRoom.code}/meta`));

  // ---- Batch 17: 4-player full flow with staggered start ----
  // P4 enters the match 45 frames after the others (meta propagation /
  // slow device). Without ack+resend, P4 permanently misses frames
  // 1..33 of everyone else (history only carries 12) and desyncs.
  const db4 = new FakeRtdb();
  const room4 = await createRoom(db4, { uid: 'p0', name: 'P1', characterId: 'pikachu' }, {});
  await joinRoom(db4, room4.code, { uid: 'p1', name: 'P2', characterId: 'cinnamoroll' });
  await joinRoom(db4, room4.code, { uid: 'p2', name: 'P3', characterId: 'spiderman' });
  const p4Room = await joinRoom(db4, room4.code, { uid: 'p3', name: 'P4', characterId: 'avocado' });
  check('4p: fourth player slot 3', p4Room.players.find((p) => p.uid === 'p3')?.slot === 3);
  let fullRejected = false;
  try {
    await joinRoom(db4, room4.code, { uid: 'p4', name: 'P5', characterId: 'pikachu' });
  } catch {
    fullRejected = true;
  }
  check('4p: fifth player rejected (room full)', fullRejected);

  const transports4 = ([0, 1, 2, 3] as const).map(
    (slot) => new FirebaseRoomTransport(db4, room4.code, slot),
  );
  let roster4: RoomPlayer[] = [];
  let meta4: RoomMeta | null = null;
  transports4[0].watchPlayers((p) => (roster4 = p));
  transports4[0].watchMeta((m) => (meta4 = m));
  const chars4 = [0, 1, 2, 3].map(
    (slot) => roster4.find((p) => p.slot === slot)?.characterId ?? '',
  );
  transports4[0].hostUpdateMeta({ status: 'playing', matchId: 1, characters: chars4 });
  await Promise.resolve();

  // Config authority: a peer whose roster is stale (has not seen P4 yet)
  // and a peer whose roster still lists an offline ghost must both build
  // the identical config from the host snapshot.
  const staleRoster = roster4.filter((p) => p.slot !== 3);
  const cfgStale = buildOnlineMatchConfig(meta4!, staleRoster);
  const cfgFull = buildOnlineMatchConfig(meta4!, roster4);
  check('4p: stale-roster peer builds identical config',
    JSON.stringify(cfgStale) === JSON.stringify(cfgFull) &&
    cfgStale.slots[3].controller === 'human');
  const ghostMeta: RoomMeta = { ...meta4!, characters: ['pikachu', 'cinnamoroll', '', 'avocado'] };
  const cfgGhost = buildOnlineMatchConfig(ghostMeta, roster4);
  check('4p: offline ghost slot is off in config', cfgGhost.slots[2].controller === 'off');

  const sessions4 = ([0, 1, 2, 3] as const).map(
    (slot) => new RollbackSession(cfgFull, slot),
  );
  for (const slot of [0, 1, 2] as const) {
    transports4[slot].start((pkt) => sessions4[slot].receive(pkt));
  }
  const script4 = (frame: number, slot: number): FrameInput => ({
    ...EMPTY_INPUT,
    moveX: (frame + slot * 30) % 100 < 50 ? 1 : -1,
    jump: frame % 65 === slot * 13,
    skill1: frame % 50 === slot * 11,
    skill2: frame % 120 === 25 + slot * 7,
    skill3: frame % 200 === 40 + slot * 17,
  });
  // Ticks 1..645: P1-P3 advance every tick; P4's transport+session only
  // start at tick 46, then P4 advances alone until it reaches frame 645.
  for (let tick = 1; tick <= 645; tick++) {
    for (const slot of [0, 1, 2] as const) {
      transports4[slot].sendInput(sessions4[slot].advance(script4(tick, slot)));
    }
    if (tick === 46) transports4[3].start((pkt) => sessions4[3].receive(pkt));
    if (tick >= 46) {
      const f = sessions4[3].frame + 1;
      transports4[3].sendInput(sessions4[3].advance(script4(f, 3)));
    }
  }
  while (sessions4[3].frame < 645) {
    const f = sessions4[3].frame + 1;
    transports4[3].sendInput(sessions4[3].advance(script4(f, 3)));
  }
  check('4p: all peers at frame 645', sessions4.every((s) => s.frame === 645),
    sessions4.map((s) => s.frame).join(','));
  const hashes4 = sessions4.map((s) => s.hash());
  check('4p: all hashes match after staggered start',
    hashes4.every((h) => h === hashes4[0]), hashes4.join(','));
  check('4p: every remote input confirmed on every peer',
    sessions4.every((s, slot) =>
      [0, 1, 2, 3].every((r) => r === slot || s.confirmedThrough(r as 0 | 1 | 2 | 3) >= 645)),
    sessions4.map((s, slot) =>
      [0, 1, 2, 3].filter((r) => r !== slot).map((r) => s.confirmedThrough(r as 0 | 1 | 2 | 3)).join('/'),
    ).join(' '));
  check('4p: no too-old inputs', sessions4.every((s) => s.stats.tooOldInputs === 0));

  // ---- Batch 18: disconnect / reconnect back into the same match ----
  // Lobby reclaim: same uid retakes its slot instead of consuming a
  // new one; a different uid gets the next free slot, not the ghost's.
  const dbR = new FakeRtdb();
  const roomR = await createRoom(dbR, { uid: 'rh', name: 'H', characterId: 'pikachu' }, {});
  await joinRoom(dbR, roomR.code, { uid: 'rg', name: 'G', characterId: 'avocado' });
  const rgT = new FirebaseRoomTransport(dbR, roomR.code, 1);
  rgT.disconnect(); // presence offline, slot kept
  await Promise.resolve();
  const reclaimLobby = await joinRoom(dbR, roomR.code, { uid: 'rg', name: 'G', characterId: 'pikachu' });
  check('reconnect: lobby reclaim same slot',
    reclaimLobby.reclaimed === true &&
    reclaimLobby.players.find((p) => p.uid === 'rg')?.slot === 1 &&
    reclaimLobby.players.find((p) => p.uid === 'rg')?.online === true &&
    reclaimLobby.players.find((p) => p.uid === 'rg')?.characterId === 'avocado' &&
    reclaimLobby.players.length === 2);
  const third = await joinRoom(dbR, roomR.code, { uid: 'r3', name: 'T', characterId: 'spiderman' });
  check('reconnect: different uid gets next free slot',
    third.reclaimed !== true && third.players.find((p) => p.uid === 'r3')?.slot === 2);

  // Presence resume in-page: disconnect -> offline, resume -> online
  // and input subscription live again (no duplicate delivery).
  let resumeRoster: RoomPlayer[] = [];
  const rhT = new FirebaseRoomTransport(dbR, roomR.code, 0);
  rhT.watchPlayers((p) => (resumeRoster = p));
  let resumePackets = 0;
  rhT.start(() => resumePackets++);
  rhT.disconnect();
  await Promise.resolve();
  check('reconnect: disconnect marks offline',
    resumeRoster.find((p) => p.slot === 0)?.online === false);
  rhT.resume();
  await Promise.resolve();
  check('reconnect: resume restores presence',
    resumeRoster.find((p) => p.slot === 0)?.online === true);
  const rgSession = new RollbackSession(buildOnlineMatchConfig(
    { ...parseRoomMeta(await dbR.get(`rooms/${roomR.code}/meta`))!, characters: ['pikachu', 'avocado', 'spiderman', ''] },
    reclaimLobby.players,
  ), 1);
  rgT.start(() => undefined);
  rgT.sendInput(rgSession.advance({ ...EMPTY_INPUT, moveX: 1 }));
  check('reconnect: inputs flow after resume', resumePackets === 1, `${resumePackets}`);

  // Mid-match reclaim + snapshot resync. Guest drops at frame 400,
  // host plays on alone to 800 (absence 400f > 240f rollback
  // capacity, so ack+resend alone cannot recover), guest rejoins
  // with the same uid, requests a snapshot, host answers, both
  // continue to 1100 with matching hashes.
  const dbM = new FakeRtdb();
  const roomM = await createRoom(dbM, { uid: 'mh', name: 'H', characterId: 'pikachu' }, {});
  await joinRoom(dbM, roomM.code, { uid: 'mg', name: 'G', characterId: 'cinnamoroll' });
  const mhT = new FirebaseRoomTransport(dbM, roomM.code, 0);
  const mgT = new FirebaseRoomTransport(dbM, roomM.code, 1);
  let rosterM: RoomPlayer[] = [];
  mhT.watchPlayers((p) => (rosterM = p));
  const charsM = [0, 1, 2, 3].map((slot) => rosterM.find((p) => p.slot === slot)?.characterId ?? '');
  mhT.hostUpdateMeta({ status: 'playing', matchId: 1, characters: charsM });
  await Promise.resolve();
  const metaM = parseRoomMeta(await dbM.get(`rooms/${roomM.code}/meta`))!;
  const cfgM = buildOnlineMatchConfig(metaM, rosterM);
  const mhSession = new RollbackSession(cfgM, 0);
  let mgSession: RollbackSession | null = new RollbackSession(cfgM, 1);
  mhT.start((pkt) => mhSession.receive(pkt));
  mgT.start((pkt) => mgSession?.receive(pkt));
  const scriptM = (frame: number, slot: number): FrameInput => ({
    ...EMPTY_INPUT,
    moveX: (frame + slot * 40) % 90 < 45 ? 1 : -1,
    jump: frame % 70 === slot * 10,
    skill1: frame % 55 === slot * 7,
    skill2: frame % 130 === 20 + slot,
  });
  for (let f = 1; f <= 400; f++) {
    mhT.sendInput(mhSession.advance(scriptM(f, 0)));
    mgT.sendInput(mgSession.advance(scriptM(f, 1)));
  }
  check('reconnect: synced before drop', mhSession.hash() === mgSession.hash());
  // Guest vanishes (tab closed): transport + session discarded.
  mgT.disconnect();
  mgSession = null;
  await Promise.resolve();
  check('reconnect: guest offline mid-match',
    rosterM.find((p) => p.slot === 1)?.online === false);
  for (let f = 401; f <= 800; f++) {
    mhT.sendInput(mhSession.advance(scriptM(f, 0)));
  }
  check('reconnect: host predicted through absence',
    mhSession.frame === 800 && mhSession.confirmedThrough(1) === 400);

  // Stranger still cannot join a started match; same uid reclaims.
  let strangerRejected = false;
  try {
    await joinRoom(dbM, roomM.code, { uid: 'stranger', name: 'S', characterId: 'pikachu' });
  } catch {
    strangerRejected = true;
  }
  check('reconnect: stranger rejected from started match', strangerRejected);
  const reclaimMatch = await joinRoom(dbM, roomM.code, { uid: 'mg', name: 'G', characterId: 'pikachu' });
  check('reconnect: mid-match reclaim slot 1',
    reclaimMatch.reclaimed === true && reclaimMatch.status === 'playing' &&
    reclaimMatch.players.find((p) => p.uid === 'mg')?.slot === 1 &&
    reclaimMatch.meta?.matchId === 1);

  // Snapshot handshake: host answers the request (renderer does this
  // in-game; here wired the same way).
  const answered = new Set<string>();
  mhT.watchReconnectRequests((requests) => {
    for (const req of requests) {
      if (req.request.matchId !== 1 || answered.has(req.request.nonce)) continue;
      answered.add(req.request.nonce);
      mhT.publishReconnectSnapshot(req, mhSession.exportSnapshot());
    }
  });
  const mgT2 = new FirebaseRoomTransport(dbM, roomM.code, 1);
  let snapshotPayloadBytes = 0;
  // Request first, then watch: onValue fires immediately with the
  // current value, so an answer published in between is not missed.
  const nonce = mgT2.requestReconnect(1);
  const snapshot = await new Promise<import('../src/core/netcode').SessionSnapshot>((resolve) => {
    mgT2.watchReconnectSnapshot(nonce, (snap, msg) => {
      snapshotPayloadBytes = msg.payload.length;
      resolve(snap);
    });
  });
  check('reconnect: snapshot at host frame 800', snapshot.frame === 800,
    `${snapshotPayloadBytes}B payload`);
  mgT2.clearReconnectRequest();

  // Tampered snapshot must be rejected, genuine one adopted.
  let tamperRejected = false;
  try {
    RollbackSession.fromSnapshot(cfgM, 1, { ...snapshot, hash: snapshot.hash ^ 1 });
  } catch {
    tamperRejected = true;
  }
  check('reconnect: tampered snapshot rejected', tamperRejected);
  const mgSession2 = RollbackSession.fromSnapshot(cfgM, 1, snapshot);
  check('reconnect: adopted snapshot hash matches host',
    mgSession2.hash() === mhSession.hash() && mgSession2.frame === 800);
  mgT2.start((pkt) => mgSession2.receive(pkt));
  for (let f = 801; f <= 1100; f++) {
    mhT.sendInput(mhSession.advance(scriptM(f, 0)));
    mgT2.sendInput(mgSession2.advance(scriptM(f, 1)));
  }
  check('reconnect: hashes match after resync + 300f',
    mhSession.hash() === mgSession2.hash(),
    `${mhSession.hash()} vs ${mgSession2.hash()}`);
  check('reconnect: absence fill confirmed on host',
    mhSession.confirmedThrough(1) >= 1100, `${mhSession.confirmedThrough(1)}`);
  check('reconnect: host inputs confirmed on guest',
    mgSession2.confirmedThrough(0) >= 1100, `${mgSession2.confirmedThrough(0)}`);
  check('reconnect: no too-old inputs either side',
    mhSession.stats.tooOldInputs === 0 && mgSession2.stats.tooOldInputs === 0);
  check('reconnect: guest back online',
    rosterM.find((p) => p.slot === 1)?.online === true);

  // Closed room cannot be reclaimed even by its own players.
  mhT.leave(true);
  await Promise.resolve();
  let closedRejected = false;
  try {
    await joinRoom(dbM, roomM.code, { uid: 'mg', name: 'G', characterId: 'pikachu' });
  } catch {
    closedRejected = true;
  }
  check('reconnect: closed room reclaim rejected', closedRejected);

  // 4-player reconnect: P4 drops at 645, others play to 1000, P4
  // reclaims + snapshot-resyncs, all four continue to 1300. The
  // fillRange must confirm P4's absence on every peer, not just host.
  transports4[3].disconnect();
  await Promise.resolve();
  for (let f = 646; f <= 1000; f++) {
    for (const slot of [0, 1, 2] as const) {
      transports4[slot].sendInput(sessions4[slot].advance(script4(f, slot)));
    }
  }
  const reclaim4 = await joinRoom(db4, room4.code, { uid: 'p3', name: 'P4', characterId: 'pikachu' });
  check('4p reconnect: reclaim slot 3 mid-match',
    reclaim4.reclaimed === true && reclaim4.status === 'playing');
  const answered4 = new Set<string>();
  transports4[0].watchReconnectRequests((requests) => {
    for (const req of requests) {
      if (req.request.matchId !== 1 || answered4.has(req.request.nonce)) continue;
      answered4.add(req.request.nonce);
      transports4[0].publishReconnectSnapshot(req, sessions4[0].exportSnapshot());
    }
  });
  const p4T2 = new FirebaseRoomTransport(db4, room4.code, 3);
  const nonce4 = p4T2.requestReconnect(1);
  const snapshot4 = await new Promise<import('../src/core/netcode').SessionSnapshot>((resolve) => {
    p4T2.watchReconnectSnapshot(nonce4, (snap) => resolve(snap));
  });
  p4T2.clearReconnectRequest();
  const p4Session2 = RollbackSession.fromSnapshot(cfgFull, 3, snapshot4);
  check('4p reconnect: snapshot frame 1000', p4Session2.frame === 1000);
  p4T2.start((pkt) => p4Session2.receive(pkt));
  for (let f = 1001; f <= 1300; f++) {
    for (const slot of [0, 1, 2] as const) {
      transports4[slot].sendInput(sessions4[slot].advance(script4(f, slot)));
    }
    p4T2.sendInput(p4Session2.advance(script4(f, 3)));
  }
  const hashes4r = [...sessions4.slice(0, 3).map((s) => s.hash()), p4Session2.hash()];
  check('4p reconnect: all hashes match at 1300',
    hashes4r.every((h) => h === hashes4r[0]), hashes4r.join(','));
  check('4p reconnect: P4 absence confirmed on every peer',
    sessions4.slice(0, 3).every((s) => s.confirmedThrough(3) >= 1300),
    sessions4.slice(0, 3).map((s) => s.confirmedThrough(3)).join('/'));
  check('4p reconnect: all inputs confirmed on P4',
    [0, 1, 2].every((r) => p4Session2.confirmedThrough(r as 0 | 1 | 2) >= 1300));
  check('4p reconnect: no too-old inputs',
    sessions4.slice(0, 3).every((s) => s.stats.tooOldInputs === 0) &&
    p4Session2.stats.tooOldInputs === 0);

  // Rules-path audit for reconnect writes: request/snapshot/clear all
  // land on players/{own slot} updates — already rules-granted.
  const badReconnectPaths = [...dbR.writePaths, ...dbM.writePaths, ...db4.writePaths]
    .filter((p) => !allowed.test(p));
  check('reconnect: all writes on rules-granted paths',
    badReconnectPaths.length === 0, badReconnectPaths.join(','));

  console.log(failures === 0 ? 'ONLINE FLOW OK' : `ONLINE FLOW FAILURES: ${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
