import { useEffect, useRef, useState } from 'react';
import { BookOpen, Flame, Music, Play, Shield, Swords, Timer, Users, Volume2, VolumeX, Wrench } from 'lucide-react';
import { CharacterEncyclopedia } from './components/CharacterEncyclopedia';
import { CharacterSelect } from './components/CharacterSelect';
import { CombatHud } from './components/CombatHud';
import { DevDrawer } from './components/DevDrawer';
import { MobileControls } from './components/MobileControls';
import OnlineLobby, { OnlineStart } from './components/OnlineLobby';
import { ResultsScreen } from './components/ResultsScreen';
import { SkillShowcase } from './components/SkillShowcase';
import { StageSelect } from './components/StageSelect';
import { getCharacters } from './characters/registry';
import { GameMode, MatchConfig } from './core/types';
import { loadSettings, saveSettings } from './core/settings';
import { STAGES } from './stages/registry';
import { GameSceneManager, HudStateSnapshot } from './game/renderer';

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
    <div className="relative w-screen h-screen overflow-hidden bg-[#1e293b] select-none font-sans">
      {/* Persistent Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Context Lost Recovery Banner */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 text-white p-6 text-center">
          <div className="border-[4px] border-yellow-300 bg-[#141824] p-6 max-w-sm">
            <div className="text-xl font-black text-yellow-300 mb-2">繪圖內容已中斷</div>
            <p className="text-xs text-zinc-300">WebGL 正在嘗試自動復原，請稍候...</p>
          </div>
        </div>
      )}

      {/* TITLE SCREEN — Live 4-Player 3D Demo Behind Bold Console Logo */}
      {screen === 'title' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 sm:p-8">
          {/* Top-right Audio & Dev Buttons */}
          <div className="pointer-events-auto flex items-center justify-end gap-2">
            <button
              onClick={toggleMusic}
              title={musicEnabled ? '關閉音樂' : '開啟音樂'}
              className={`w-10 h-10 flex items-center justify-center border-[3px] border-black shadow-[3px_3px_0_#000] ${
                musicEnabled ? 'bg-yellow-300 text-black' : 'bg-zinc-700 text-zinc-200'
              }`}
            >
              <Music className="w-4 h-4" strokeWidth={2.6} />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? '取消靜音' : '靜音'}
              className="w-10 h-10 flex items-center justify-center bg-white hover:bg-zinc-100 text-black border-[3px] border-black shadow-[3px_3px_0_#000]"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                playClick();
                setDevOpen(true);
              }}
              title="開發者 / 操作指南"
              className="w-10 h-10 flex items-center justify-center bg-white hover:bg-zinc-100 text-black border-[3px] border-black shadow-[3px_3px_0_#000]"
            >
              <Wrench className="w-4 h-4" />
            </button>
          </div>

          {/* Center-Left Hero Title Emblem + Slanted Console Menu */}
          <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-8 max-w-6xl w-full mx-auto mb-2 sm:mb-6">
            {/* Bold Original Game Logo */}
            <div className="text-center lg:text-left">
              <div
                className="inline-block px-3.5 py-1 bg-yellow-300 text-black text-xs sm:text-sm font-black tracking-[0.28em] border-[3px] border-black shadow-[4px_4px_0_#000] mb-2"
                style={{ transform: 'skewX(-12deg)' }}
              >
                <span className="inline-block" style={{ transform: 'skewX(12deg)' }}>
                  PARTY FIGHTER 3D
                </span>
              </div>
              <h1
                className="font-black italic tracking-tight leading-none text-white"
                style={{
                  fontSize: 'clamp(3.6rem, 8.8vw, 6.8rem)',
                  WebkitTextStroke: '5px #000',
                  paintOrder: 'stroke fill',
                  textShadow: '8px 10px 0 #e6232f, 12px 14px 0 #000',
                }}
              >
                優級吧！
              </h1>
              <p className="mt-3 inline-block px-4 py-1 bg-black/70 text-yellow-200 text-xs sm:text-sm font-black tracking-wider border-2 border-black">
                皮卡丘・大耳狗・蜘蛛人・酪梨｜15 招獨立排列組合連招
              </p>
            </div>

            {/* Slanted Mode Launcher Stack */}
            <div className="pointer-events-auto flex flex-col gap-3 w-full max-w-[320px]">
              <button
                onClick={() => openMode('stock')}
                className="group flex items-center justify-between px-6 py-4 bg-[#e6232f] hover:bg-[#ff2f3d] text-white border-[4px] border-black shadow-[6px_6px_0_#000] transition-transform hover:-translate-x-1 active:translate-y-0.5"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <div className="flex items-center gap-3" style={{ transform: 'skewX(10deg)' }}>
                  <Flame className="w-6 h-6 text-yellow-300 fill-yellow-300" />
                  <div className="text-left">
                    <div className="text-xl font-black italic tracking-wide">命數亂鬥</div>
                    <div className="text-[10px] font-bold text-yellow-200">STOCK BATTLE・1~4人</div>
                  </div>
                </div>
                <Play className="w-5 h-5 fill-yellow-300 text-yellow-300" style={{ transform: 'skewX(10deg)' }} />
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => openMode('timed')}
                  className="flex items-center justify-center gap-2 px-4 py-3 bg-[#2081f5] hover:bg-[#3b82f6] text-white border-[3px] border-black shadow-[5px_5px_0_#000] font-black text-sm hover:-translate-y-0.5 transition-transform"
                  style={{ transform: 'skewX(-10deg)' }}
                >
                  <Timer className="w-4 h-4" style={{ transform: 'skewX(10deg)' }} />
                  <span style={{ transform: 'skewX(10deg)' }}>計時賽</span>
                </button>
                <button
                  onClick={() => openMode('team')}
                  className="flex items-center justify-center gap-2 px-4 py-3 bg-yellow-300 hover:bg-yellow-200 text-black border-[3px] border-black shadow-[5px_5px_0_#000] font-black text-sm hover:-translate-y-0.5 transition-transform"
                  style={{ transform: 'skewX(-10deg)' }}
                >
                  <Users className="w-4 h-4" style={{ transform: 'skewX(10deg)' }} />
                  <span style={{ transform: 'skewX(10deg)' }}>團隊戰</span>
                </button>
              </div>

              <button
                onClick={() => { playClick(); setOnlineOpen(true); }}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-[#7c3aed] hover:bg-[#8b5cf6] text-white border-[3px] border-black shadow-[5px_5px_0_#000] font-black text-sm tracking-wide hover:-translate-y-0.5 transition-transform"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <Users className="w-4 h-4 text-yellow-300" style={{ transform: 'skewX(10deg)' }} />
                <span style={{ transform: 'skewX(10deg)' }}>線上對戰・房間代碼</span>
              </button>

              <button
                onClick={() => openEncyclopedia()}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-[#0f1c38] hover:bg-[#192d57] text-yellow-200 border-[3px] border-black shadow-[5px_5px_0_#000] font-black text-sm tracking-wide hover:-translate-y-0.5 transition-transform"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <BookOpen className="w-4 h-4 text-yellow-300" style={{ transform: 'skewX(10deg)' }} />
                <span style={{ transform: 'skewX(10deg)' }}>角色圖鑑・皮卡丘全實裝（15 / 60）</span>
              </button>

              <button
                onClick={() => {
                  playClick();
                  setDevOpen(true);
                }}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#141824] hover:bg-[#1f2937] text-white border-[3px] border-black shadow-[4px_4px_0_#000] font-black text-xs tracking-wider"
                style={{ transform: 'skewX(-10deg)' }}
              >
                <Swords className="w-3.5 h-3.5 text-yellow-300" style={{ transform: 'skewX(10deg)' }} />
                <span style={{ transform: 'skewX(10deg)' }}>操作說明 / 自訂角色 / 偵錯</span>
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
          <div className="w-full max-w-xs bg-[#141824] border-[4px] border-black shadow-[8px_8px_0_#000] p-6 flex flex-col gap-3">
            <div className="text-center text-3xl font-black italic text-yellow-300 tracking-wider mb-1">
              暫停
            </div>
            <button
              onClick={() => {
                playClick();
                setPaused(false);
                managerRef.current?.setPaused(false);
              }}
              className="py-3 bg-[#e6232f] hover:bg-[#ff2f3d] text-white font-black border-[3px] border-black shadow-[4px_4px_0_#000]"
            >
              繼續對戰
            </button>
            <button
              onClick={onlineSlot !== null ? backToTitle : startMatch}
              className="py-2.5 bg-yellow-300 hover:bg-yellow-200 text-black font-black border-[3px] border-black shadow-[3px_3px_0_#000]"
            >
              重新開始
            </button>
            <button
              onClick={openCharSelect}
              className="py-2.5 bg-[#2081f5] hover:bg-[#3b82f6] text-white font-black border-[3px] border-black shadow-[3px_3px_0_#000]"
            >
              重選鬥士
            </button>
            <button
              onClick={backToTitle}
              className="py-2.5 bg-zinc-700 hover:bg-zinc-600 text-white font-black border-[3px] border-black shadow-[3px_3px_0_#000]"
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
        <div className="pointer-events-none absolute bottom-3 left-5 text-[10px] font-bold text-white/85 drop-shadow-[1px_1px_0_#000] flex items-center gap-1.5">
          <Shield className="w-3 h-3 text-yellow-300" />
          60Hz 確定性核心・可擴充自訂角色與連線架構
        </div>
      )}
    </div>
  );
}
