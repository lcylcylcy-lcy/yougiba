import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BookOpen, Flame, Music, Play, Shield, Swords, Timer, Users, Volume2, VolumeX, Wrench } from 'lucide-react';
import { CombatHud } from './components/CombatHud';
import { MobileControls } from './components/MobileControls';
import type { OnlineStart } from './components/OnlineLobby';
import { getCharacters } from './characters/registry';
import { GameMode, MatchConfig } from './core/types';
import { loadSettings, saveSettings } from './core/settings';
import { STAGES } from './stages/registry';
import { GameSceneManager, HudStateSnapshot } from './game/renderer';
import { preloadPaperArt } from './game/paperArt';

// Off-title screens + Firebase lobby load on demand, not in first paint.
const CharacterEncyclopedia = lazy(() => import('./components/CharacterEncyclopedia').then(m => ({ default: m.CharacterEncyclopedia })));
const CharacterSelect = lazy(() => import('./components/CharacterSelect').then(m => ({ default: m.CharacterSelect })));
const DevDrawer = lazy(() => import('./components/DevDrawer').then(m => ({ default: m.DevDrawer })));
const ResultsScreen = lazy(() => import('./components/ResultsScreen').then(m => ({ default: m.ResultsScreen })));
const SkillShowcase = lazy(() => import('./components/SkillShowcase').then(m => ({ default: m.SkillShowcase })));
const StageSelect = lazy(() => import('./components/StageSelect').then(m => ({ default: m.StageSelect })));
const OnlineLobby = lazy(() => import('./components/OnlineLobby'));

type Screen = 'title' | 'char_select' | 'stage_select' | 'playing' | 'results' | 'encyclopedia';

function makeDefaultConfig(): MatchConfig {
  const chars = getCharacters();
  const c0 = chars[0]?.id ?? 'pikachu';
  const c1 = chars[1]?.id ?? 'cinnamoroll';
  const c2 = chars[2]?.id ?? 'spiderman';
  const c3 = chars[3]?.id ?? 'avocado';
  return {
    mode: 'stock',
    stageId: 'sky_sanctum',
    stocks: 3,
    timerMinutes: 3,
    itemFrequency: 'normal',
    trainingInfiniteHp: false,
    slots: [
      { slot: 0, controller: 'human', characterId: c0, team: 'red', aiLevel: 5 },
      { slot: 1, controller: 'ai', characterId: c1, team: 'blue', aiLevel: 5 },
      { slot: 2, controller: 'ai', characterId: c2, team: 'red', aiLevel: 4 },
      { slot: 3, controller: 'ai', characterId: c3, team: 'blue', aiLevel: 4 },
    ],
  };
}

function loadPersisted() {
  return loadSettings(
    typeof window !== 'undefined' ? window.localStorage : null,
    getCharacters().map((c) => c.id),
    STAGES.map((s) => s.id)
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const managerRef = useRef<GameSceneManager | null>(null);

  const [screen, setScreen] = useState<Screen>('title');
  const [config, setConfig] = useState<MatchConfig>(() => loadPersisted().config ?? makeDefaultConfig());
  const [hud, setHud] = useState<HudStateSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineSlot, setOnlineSlot] = useState<0 | 1 | 2 | 3 | null>(null);
  const [showHitboxes, setShowHitboxes] = useState(false);
  const [slowMo, setSlowMo] = useState(false);
  const [muted, setMuted] = useState(() => loadPersisted().muted);
  const [musicEnabled, setMusicEnabled] = useState(() => loadPersisted().musicEnabled);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(
    () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [contextLost, setContextLost] = useState(false);
  const [perfText, setPerfText] = useState<string | null>(null);

  // Perf overlay (F3 in-game or ?perf=1): poll manager stats at 2Hz.
  useEffect(() => {
    const id = window.setInterval(() => {
      const mgr = managerRef.current;
      if (!mgr?.perfOverlay) {
        setPerfText((prev) => (prev === null ? prev : null));
        return;
      }
      const p = mgr.getPerfSnapshot();
      setPerfText(
        `${p.fps.toFixed(0)} fps · avg ${p.avgMs.toFixed(1)}ms · p95 ${p.p95Ms.toFixed(1)}ms · worst ${p.worstMs.toFixed(0)}ms · draw ${p.drawCalls} · tri ${(p.triangles / 1000).toFixed(0)}k · fx ${p.particles}`
      );
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const screenRef = useRef<Screen>('title');
  screenRef.current = screen;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const mgr = new GameSceneManager(
      el,
      config,
      (snap) => {
        setHud(snap);
        if (snap.phase === 'match_over' && screenRef.current === 'playing') {
          setScreen('results');
        }
      },
      (lost) => setContextLost(lost)
    );
    managerRef.current = mgr;
    mgr.audio.setMuted(muted);
    mgr.audio.setMusicEnabled(musicEnabled);

    return () => {
      mgr.dispose();
      managerRef.current = null;
    };
    // Mount 3D engine once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Warm character original-art PNGs in idle time (encyclopedia/select
  // portraits then appear instantly instead of loading on open).
  useEffect(() => {
    const warm = () => preloadPaperArt(getCharacters().map((c) => c.rig.modelArchetype));
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: object) => number }).requestIdleCallback;
    if (ric) ric(warm, { timeout: 2500 });
    else window.setTimeout(warm, 1200);
  }, []);

  // Persist audio + last local match setup (never an online match config)
  useEffect(() => {
    if (onlineSlot !== null) return;
    saveSettings(typeof window !== 'undefined' ? window.localStorage : null, { muted, musicEnabled, config });
  }, [muted, musicEnabled, config, onlineSlot]);

  // ESC pause shortcut during gameplay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && screenRef.current === 'playing') {
        if (devOpen) {
          setDevOpen(false);
          return;
        }
        setPaused((p) => {
          const next = !p;
          managerRef.current?.setPaused(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [devOpen]);

  const unlockAudio = () => managerRef.current?.audio.unlock();
  const playClick = () => {
    unlockAudio();
    managerRef.current?.audio.playClick();
  };

  const applyConfig = (next: MatchConfig) => {
    setConfig(next);
    managerRef.current?.updateConfig(next, screen === 'title');
  };

  const openMode = (mode: GameMode) => {
    playClick();
    const next = { ...config, mode };
    setConfig(next);
    managerRef.current?.updateConfig(next, false);
    managerRef.current?.setSceneViewMode('char_preview', next.slots[0].characterId);
    setScreen('char_select');
  };

  const openCharSelect = () => {
    playClick();
    setPaused(false);
    managerRef.current?.setPaused(false);
    managerRef.current?.setSceneViewMode('char_preview', config.slots[0].characterId);
    setScreen('char_select');
  };

  const openStageSelect = () => {
    playClick();
    setPaused(false);
    managerRef.current?.setPaused(false);
    managerRef.current?.setSceneViewMode('battle');
    setScreen('stage_select');
  };

  const openEncyclopedia = (focusId?: string) => {
    playClick();
    setPaused(false);
    setShowcaseOpen(false);
    managerRef.current?.setPaused(false);
    managerRef.current?.setSceneViewMode('encyclopedia', focusId ?? config.slots[0].characterId);
    setScreen('encyclopedia');
  };

  const startMatch = () => {
    unlockAudio();
    setPaused(false);
    setDevOpen(false);
    managerRef.current?.updateConfig(config, false);
    managerRef.current?.startMatch();
    setScreen('playing');
  };

  const startOnline = (start: OnlineStart) => {
    unlockAudio();
    setOnlineOpen(false);
    setOnlineSlot(start.localSlot);
    setPaused(false);
    setConfig(start.config);
    managerRef.current?.updateConfig(start.config, false);
    managerRef.current?.startOnlineMatch(start.transport, start.localSlot, {
      matchId: start.matchId,
      snapshot: start.snapshot,
    });
    setScreen('playing');
  };

  const backToTitle = () => {
    playClick();
    setPaused(false);
    setDevOpen(false);
    setOnlineSlot(null);
    managerRef.current?.returnToAttract();
    setScreen('title');
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    managerRef.current?.audio.setMuted(next);
  };

  const toggleMusic = () => {
    unlockAudio();
    const next = !musicEnabled;
    setMusicEnabled(next);
    managerRef.current?.audio.setMusicEnabled(next);
    if (next) managerRef.current?.audio.startMusic();
  };

  const toggleHitboxes = () => {
    const next = !showHitboxes;
    setShowHitboxes(next);
    managerRef.current?.setShowHitboxes(next);
  };

  const toggleSlowMo = () => {
    const next = !slowMo;
    setSlowMo(next);
    managerRef.current?.setSlowMo(next);
  };

  const toggleInfiniteHp = () => {
    const next = { ...config, trainingInfiniteHp: !config.trainingInfiniteHp };
    setConfig(next);
    managerRef.current?.updateConfig(next, false);
  };

  return (
    <Suspense fallback={<div className="absolute inset-0 z-40 flex items-center justify-center bg-[#081426]/70 text-white text-sm font-black">載入中…</div>}>
    <div className="game-root relative overflow-hidden bg-[#081426] select-none font-sans">
      {/* Persistent Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Context Lost Recovery Banner */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 text-white p-6 text-center">
          <div className="border-[4px] border-yellow-300 bg-[#0f1c38] p-6 max-w-sm">
            <div className="text-xl font-black text-sky-200 mb-2">繪圖內容已中斷</div>
            <p className="text-xs text-zinc-300">WebGL 正在嘗試自動復原，請稍候...</p>
          </div>
        </div>
      )}

      {/* Portrait phones: ask to rotate (landscape-only layout) */}
      <div className="rotate-prompt absolute inset-0 z-[60] flex-col items-center justify-center gap-4 bg-[#0b0e14] text-white text-center p-8">
        <div className="text-5xl" aria-hidden>⟳</div>
        <div className="text-2xl font-black">請橫屏遊玩</div>
        <p className="text-sm text-zinc-300">把手機轉橫。</p>
      </div>

      {perfText && (
        <div className="pointer-events-none absolute top-2 left-2 z-[70] bg-black/70 text-emerald-300 font-mono text-[11px] px-2 py-1 rounded">
          {perfText}
        </div>
      )}

      {/* TITLE SCREEN — Live 4-Player 3D Demo Behind Bold Console Logo */}
      {screen === 'title' && (
        <div className="title-screen pointer-events-none absolute inset-0 flex flex-col justify-between p-5 sm:p-8 overflow-y-auto">
          {/* Top-right Audio & Dev Buttons */}
          <div className="title-topbar pointer-events-auto flex items-center justify-end gap-2 shrink-0">
            <button
              onClick={toggleMusic}
              title={musicEnabled ? '關閉音樂' : '開啟音樂'}
              className={`w-10 h-10 flex items-center justify-center border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] ${
                musicEnabled ? 'bg-yellow-300 text-black' : 'bg-[#17294d] text-zinc-200'
              }`}
            >
              <Music className="w-4 h-4" strokeWidth={2.6} />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? '取消靜音' : '靜音'}
              className="w-10 h-10 flex items-center justify-center bg-white hover:bg-zinc-100 text-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                playClick();
                setDevOpen(true);
              }}
              title="開發者 / 操作指南"
              className="w-10 h-10 flex items-center justify-center bg-white hover:bg-zinc-100 text-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              <Wrench className="w-4 h-4" />
            </button>
          </div>

          {/* Center-Left Hero Title Emblem + Slanted Console Menu */}
          <div className="title-hero flex flex-col lg:flex-row items-center lg:items-end justify-between gap-8 max-w-6xl w-full mx-auto mb-2 sm:mb-6 min-h-0">
            {/* Bold Original Game Logo */}
            <div className="title-brand text-center lg:text-left shrink min-w-0">
              <h1
                className="game-logo font-black tracking-tight leading-[1.05] text-white"
                style={{
                  textShadow: '0 6px 0 rgba(10,40,90,.9), 0 14px 34px rgba(22,137,255,.45)',
                }}
              >
                優級吧！
              </h1>
            </div>

            {/* Slanted Mode Launcher Stack */}
            <div className="title-menu pointer-events-auto flex flex-col gap-3 w-full max-w-[320px]">
              <button
                onClick={() => openMode('stock')}
                className="group flex items-center justify-between px-6 py-4 bg-[#1689ff] hover:bg-[#3aa0ff] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] transition-transform hover:-translate-x-1 active:translate-y-0.5"
              >
                <div className="flex items-center gap-3">
                  <Flame className="w-6 h-6 text-white fill-white" />
                  <div className="text-left">
                    <div className="text-xl font-black tracking-wide">命數亂鬥</div>
                    <div className="text-[10px] font-bold text-sky-100">1~4人</div>
                  </div>
                </div>
                <Play className="w-5 h-5 fill-white text-white" />
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => openMode('timed')}
                  className="flex items-center justify-center gap-2 px-4 py-3 bg-[#2081f5] hover:bg-[#3b82f6] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black text-sm hover:-translate-y-0.5 transition-transform"
                >
                  <Timer className="w-4 h-4" />
                  <span>計時賽</span>
                </button>
                <button
                  onClick={() => openMode('team')}
                  className="flex items-center justify-center gap-2 px-4 py-3 bg-[#f59e0b] hover:bg-[#ffb800] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black text-sm hover:-translate-y-0.5 transition-transform"
                >
                  <Users className="w-4 h-4" />
                  <span>團隊戰</span>
                </button>
              </div>

              <button
                onClick={() => { playClick(); setOnlineOpen(true); }}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-[#09aa61] hover:bg-[#0ac470] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black text-sm tracking-wide hover:-translate-y-0.5 transition-transform"
              >
                <Users className="w-4 h-4 text-sky-200" />
                <span>線上對戰</span>
              </button>

              <button
                onClick={() => openEncyclopedia()}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-[#f59e0b] hover:bg-[#ffb800] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black text-sm tracking-wide hover:-translate-y-0.5 transition-transform"
              >
                <BookOpen className="w-4 h-4 text-sky-200" />
                <span>角色圖鑑</span>
              </button>

              <button
                onClick={() => {
                  playClick();
                  setDevOpen(true);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0f1c38] hover:bg-[#1f2937] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black text-xs tracking-wider"
              >
                <Swords className="w-3.5 h-3.5 text-sky-200" />
                <span>設定</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {onlineOpen && <OnlineLobby onClose={() => setOnlineOpen(false)} onStart={startOnline} />}

      {/* CHARACTER & SKILL ENCYCLOPEDIA */}
      {screen === 'encyclopedia' && (
        <CharacterEncyclopedia
          initialCharacterId={config.slots[0].characterId}
          onBack={backToTitle}
          onFocusCharacter={(id) => managerRef.current?.setSceneViewMode('encyclopedia', id)}
          onRotatePreview={(delta) => managerRef.current?.addPreviewYaw(delta)}
          onZoomPreview={(z) => managerRef.current?.setPreviewZoom(z)}
          onPlaySkill={(charId, skillId) => managerRef.current?.playPreviewSkill(charId, skillId)}
          onClearSkill={() => managerRef.current?.clearPreviewSkill()}
          onSelectForBattle={(charId) => {
            const next: MatchConfig = {
              ...config,
              slots: config.slots.map((s) => (s.slot === 0 ? { ...s, characterId: charId } : s)) as MatchConfig['slots'],
            };
            setConfig(next);
            managerRef.current?.updateConfig(next, false);
            managerRef.current?.setSceneViewMode('char_preview', charId);
            setScreen('char_select');
          }}
          onClickSound={playClick}
        />
      )}

      {/* CHARACTER SELECT (with live 3D rotating fighter turntable!) */}
      {screen === 'char_select' && (
        <CharacterSelect
          config={config}
          onChange={applyConfig}
          onFocusCharacter={(id) => managerRef.current?.setSceneViewMode('char_preview', id)}
          onBack={backToTitle}
          onNext={openStageSelect}
          onClickSound={playClick}
        />
      )}

      {/* STAGE SELECT & RULES */}
      {screen === 'stage_select' && (
        <StageSelect
          config={config}
          onChange={applyConfig}
          onBack={openCharSelect}
          onStartMatch={startMatch}
          onClickSound={playClick}
        />
      )}

      {/* ACTIVE COMBAT HUD + MOBILE TOUCH CONTROLS + 15-SKILL SHOWCASE */}
      {screen === 'playing' && hud && (
        <>
          <CombatHud
            hud={hud}
            config={config}
            muted={muted}
            musicEnabled={musicEnabled}
            showcaseOpen={showcaseOpen}
            touchEnabled={touchEnabled}
            onToggleShowcase={() => setShowcaseOpen((v) => !v)}
            onToggleTouch={() => setTouchEnabled((v) => !v)}
            onToggleMute={toggleMute}
            onToggleMusic={toggleMusic}
            onPause={() => {
              playClick();
              const next = !paused;
              setPaused(next);
              managerRef.current?.setPaused(next);
            }}
            onOpenDev={() => {
              playClick();
              setDevOpen(true);
            }}
          />
          {touchEnabled && !paused && !showcaseOpen && (
            <MobileControls
              player={hud.fighters[onlineSlot ?? 0]}
              onPatchInput={(patch) => managerRef.current?.setTouchInput(patch)}
            />
          )}
          <SkillShowcase
            open={showcaseOpen}
            player={hud.fighters[onlineSlot ?? 0]}
            onClose={() => setShowcaseOpen(false)}
            onCastSkill={(skillId) => { if (onlineSlot === null) managerRef.current?.triggerShowcaseSkill(0, skillId); }}
          />
        </>
      )}

      {/* PAUSE OVERLAY */}
      {screen === 'playing' && paused && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-xs bg-[#0f1c38] border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] p-6 flex flex-col gap-3">
            <div className="text-center text-3xl font-black text-sky-200 tracking-wider mb-1">
              暫停
            </div>
            <button
              onClick={() => {
                playClick();
                setPaused(false);
                managerRef.current?.setPaused(false);
              }}
              className="py-3 bg-[#1689ff] hover:bg-[#3aa0ff] text-white font-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              繼續對戰
            </button>
            <button
              onClick={onlineSlot !== null ? backToTitle : startMatch}
              className="py-2.5 bg-[#f59e0b] hover:bg-[#ffb800] text-white font-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              重新開始
            </button>
            <button
              onClick={openCharSelect}
              className="py-2.5 bg-[#2081f5] hover:bg-[#3b82f6] text-white font-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              重選鬥士
            </button>
            <button
              onClick={backToTitle}
              className="py-2.5 bg-[#17294d] hover:bg-zinc-600 text-white font-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
            >
              返回主選單
            </button>
          </div>
        </div>
      )}

      {/* VICTORY / RESULTS SCREEN (paired with live 3D podium!) */}
      {screen === 'results' && hud && (
        <ResultsScreen
          hud={hud}
          config={config}
          onRematch={onlineSlot !== null ? backToTitle : startMatch}
          onCharSelect={openCharSelect}
          onStageSelect={openStageSelect}
          onMainMenu={backToTitle}
        />
      )}

      {/* DEVELOPER & CUSTOM FIGHTER DRAWER */}
      <DevDrawer
        open={devOpen}
        onClose={() => setDevOpen(false)}
        config={config}
        showHitboxes={showHitboxes}
        slowMo={slowMo}
        muted={muted}
        musicEnabled={musicEnabled}
        onToggleHitboxes={toggleHitboxes}
        onToggleSlowMo={toggleSlowMo}
        onToggleInfiniteHp={toggleInfiniteHp}
        onToggleMute={toggleMute}
        onToggleMusic={toggleMusic}
        onResetPositions={() => managerRef.current?.resetRoundPositions()}
        onCharacterAdded={(id) => {
          const next: MatchConfig = {
            ...config,
            slots: config.slots.map((s) => (s.slot === 0 ? { ...s, characterId: id } : s)) as MatchConfig['slots'],
          };
          setConfig(next);
          managerRef.current?.updateConfig(next, false);
          managerRef.current?.refreshCharacters();
        }}
      />

      {/* Subtle Bottom-Left Controls Badge on Title only */}
      {screen === 'title' && (
        <div className="title-footnote pointer-events-none absolute bottom-3 left-5 text-[10px] font-bold text-white/85 drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)] flex items-center gap-1.5">
          <Shield className="w-3 h-3 text-sky-200" />
          60Hz 確定性核心・可擴充自訂角色與連線架構
        </div>
      )}
    </div>
    </Suspense>
  );
}
