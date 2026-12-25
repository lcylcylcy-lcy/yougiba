import { Bomb, BookOpen, Gamepad2, Heart, Music, Pause, Sparkles, Volume2, VolumeX, Wrench, Zap } from 'lucide-react';
import { getCharacter } from '../characters/registry';
import { ItemType, MatchConfig, PLAYER_COLORS } from '../core/types';
import { HudFighterSnapshot, HudStateSnapshot } from '../game/renderer';
import { FighterPortrait } from './FighterPortrait';

interface CombatHudProps {
  hud: HudStateSnapshot;
  config: MatchConfig;
  muted: boolean;
  musicEnabled: boolean;
  showcaseOpen: boolean;
  touchEnabled: boolean;
  onToggleShowcase: () => void;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onPause: () => void;
  onOpenDev: () => void;
}

function getPercentColor(pct: number): string {
  if (pct >= 140) return '#fb7185';
  if (pct >= 95) return '#fb923c';
  if (pct >= 50) return '#fde047';
  return '#f8fafc';
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function ItemBadge({ type }: { type: ItemType }) {
  const meta: Record<ItemType, { bg: string; label: string; icon: typeof Heart }> = {
    heal: { bg: '#16a34a', label: '回復', icon: Heart },
    power: { bg: '#ea580c', label: '狂攻', icon: Sparkles },
    bomb: { bg: '#dc2626', label: '爆彈', icon: Bomb },
    speed: { bg: '#0284c7', label: '疾風', icon: Zap },
  };
  const info = meta[type];
  const Icon = info.icon;
  return (
    <span
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
      style={{ backgroundColor: info.bg }}
      title="按 E 使用道具"
    >
      <Icon className="w-2.5 h-2.5" strokeWidth={2.6} />
      {info.label}
    </span>
  );
}

function FighterPlate({
  f,
  controller,
  mode,
}: {
  f: HudFighterSnapshot;
  controller: MatchConfig['slots'][number]['controller'];
  mode: MatchConfig['mode'];
}) {
  const def = getCharacter(f.characterId);
  const slotColor = PLAYER_COLORS[f.slot];
  const accent =
    mode === 'team' ? (f.team === 'red' ? '#ef4444' : '#3b82f6') : slotColor.hex;
  const whole = Math.floor(f.damagePercent);
  const tenths = Math.floor((f.damagePercent - whole) * 10);
  const pctColor = getPercentColor(f.damagePercent);
  const isSuperReady = f.energy >= 100;
  const isKO = f.state === 'ko' && mode !== 'timed' && f.stocks <= 0;

  return (
    <div
      className={`hud-plate relative flex items-stretch rounded-xl overflow-hidden bg-[#0a1730]/85 border transition-transform duration-100 select-none ${
        f.state === 'hitstun' ? '-translate-y-1' : ''
      } ${isKO ? 'opacity-40 grayscale' : ''}`}
      style={{
        width: 'clamp(146px, 21.5vw, 224px)',
        borderColor: 'rgba(255,255,255,0.16)',
        boxShadow: '0 8px 20px rgba(0,0,0,0.34)',
      }}
    >
      {/* Left accent stripe */}
      <div className="w-1 shrink-0" style={{ backgroundColor: accent }} />

      {/* Portrait square (exact 3D baked rig!) */}
      <div className="hud-plate-portrait relative w-12 h-auto sm:w-14 shrink-0 bg-[#172033] overflow-hidden">
        <FighterPortrait characterId={f.characterId} className="w-full h-full" />
        <span
          className="absolute bottom-1 left-1 px-1 py-px rounded text-[9px] font-bold leading-none text-white"
          style={{ backgroundColor: accent }}
        >
          {controller === 'ai' ? 'CP' : slotColor.label}
        </span>
      </div>

      {/* Unified right content column */}
      <div className="hud-plate-body flex-1 min-w-0 px-2.5 py-1.5 flex flex-col justify-between gap-1">
        {/* Top row: Fighter name + status badges */}
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span className="text-[11px] sm:text-xs font-bold tracking-wide text-slate-100 truncate">
            {def.name}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {f.powerBuffFrames > 0 && (
              <span className="px-1 py-px rounded bg-orange-500/90 text-[9px] font-bold text-white">攻↑</span>
            )}
            {f.speedBuffFrames > 0 && (
              <span className="px-1 py-px rounded bg-sky-500/90 text-[9px] font-bold text-white">速↑</span>
            )}
            {f.heldItem && <ItemBadge type={f.heldItem} />}
            {f.comboCount >= 2 && (
              <span className="px-1 py-px rounded bg-amber-400 text-[9px] font-black text-slate-950">
                {f.comboCount}H
              </span>
            )}
          </div>
        </div>

        {/* Middle row: Stocks / KO count + crisp damage % */}
        <div className="flex items-end justify-between gap-1 leading-none">
          {mode === 'timed' ? (
            <span className="text-[11px] font-bold text-amber-300 tabular-nums">
              {f.kos} KO
            </span>
          ) : (
            <div className="flex items-center gap-1 pb-0.5">
              {Array.from({ length: Math.min(5, Math.max(0, f.stocks)) }).map((_, idx) => (
                <span
                  key={idx}
                  className="w-2.5 h-2.5 rounded-full border border-white/40"
                  style={{ backgroundColor: slotColor.light }}
                />
              ))}
            </div>
          )}

          <div className="flex items-baseline tabular-nums">
            <span
              className="hud-pct font-black tracking-tight"
              style={{
                fontSize: 'clamp(1.35rem, 2.5vw, 1.95rem)',
                color: pctColor,
                textShadow: '0 2px 6px rgba(0,0,0,0.6)',
              }}
            >
              {whole}
            </span>
            <span
              className="hud-pct-sub font-bold ml-px"
              style={{
                fontSize: 'clamp(0.75rem, 1.1vw, 0.95rem)',
                color: pctColor,
                opacity: 0.9,
              }}
            >
              .{tenths}%
            </span>
          </div>
        </div>

        {/* Active Skill / Queue indicator + Slim bar */}
        <div className="hud-plate-skillrow flex items-center justify-between gap-1 text-[9px] font-bold">
          <span className="truncate text-amber-200/95">
            {f.skillQueue.length > 0
              ? `輸入 ${f.skillQueue.join('→')}`
              : f.activeSkillLabel ?? ''}
          </span>
          <div className="relative h-1 w-14 shrink-0 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: `${Math.min(100, f.energy)}%`,
                backgroundColor: isSuperReady ? '#facc15' : slotColor.light,
              }}
            />
          </div>
        </div>
      </div>

      {isSuperReady && (
        <span className="absolute top-1 right-1 px-1 py-px rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-none tracking-tight">
          SP
        </span>
      )}
    </div>
  );
}

export function CombatHud({
  hud,
  config,
  muted,
  musicEnabled,
  showcaseOpen,
  touchEnabled,
  onToggleShowcase,
  onToggleTouch,
  onToggleMute,
  onToggleMusic,
  onPause,
  onOpenDev,
}: CombatHudProps) {
  const activeFighters = hud.fighters.filter((f) => f.active);

  return (
    <div className="combat-hud pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-4 pb-[max(0.65rem,env(safe-area-inset-bottom))] overflow-hidden">
      {/* Minimal Top Bar */}
      <div className="hud-topbar flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="px-3 py-1 rounded-full bg-[#0a1730]/78 border border-white/15 text-[11px] font-semibold tracking-wide text-slate-100">
            優級吧！・
            {config.mode === 'stock'
              ? `${config.stocks}命`
              : config.mode === 'timed'
                ? '計時'
                : '團隊'}
          </div>
          <button
            onClick={onToggleShowcase}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black border transition-colors ${
              showcaseOpen
                ? 'bg-yellow-300 border-white text-slate-950'
                : 'bg-[#0a1730]/82 border-amber-300/60 text-amber-200 hover:bg-[#17223a]'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            15招展示
          </button>
        </div>

        {/* Crisp Centered Timer Pill */}
        <div className="px-5 py-1 rounded-full bg-[#0a1730]/85 border border-white/20 shadow-[0_4px_14px_rgba(0,0,0,0.3)]">
          <span className="text-base sm:text-xl font-black tabular-nums tracking-wider text-white">
            {formatTimer(hud.timerSeconds)}
          </span>
        </div>

        {/* Compact Icon Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={onToggleTouch}
            title={touchEnabled ? '隱藏觸控搖桿' : '顯示觸控搖桿'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
              touchEnabled
                ? 'bg-sky-500/85 border-white/50 text-white'
                : 'bg-[#0a1730]/75 border-white/15 text-slate-300'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleMusic}
            title={musicEnabled ? '關閉音樂' : '開啟音樂'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
              musicEnabled
                ? 'bg-[#0a1730]/85 border-amber-400/60 text-amber-300'
                : 'bg-[#0a1730]/60 border-white/15 text-slate-400'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleMute}
            title={muted ? '取消靜音' : '靜音'}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#0a1730]/80 hover:bg-[#17223a] border border-white/15 text-slate-100"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onOpenDev}
            title="開發者 / 判定框"
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#0a1730]/80 hover:bg-[#17223a] border border-white/15 text-slate-100"
          >
            <Wrench className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onPause}
            title="暫停"
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-600 hover:bg-rose-500 border border-white/20 text-white"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Action Callouts */}
      <div className="hud-callouts flex-1 flex items-center justify-center">
        {hud.phase === 'intro' && (
          <div className="hud-ready px-8 py-2 rounded-2xl bg-[#0a1730]/80 border border-amber-300/60 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
            <span className="text-4xl sm:text-6xl font-black tracking-widest text-amber-300">
              READY
            </span>
          </div>
        )}

        {hud.phase === 'fighting' &&
          hud.lastKo &&
          hud.frame - hud.lastKo.frame < 82 && (
            <div
              key={hud.lastKo.frame}
              className="hud-ko px-7 py-2 bg-[#1689ff]/85 border-2 border-white shadow-[0_14px_38px_rgba(0,0,0,0.5)] -skew-x-12"
            >
              <div className="skew-x-12 flex items-baseline gap-3">
                <span className="text-4xl sm:text-6xl font-black tracking-wider text-white drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
                  KO!
                </span>
                <span className="text-xs sm:text-sm font-black text-white/95">
                  {hud.lastKo.killerSlot !== null
                    ? `${PLAYER_COLORS[hud.lastKo.killerSlot].label} ${getCharacter(hud.fighters[hud.lastKo.killerSlot].characterId).name} 擊飛 `
                    : ''}
                  {PLAYER_COLORS[hud.lastKo.victimSlot].label}{' '}
                  {getCharacter(hud.fighters[hud.lastKo.victimSlot].characterId).name}
                  {config.mode !== 'timed' && `・剩 ${hud.lastKo.stocksLeft} 命`}
                </span>
              </div>
            </div>
          )}

        {hud.phase === 'ko_slow' && (
          <div className="hud-game px-10 py-2.5 rounded-2xl bg-amber-400/90 border-2 border-white shadow-[0_14px_38px_rgba(0,0,0,0.5)]">
            <span className="text-5xl sm:text-7xl font-black tracking-wider text-slate-950">
              GAME!
            </span>
          </div>
        )}
      </div>

      {/* Clean Compact Bottom Fighter Strip (Desktop + Mobile responsive) */}
      <div className="hud-plates flex flex-wrap items-end justify-center gap-2 sm:gap-3 w-full">
        {activeFighters.map((f) => (
          <FighterPlate
            key={f.slot}
            f={f}
            controller={config.slots[f.slot].controller}
            mode={config.mode}
          />
        ))}
      </div>
    </div>
  );
}
