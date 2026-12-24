/**
 * Batch 15: REAL Firebase two-client live test.
 *
 * Two independent Firebase apps (host + guest) sign in anonymously to
 * project yougiba-67c5b, then exercise the exact production code paths
 * (createRoom / joinRoom / FirebaseRoomTransport) against the live RTDB:
 * room create/join, roster + meta subscription sync, input packet sync
 * both ways, rules negative test (guest cannot write host's inputs),
 * leave/close cleanup. Run: npm run test:firebase-live
 *
 * Leaves the test room behind with meta.status='closed' and both players
 * offline (rules intentionally forbid deleting other players' nodes).
 */
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, signOut } from 'firebase/auth';
import { getDatabase, ref, get, set, update, onValue, onDisconnect } from 'firebase/database';
import {
  createRoom, joinRoom, FirebaseRoomTransport,
  type RtdbAdapter,
} from '../src/core/firebaseTransport';
import type { InputPacket } from '../src/core/netcode';

// Public web config (same defaults as src/core/firebaseAdapter.ts).
const CONFIG = {
  apiKey: 'AIzaSyCdNEwUTxGzVPOwqWR1_Z9M0tWqsFYqsLM',
  authDomain: 'yougiba-67c5b.firebaseapp.com',
  databaseURL: 'https://yougiba-67c5b-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'yougiba-67c5b',
  storageBucket: 'yougiba-67c5b.firebasestorage.app',
  messagingSenderId: '258603052533',
  appId: '1:258603052533:web:3c839c431731f6ee60c4bc',
};

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { passed++; console.log(`  PASS ${name}${detail ? ` (${detail})` : ''}`); }
  else { failed++; console.log(`  FAIL ${name}${detail ? ` (${detail})` : ''}`); }
}

function waitFor<T>(label: string, timeoutMs: number, probe: () => T | null | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = () => {
      const v = probe();
      if (v !== null && v !== undefined) return resolve(v);
      if (Date.now() - t0 > timeoutMs) return reject(new Error(`timeout waiting: ${label}`));
      setTimeout(tick, 100);
    };
    tick();
  });
}

interface Client { app: FirebaseApp; uid: string; adapter: RtdbAdapter }

async function makeClient(name: string): Promise<Client> {
  const app = initializeApp(CONFIG, name);
  const auth = getAuth(app);
  const cred = await signInAnonymously(auth);
  const db = getDatabase(app);
  const adapter: RtdbAdapter = {
    async get(path) {
      const snap = await get(ref(db, path));
      return snap.exists() ? snap.val() : null;
    },
    async set(path, value) { await set(ref(db, path), value); },
    async update(path, value) { await update(ref(db, path), value); },
    onValue(path, handler) {
      return onValue(ref(db, path), (snap) => handler(snap.val()));
    },
    onDisconnectSet(path, value) { void onDisconnect(ref(db, path)).set(value); },
  };
  return { app, uid: cred.user.uid, adapter };
}

async function main() {
  console.log('== Firebase live two-client test (yougiba-67c5b RTDB) ==');
  const host = await makeClient('live-host');
  check('host anonymous sign-in', !!host.uid, `uid ${host.uid.slice(0, 8)}…`);
  const guest = await makeClient('live-guest');
  check('guest anonymous sign-in', !!guest.uid && guest.uid !== host.uid, `uid ${guest.uid.slice(0, 8)}…`);

  // --- create + join via production code ---
  const room = await createRoom(host.adapter,
    { uid: host.uid, name: 'LiveHost', characterId: 'pikachu' }, {});
  check('createRoom', /^[A-Z0-9]{6}$/.test(room.code), `code ${room.code}`);

  const hostTransport = new FirebaseRoomTransport(host.adapter, room.code, 0);
  let hostRoster: string[] = [];
  const unsubRoster = hostTransport.watchPlayers((players) => {
    hostRoster = players.map((p) => `${p.slot}:${p.name}:${p.online ? 'on' : 'off'}`);
  });

  const joined = await joinRoom(guest.adapter, room.code,
    { uid: guest.uid, name: 'LiveGuest', characterId: 'cinnamoroll' });
  check('joinRoom assigns slot 1', joined.players.some((p) => p.slot === 1 && p.uid === guest.uid));

  await waitFor('host sees guest in roster', 10000,
    () => (hostRoster.some((r) => r.startsWith('1:LiveGuest')) ? hostRoster : null));
  check('host roster subscription sees guest', true, hostRoster.join(', '));

  // --- meta sync: host starts match, guest observes ---
  const guestTransport = new FirebaseRoomTransport(guest.adapter, room.code, 1);
  let guestMetaStatus = '';
  const unsubMeta = guestTransport.watchMeta((meta) => { guestMetaStatus = meta?.status ?? ''; });
  hostTransport.hostUpdateMeta({ status: 'playing', matchId: 1, characters: ['pikachu', 'cinnamoroll'] });
  await waitFor('guest sees status=playing', 10000, () => (guestMetaStatus === 'playing' ? true : null));
  check('meta sync host->guest (status=playing)', true);

  // --- input sync both ways via transports ---
  const hostReceived: InputPacket[] = [];
  const guestReceived: InputPacket[] = [];
  hostTransport.start((p) => hostReceived.push(p));
  guestTransport.start((p) => guestReceived.push(p));
  for (let f = 0; f < 30; f++) {
    hostTransport.sendInput({ frame: f, slot: 0, packedBits: 100 + f, history: [{ frame: f, packedBits: 100 + f }] });
    guestTransport.sendInput({ frame: f, slot: 1, packedBits: 200 + f, history: [{ frame: f, packedBits: 200 + f }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await waitFor('guest receives host inputs', 10000,
    () => (guestReceived.some((p) => p.frame === 29 && p.packedBits === 129) ? true : null));
  check('input sync host->guest (frame 29)', true, `${guestReceived.length} packets`);
  await waitFor('host receives guest inputs', 10000,
    () => (hostReceived.some((p) => p.frame === 29 && p.packedBits === 229) ? true : null));
  check('input sync guest->host (frame 29)', true, `${hostReceived.length} packets`);

  // --- rules negative test: guest must not write host's inputs/meta ---
  let deniedInputs = false;
  try {
    await guest.adapter.set(`rooms/${room.code}/inputs/0`, { frame: 999, slot: 0, packedBits: 0 });
  } catch (e) { deniedInputs = /PERMISSION_DENIED/i.test(String(e)); }
  check('rules: guest cannot write host inputs', deniedInputs);

  let deniedMeta = false;
  try {
    await guest.adapter.update(`rooms/${room.code}/meta`, { status: 'closed' });
  } catch (e) { deniedMeta = /PERMISSION_DENIED/i.test(String(e)); }
  check('rules: guest cannot write meta', deniedMeta);

  // --- leave / close cleanup ---
  guestTransport.leave(false);
  hostTransport.leave(true);
  await new Promise((r) => setTimeout(r, 1500));
  const finalRoom = (await host.adapter.get(`rooms/${room.code}`)) as {
    meta?: { status?: string };
    players?: Record<string, { online?: boolean }>;
  } | null;
  check('host leave closes room', finalRoom?.meta?.status === 'closed', `status=${finalRoom?.meta?.status}`);
  check('both players offline after leave',
    finalRoom?.players?.['0']?.online === false && finalRoom?.players?.['1']?.online === false);

  unsubRoster();
  unsubMeta();
  await signOut(getAuth(host.app)).catch(() => undefined);
  await signOut(getAuth(guest.app)).catch(() => undefined);
  await deleteApp(host.app).catch(() => undefined);
  await deleteApp(guest.app).catch(() => undefined);

  console.log(`\n== ${passed} passed, ${failed} failed ==`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nLIVE TEST ERROR:', err?.code ?? '', err?.message ?? err);
  console.error('Diagnosis hints: auth/operation-not-allowed = anonymous sign-in not enabled;');
  console.error('PERMISSION_DENIED on createRoom = rules not published or room-root write denied;');
  console.error('network errors = RTDB URL/region unreachable from this environment.');
  process.exit(2);
});
