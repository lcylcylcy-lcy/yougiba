import { Home, Map, RotateCcw, Trophy, Users } from 'lucide-react';
import { getCharacter } from '../characters/registry';
import { MatchConfig, PLAYER_COLORS } from '../core/types';
import { HudStateSnapshot } from '../game/renderer';
import { FighterPortrait } from './FighterPortrait';

interface ResultsScreenProps {
  hud: HudStateSnapshot;
  config: MatchConfig;
  onRematch: () => void;
  onCharSelect: () => void;
  onStageSelect: () => void;
  onMainMenu: () => void;
}

export function ResultsScreen({
  hud,
  config,
  onRematch,
  onCharSelect,
  onStageSelect,
  onMainMenu,
}: ResultsScreenProps) {
  const active = hud.fighters.filter((f) => f.active);
  const ranked = [...active].sort((a, b) => {
    if (hud.winnerSlot !== null) {
      if (a.slot === hud.winnerSlot) return -1;
      if (b.slot === hud.winnerSlot) return 1;
    }
    if (config.mode === 'team' && hud.winnerTeam !== 'none') {
      if (a.team === hud.winnerTeam && b.team !== hud.winnerTeam) return -1;
      if (b.team === hud.winnerTeam && a.team !== hud.winnerTeam) return 1;
    }
    if (a.stocks !== b.stocks) return b.stocks - a.stocks;
    if (a.kos !== b.kos) return b.kos - a.kos;
    return a.damagePercent - b.damagePercent;
  });

  // Smash-style match awards (presentation only, from existing stats).
  const awardFor = (slot: number): string[] => {
    const out: string[] = [];
    const top = (key: 'kos' | 'damageDealt' | 'maxLaunch') =>
      Math.max(...ranked.map((r) => r[key]));
    const me = ranked.find((r) => r.slot === slot)!;
    if (me.kos > 0 && me.kos === top('kos')) out.push('擊倒王');
    if (me.damageDealt > 0 && me.damageDealt === top('damageDealt')) out.push('最高輸出');
    if (me.maxLaunch > 0 && me.maxLaunch === top('maxLaunch')) out.push('最強擊飛');
    if (me.falls === 0) out.push('零落下');
    return out;
  };
  const ordinal = ['1st', '2nd', '3rd', '4th'];

  const winner = ranked[0];
  const winDef = winner ? getCharacter(winner.characterId) : null;

  const winnerBannerText =
    config.mode === 'team' && hud.winnerTeam !== 'none'
      ? hud.winnerTeam === 'red'
        ? '紅隊勝利!'
        : '藍隊勝利!'
      : winDef
        ? `${winDef.name} 獲得勝利!`
        : '對戰結束!';

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6 overflow-hidden">
      {/* Top Winner Ribbon (center kept open for the live 3D Victory Podium!) */}
      <div className="flex items-start justify-between">
        <div
          className="px-6 sm:px-9 py-2.5 bg-yellow-300 border-[4px] border-black shadow-[6px_6px_0_#000] flex items-center gap-3"
          style={{ transform: 'skewX(-12deg)' }}
        >
          <Trophy
            className="w-7 h-7 sm:w-9 sm:h-9 text-[#e6232f]"
            strokeWidth={2.8}
            style={{ transform: 'skewX(12deg)' }}
          />
          <div style={{ transform: 'skewX(12deg)' }}>
            <div className="text-[11px] font-black tracking-[0.22em] text-black/80">
              RESULTS・結算
            </div>
            <div className="text-2xl sm:text-4xl font-black italic text-[#e6232f] drop-shadow-[1px_2px_0_#000]">
              {winnerBannerText}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Scoreboard + Action Bar */}
      <div className="pointer-events-auto flex flex-col gap-3 max-w-5xl w-full mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ranked.map((f, idx) => {
            const def = getCharacter(f.characterId);
            const slotCol = PLAYER_COLORS[f.slot];
            const isFirst = idx === 0;
            return (
              <div
                key={f.slot}
                className={`border-[3px] border-black shadow-[5px_5px_0_#000] overflow-hidden ${
                  isFirst ? 'bg-yellow-300 text-black' : 'bg-[#141824]/95 text-white'
                }`}
              >
                <div
                  className="flex items-center gap-2.5 px-2.5 py-2 border-b-[3px] border-black"
                  style={{
                    backgroundColor: isFirst ? '#e6232f' : slotCol.hex,
                  }}
                >
                  <span className="text-xl font-black italic text-yellow-300 drop-shadow-[1px_1px_0_#000]">
                    {ordinal[idx] ?? `#${idx + 1}`}
                  </span>
                  <div className="w-10 h-10 border-2 border-black overflow-hidden shrink-0 bg-zinc-900">
                    <FighterPortrait characterId={f.characterId} className="w-full h-full" />
                  </div>
                  <div className="min-w-0 text-white">
                    <div className="text-sm font-black truncate">{def.name}</div>
                    <div className="text-[10px] font-bold opacity-90">
                      {slotCol.label}・{config.slots[f.slot].controller === 'ai' ? 'CP' : '玩家'}
                    </div>
                  </div>
                </div>

                {awardFor(f.slot).length > 0 && (
                  <div className="flex flex-wrap gap-1 px-2.5 pt-2">
                    {awardFor(f.slot).map((a) => (
                      <span key={a} className="px-1.5 py-0.5 text-[10px] font-black bg-[#e6232f] text-yellow-300 border border-black">
                        {a}
                      </span>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 p-2.5 text-xs font-black tabular-nums">
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>得分</span>
                    <span>{f.kos - f.falls >= 0 ? '+' : ''}{f.kos - f.falls}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>剩餘命數</span>
                    <span>{f.stocks}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>擊倒</span>
                    <span>{f.kos}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>落下</span>
                    <span>{f.falls}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>輸出</span>
                    <span>{Math.round(f.damageDealt)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isFirst ? 'text-black/70' : 'text-zinc-400'}>最高擊飛</span>
                    <span>{Math.round(f.maxLaunch)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Navigation Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onRematch}
            className="flex items-center gap-2 px-7 py-3 bg-[#e6232f] hover:bg-[#ff2f3d] text-yellow-300 font-black text-base border-[3px] border-black shadow-[5px_5px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <RotateCcw className="w-4 h-4" strokeWidth={3} style={{ transform: 'skewX(10deg)' }} />
            <span style={{ transform: 'skewX(10deg)' }}>再戰一局</span>
          </button>
          <button
            onClick={onCharSelect}
            className="flex items-center gap-2 px-5 py-3 bg-[#2081f5] hover:bg-[#3b82f6] text-white font-black text-sm border-[3px] border-black shadow-[4px_4px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <Users className="w-4 h-4" strokeWidth={2.8} style={{ transform: 'skewX(10deg)' }} />
            <span style={{ transform: 'skewX(10deg)' }}>重選鬥士</span>
          </button>
          <button
            onClick={onStageSelect}
            className="flex items-center gap-2 px-5 py-3 bg-white hover:bg-zinc-100 text-black font-black text-sm border-[3px] border-black shadow-[4px_4px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <Map className="w-4 h-4" strokeWidth={2.8} style={{ transform: 'skewX(10deg)' }} />
            <span style={{ transform: 'skewX(10deg)' }}>切換地圖</span>
          </button>
          <button
            onClick={onMainMenu}
            className="flex items-center gap-2 px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-black text-sm border-[3px] border-black shadow-[4px_4px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <Home className="w-4 h-4" strokeWidth={2.8} style={{ transform: 'skewX(10deg)' }} />
            <span style={{ transform: 'skewX(10deg)' }}>主選單</span>
          </button>
        </div>
      </div>
    </div>
  );
}
