/**
 * Real Firebase RTDB adapter (Batch 13).
 * Public web config provided by 牧師/li cy (project yougiba-67c5b).
 * Web apiKey is a public identifier, not a secret; access control is
 * RTDB rules + Auth. Env vars (VITE_FIREBASE_*) override defaults.
 * RTDB is currently locked to authenticated users, so we sign in
 * anonymously; if Auth/anonymous sign-in is not enabled or network
 * fails, initOnline() resolves null and local play keeps working.
 */
import { FirebaseWebConfig, RtdbAdapter, readFirebaseConfig } from './firebaseTransport';

const DEFAULT_CONFIG: FirebaseWebConfig = {
  apiKey: 'AIzaSyCdNEwUTxGzVPOwqWR1_Z9M0tWqsFYqsLM',
  authDomain: 'yougiba-67c5b.firebaseapp.com',
  databaseURL: 'https://yougiba-67c5b-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'yougiba-67c5b',
  storageBucket: 'yougiba-67c5b.firebasestorage.app',
  messagingSenderId: '258603052533',
  appId: '1:258603052533:web:3c839c431731f6ee60c4bc',
};

export interface OnlineSession {
  uid: string;
  adapter: RtdbAdapter;
}

/** Lazily load firebase SDK (keeps it out of the initial bundle). */
export async function initOnline(): Promise<OnlineSession | null> {
  try {
    const config = readFirebaseConfig() ?? DEFAULT_CONFIG;
    const [{ initializeApp, getApps }, authMod, dbMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/database'),
    ]);
    const app = getApps()[0] ?? initializeApp(config);
    const auth = authMod.getAuth(app);
    let uid = auth.currentUser?.uid;
    if (!uid) {
      const cred = await authMod.signInAnonymously(auth);
      uid = cred.user.uid;
    }
    const db = dbMod.getDatabase(app);
    const adapter: RtdbAdapter = {
      async get(path) {
        const snap = await dbMod.get(dbMod.ref(db, path));
        return snap.exists() ? snap.val() : null;
      },
      async set(path, value) {
        await dbMod.set(dbMod.ref(db, path), value);
      },
      async update(path, value) {
        await dbMod.update(dbMod.ref(db, path), value);
      },
      onValue(path, handler) {
        return dbMod.onValue(dbMod.ref(db, path), (snap) => handler(snap.val()));
      },
      onDisconnectSet(path, value) {
        void dbMod.onDisconnect(dbMod.ref(db, path)).set(value);
      },
    };
    return { uid, adapter };
  } catch (err) {
    console.warn('[online] Firebase unavailable, local play only:', err);
    return null;
  }
}
