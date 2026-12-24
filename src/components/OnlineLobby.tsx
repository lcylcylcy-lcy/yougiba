import React, { useEffect, useRef, useState } from 'react';
import { getCharacters } from '../characters/registry';
import { initOnline } from '../core/firebaseAdapter';
import {
  FirebaseRoomTransport,
  RoomMeta,
  RoomPlayer,
  buildOnlineMatchConfig,
  createRoom,
  joinRoom,
} from '../core/firebaseTransport';
import { SessionSnapshot } from '../core/netcode';
import { MatchConfig } from '../core/types';
import { STAGES } from '../stages/registry';

export interface OnlineStart {
  config: MatchConfig;
  transport: FirebaseRoomTransport;
  localSlot: 0 | 1 | 2 | 3;
  code: string;
  isHost: boolean;
  matchId: number;
  /** Present when rejoining a match in progress (Batch 18). */
  snapshot?: SessionSnapshot;
}

/**
 * Smash-style online room lobby: create/join by 6-char code, pick a
 * character, host picks the stage and starts; meta status 'playing'
 * moves every peer into the same match. Leaving marks presence
 * offline; host leaving closes the room.
 */
export default function OnlineLobby({
  onClose,
  onStart,
}: {
  onClose: () => void;
  onStart: (start: OnlineStart) => void;
}) {
  const [status, setStatus] = useState('建立或加入房間開始線上對戰');
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [meta, setMeta] = useState<RoomMeta | null>(null);
  const [mySlot, setMySlot] = useState<0 | 1 | 2 | 3>(0);
  const [isHost, setIsHost] = useState(false);
  const [characterId, setCharacterId] = useState('pikachu');
  const [ready, setReady] = useState(false);
  const transportRef = useRef<FirebaseRoomTransport | null>(null);
  const startedMatchRef = useRef(-1);
  const playersRef = useRef<RoomPlayer[]>([]);
  playersRef.current = players;
  const [awaitingReconnect, setAwaitingReconnect] = useState(false);
  const awaitingReconnectRef = useRef(false);
  const reconnectCleanupRef = useRef<(() => void) | null>(null);

  // Leave cleanly if the lobby unmounts before a match starts.
  useEffect(
    () => () => {
      reconnectCleanupRef.current?.();
      if (startedMatchRef.current < 0) transportRef.current?.leave(isHostRef.current);
    },
    [],
  );
  const isHostRef = useRef(false);
  isHostRef.current = isHost;

  // meta status -> playing: every peer builds the identical config and
  // enters the match (host snapshot of characters included in meta).
  useEffect(() => {
    if (!meta || meta.status !== 'playing' || !transportRef.current || !code) return;
    // Rejoining mid-match: wait for the snapshot handshake instead of
    // starting a fresh frame-0 session that can never sync.
    if (awaitingReconnectRef.current) return;
    if (startedMatchRef.current === meta.matchId) return;
    startedMatchRef.current = meta.matchId;
    onStart({
      config: buildOnlineMatchConfig(meta, playersRef.current),
      transport: transportRef.current,
      localSlot: mySlot,
      code,
      isHost,
      matchId: meta.matchId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  useEffect(() => {
    if (meta?.status === 'closed') setStatus('房主已離開，房間關閉。');
  }, [meta?.status]);

  async function setup(create: boolean) {
    setStatus('連線中…');
    const session = await initOnline();
    if (!session) {
      setStatus('線上功能暫時無法使用（登入或網路問題），本機模式照常可玩。');
      return;
    }
    try {
      const me = { uid: session.uid, name: '玩家', characterId };
      const room = create
        ? await createRoom(session.adapter, me, {})
        : await joinRoom(session.adapter, joinCode.trim().toUpperCase(), me);
      const slot = room.players.find((p) => p.uid === session.uid)?.slot ?? 0;
      const transport = new FirebaseRoomTransport(session.adapter, room.code, slot);
      transportRef.current = transport;
      const rejoiningMatch = !create && room.reclaimed === true && room.status === 'playing';
      if (rejoiningMatch) {
        awaitingReconnectRef.current = true;
        setAwaitingReconnect(true);
      }
      transport.watchPlayers(setPlayers);
      transport.watchMeta(setMeta);
      setMySlot(slot);
      setIsHost(room.hostUid === session.uid);
      setCode(room.code);
      const myPlayer = room.players.find((p) => p.uid === session.uid);
      if (myPlayer?.characterId) setCharacterId(myPlayer.characterId);
      if (rejoiningMatch && room.meta) {
        // Same uid reclaimed its slot mid-match: ask a peer still in
        // the match for a snapshot, then enter at that frame.
        const roomMeta = room.meta;
        setStatus(`已回到 P${slot + 1} 位置，正在向對局中的玩家同步進度…`);
        const nonce = transport.requestReconnect(roomMeta.matchId);
        let done = false;
        const timer = window.setTimeout(() => {
          if (done) return;
          done = true;
          unwatch();
          transport.clearReconnectRequest();
          awaitingReconnectRef.current = false;
          setAwaitingReconnect(false);
          setStatus('同步逾時：對局中可能已沒有玩家在線（或對方版本太舊）。可離開房間重新開始。');
        }, 12000);
        const unwatch = transport.watchReconnectSnapshot(nonce, (snapshot) => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          unwatch();
          transport.clearReconnectRequest();
          awaitingReconnectRef.current = false;
          setAwaitingReconnect(false);
          startedMatchRef.current = roomMeta.matchId;
          onStart({
            config: buildOnlineMatchConfig(roomMeta, playersRef.current.length ? playersRef.current : room.players),
            transport,
            localSlot: slot,
            code: room.code,
            isHost: room.hostUid === session.uid,
            matchId: roomMeta.matchId,
            snapshot,
          });
        });
        reconnectCleanupRef.current = () => {
          window.clearTimeout(timer);
          unwatch();
        };
      } else {
        setStatus(
          create
            ? '房間已建立，把代碼給朋友加入'
            : room.reclaimed
              ? `已回到原房間 P${slot + 1} 位置`
              : '已加入房間，選角色後按準備',
        );
      }
    } catch (err) {
      setStatus(`失敗：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function pickCharacter(id: string) {
    setCharacterId(id);
    transportRef.current?.updateOwnPlayer({ characterId: id });
  }

  function toggleReady() {
    const next = !ready;
    setReady(next);
    transportRef.current?.updateOwnPlayer({ ready: next, characterId });
  }

  function hostStart() {
    if (!transportRef.current || !meta) return;
    // Snapshot only online players: an offline ghost slot must be 'off'
    // in every peer's config (buildOnlineMatchConfig trusts this).
    const characters = [0, 1, 2, 3].map(
      (slot) => players.find((p) => p.slot === slot && p.online)?.characterId ?? '',
    );
    transportRef.current.hostUpdateMeta({
      status: 'playing',
      matchId: meta.matchId + 1,
      characters,
    });
  }

  const onlineCount = players.filter((p) => p.online).length;
  const allReady = players.length >= 2 && players.every((p) => !p.online || p.ready || p.slot === mySlot);

  return (
    <div className="screen-in absolute inset-0 z-40 flex items-center justify-center bg-[#050d1f]/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-sm border border-white/15 rounded-[28px] bg-[#0f1c38] p-6 text-white shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
        <div className="mb-1 text-2xl font-black">線上對戰</div>
        <p className="mb-4 text-xs text-zinc-300">{status}</p>
        {code && (
          <div className="mb-4 bg-yellow-300 py-2 text-center text-3xl font-black tracking-[0.3em] text-black">
            {code}
          </div>
        )}
        {players.length > 0 && (
          <ul className="mb-4 space-y-1 text-sm">
            {players.map((p) => (
              <li key={p.slot}>
                P{p.slot + 1}・{getCharacters().find((c) => c.id === p.characterId)?.name ?? p.characterId}・
                {p.online ? (p.ready ? '準備完成' : '在線') : '離線'}
                {p.slot === mySlot ? '（你）' : ''}
              </li>
            ))}
          </ul>
        )}

        {code && awaitingReconnect ? (
          <p className="mb-3 text-center text-sm font-black text-yellow-300">同步對局進度中…</p>
        ) : code ? (
          <>
            <div className="mb-3 grid grid-cols-4 gap-2">
              {getCharacters().map((c) => (
                <button
                  key={c.id}
                  onClick={() => pickCharacter(c.id)}
                  className={`border border-white/15 rounded-2xl py-2 text-xs font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)] ${
                    characterId === c.id ? 'bg-yellow-300 text-black' : 'bg-[#17294d] text-white'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            {isHost && meta && (
              <div className="mb-3 grid grid-cols-3 gap-2">
                {STAGES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => transportRef.current?.hostUpdateMeta({ stageId: st.id })}
                    className={`border border-white/15 rounded-2xl py-2 text-xs font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)] ${
                      meta.stageId === st.id ? 'bg-[#2081f5] text-white' : 'bg-[#17294d] text-white'
                    }`}
                  >
                    {st.name}
                  </button>
                ))}
              </div>
            )}
            {!isHost && meta && (
              <p className="mb-3 text-xs text-zinc-300">
                地圖：{STAGES.find((s) => s.id === meta.stageId)?.name ?? meta.stageId}（房主決定）
              </p>
            )}
            <button
              onClick={toggleReady}
              className={`mb-2 w-full border border-white/15 rounded-2xl py-3 font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)] ${
                ready ? 'bg-zinc-600 text-white' : 'bg-emerald-500 text-white'
              }`}
            >
              {ready ? '取消準備' : '準備'}
            </button>
            {isHost && (
              <button
                onClick={hostStart}
                disabled={onlineCount < 2}
                className="mb-2 w-full border border-white/15 rounded-2xl bg-[#1689ff] py-3 font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)] disabled:opacity-40"
              >
                {onlineCount < 2 ? '等待玩家加入…' : allReady ? '開始對戰！' : '開始對戰（有人未準備）'}
              </button>
            )}
          </>
        ) : (
          <>
            <button
              onClick={() => void setup(true)}
              className="mb-2 w-full border border-white/15 rounded-2xl bg-[#1689ff] py-3 font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              建立房間
            </button>
            <div className="mb-3 flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="輸入 6 碼房間代碼"
                maxLength={6}
                className="min-w-0 flex-1 border border-white/15 rounded-2xl bg-white px-3 py-2 font-black tracking-widest text-black"
              />
              <button
                onClick={() => void setup(false)}
                className="border border-white/15 rounded-2xl bg-[#2081f5] px-4 py-2 font-black shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
              >
                加入
              </button>
            </div>
          </>
        )}
        <button
          onClick={() => {
            reconnectCleanupRef.current?.();
            reconnectCleanupRef.current = null;
            awaitingReconnectRef.current = false;
            transportRef.current?.leave(isHost);
            transportRef.current = null;
            onClose();
          }}
          className="w-full py-2 text-sm font-bold text-zinc-300"
        >
          {code ? '離開房間' : '返回'}
        </button>
      </div>
    </div>
  );
}
