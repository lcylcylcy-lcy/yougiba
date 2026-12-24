import { useState } from 'react';
import { ArrowLeft, ChevronRight, Minus, Plus, Shield, Sparkles, Swords, Users } from 'lucide-react';
import { getCharacter, getCharacters } from '../characters/registry';
import { MatchConfig, PLAYER_COLORS, SlotController, TeamColor } from '../core/types';
import { FighterPortrait } from './FighterPortrait';

interface CharacterSelectProps {
  config: MatchConfig;
  onChange: (next: MatchConfig) => void;
  onFocusCharacter: (charId: string) => void;
  onBack: () => void;
  onNext: () => void;
  onClickSound: () => void;
}

const CONTROLLER_LABEL: Record<SlotController, string> = {
  human: '玩家',
  ai: 'CP',
  off: '關閉',
};

export function CharacterSelect({
  config,
  onChange,
  onFocusCharacter,
  onBack,
  onNext,
  onClickSound,
}: CharacterSelectProps) {
  const roster = getCharacters();
  const [activeSlot, setActiveSlot] = useState<0 | 1 | 2 | 3>(0);

  const currentSlotCfg = config.slots[activeSlot];
  const focusedChar = getCharacter(currentSlotCfg.characterId);
  const activeCount = config.slots.filter((s) => s.controller !== 'off').length;

  const updateSlot = (
    slot: 0 | 1 | 2 | 3,
    patch: Partial<MatchConfig['slots'][number]>
  ) => {
    onClickSound();
    const nextSlots = config.slots.map((s) =>
      s.slot === slot ? { ...s, ...patch } : s
    ) as MatchConfig['slots'];
    // Guarantee at least 2 active fighters
    const nextActive = nextSlots.filter((s) => s.controller !== 'off').length;
    if (nextActive < 2) return;
    onChange({ ...config, slots: nextSlots });
    if (patch.characterId) {
      onFocusCharacter(patch.characterId);
    }
  };

  const cycleController = (slot: 0 | 1 | 2 | 3) => {
    const cur = config.slots[slot].controller;
    const order: SlotController[] = slot === 0 ? ['human', 'ai'] : ['human', 'ai', 'off'];
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updateSlot(slot, { controller: next });
  };

  const toggleTeam = (slot: 0 | 1 | 2 | 3) => {
    const next: TeamColor = config.slots[slot].team === 'red' ? 'blue' : 'red';
    updateSlot(slot, { team: next });
  };

  const selectCharacter = (charId: string) => {
    updateSlot(activeSlot, {
      characterId: charId,
      controller: currentSlotCfg.controller === 'off' ? 'ai' : currentSlotCfg.controller,
    });
  };

  return (
    <div className="char-select screen-in pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5 overflow-y-auto">
      {/* Top Console Header */}
      <div className="char-select-header pointer-events-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              onClickSound();
              onBack();
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1689ff] hover:bg-[#c81d28] text-white font-black text-sm border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] active:translate-x-[2px] active:translate-y-[2px]"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={3} />
            <span>返回</span>
          </button>

          <div
            className="px-6 py-1.5 bg-yellow-300 border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
          >
            <h2
              className="text-lg sm:text-2xl font-black tracking-wider text-black"
            >
              選擇鬥士
            </h2>
          </div>
        </div>

        {/* Quick Mode Pills */}
        <div className="char-select-modes hidden md:flex items-center gap-2">
          {(
            [
              { id: 'stock', label: '命數戰' },
              { id: 'timed', label: '計時賽' },
              { id: 'team', label: '團隊戰' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => {
                onClickSound();
                onChange({ ...config, mode: m.id });
              }}
              className={`px-3.5 py-1.5 text-xs font-black border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] transition-colors ${
                config.mode === m.id
                  ? 'bg-[#2081f5] text-white'
                  : 'bg-white text-black hover:bg-zinc-100'
              }`}
            >
              <span className="inline-block">
                {m.label}
              </span>
            </button>
          ))}
        </div>

        {/* Next Button */}
        <button
          onClick={() => {
            onClickSound();
            onNext();
          }}
          className="flex items-center gap-1.5 px-5 py-2 bg-[#facc15] hover:bg-[#fde047] text-black font-black text-sm sm:text-base border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] active:translate-x-[2px] active:translate-y-[2px]"
        >
          <span>選擇地圖 ({activeCount}人)</span>
          <ChevronRight className="w-5 h-5" strokeWidth={3} />
        </button>
      </div>

      {/* Middle Layer: Left Roster Wall + Open Center 3D Turntable + Right Fighter Bio */}
      <div className="char-select-middle flex-1 flex items-center justify-between gap-4 my-3 min-h-0">
        {/* Left: Compact Smash Portrait Wall */}
        <div className="char-roster pointer-events-auto w-[236px] sm:w-[276px] flex flex-col gap-2">
          <div className="char-roster-label text-[11px] font-black tracking-widest text-white bg-black/75 px-3 py-1 border border-white/15 rounded-full inline-block self-start">
            ROSTER・目前編輯 {PLAYER_COLORS[activeSlot].label}
          </div>
          <div className="char-roster-grid grid grid-cols-2 gap-2.5 p-2.5 bg-[#121622]/90 border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
            {roster.map((c) => {
              const pucks = config.slots.filter(
                (s) => s.controller !== 'off' && s.characterId === c.id
              );
              const isFocused = focusedChar.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => selectCharacter(c.id)}
                  onMouseEnter={() => onFocusCharacter(c.id)}
                  className={`char-roster-card relative aspect-square overflow-hidden border-[3px] transition-transform hover:scale-[1.04] ${
                    isFocused
                      ? 'border-yellow-300 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
                      : 'border-white/15 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
                  }`}
                  style={{ backgroundColor: c.seriesColor }}
                >
                  <FighterPortrait characterId={c.id} className="w-full h-full" />
                  <div className="char-roster-name absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-1.5 pb-1 pt-4 flex items-baseline justify-between">
                    <span className="text-sm font-black text-white drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
                      {c.name}
                    </span>
                    <span className="text-[9px] font-black text-yellow-300">
                      {c.englishName}
                    </span>
                  </div>
                  {/* Player Token Pucks */}
                  {pucks.length > 0 && (
                    <div className="absolute top-1 left-1 flex gap-1">
                      {pucks.map((s) => (
                        <span
                          key={s.slot}
                          className="px-1 py-0.5 text-[9px] font-black text-white border border-white/15 shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
                          style={{ backgroundColor: PLAYER_COLORS[s.slot].hex }}
                        >
                          {PLAYER_COLORS[s.slot].label}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="absolute top-1 right-1 px-1 py-px rounded text-[8px] font-black border border-white/20 bg-black/80 text-yellow-300">
                    {c.skillsReady ? '15/15 招' : '基礎 1/2/3'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center stays OPEN to showcase the sculpted 3D rotating fighter on the stage turntable! */}
        <div className="hidden lg:flex flex-1 flex-col items-center justify-end pb-2 pointer-events-none">
          <div className="px-4 py-1 bg-black/70 border-2 border-yellow-300 text-xs font-black tracking-[0.2em] text-yellow-300">
            3D MODEL PREVIEW
          </div>
        </div>

        {/* Right: Focused Character Bio & Skills Card */}
        <div className="char-bio pointer-events-auto hidden sm:flex flex-col w-[264px] md:w-[300px] bg-[#0f1c38]/95 border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] overflow-hidden">
          <div
            className="char-bio-head px-4 py-2.5 border-white/10 border-white/15 flex items-baseline justify-between"
            style={{ backgroundColor: focusedChar.seriesColor }}
          >
            <div>
              <div className="text-[10px] font-black tracking-[0.2em] text-yellow-200">
                {focusedChar.title}
              </div>
              <div className="text-2xl font-black text-white drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
                {focusedChar.name}
                <span className="ml-2 text-xs text-white/85">{focusedChar.englishName}</span>
              </div>
            </div>
            <span className="px-2 py-0.5 bg-black text-yellow-300 text-[10px] font-black border border-yellow-300">
              {focusedChar.archetypeLabel}
            </span>
          </div>

          <div className="char-bio-body p-3.5 text-white space-y-3">
            <p className="char-bio-tagline text-xs leading-relaxed text-zinc-200">{focusedChar.tagline}</p>

            {/* Stat Bars */}
            <div className="char-bio-stats space-y-1.5 text-[11px] font-black">
              <StatRow
                icon={Swords}
                label="爆發力"
                pct={Math.min(100, Math.round((focusedChar.skills['3']?.hitboxes[0]?.damage ?? 10) * 6.8))}
                color="#ef4444"
              />
              <StatRow
                icon={Sparkles}
                label="機動性"
                pct={Math.min(100, Math.round((focusedChar.stats.runSpeed / 16.5) * 100))}
                color="#38bdf8"
              />
              <StatRow
                icon={Shield}
                label="重量耐打"
                pct={Math.min(100, Math.round((focusedChar.stats.weight / 135) * 100))}
                color="#facc15"
              />
            </div>

            {/* Key 1/2/3 Permutation Skills */}
            <div className="char-bio-skills border-t border-white/15 pt-2.5 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-amber-300 font-bold">技能 [1]</span>
                <span className="font-black text-white">{focusedChar.skills['1']?.label ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-300 font-bold">技能 [2]</span>
                <span className="font-black text-white">{focusedChar.skills['2']?.label ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-rose-300 font-bold">技能 [3]</span>
                <span className="font-black text-white">{focusedChar.skills['3']?.label ?? '—'}</span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span className="text-yellow-300 font-black">連招架構</span>
                <span className="font-black text-yellow-300">
                  {focusedChar.skillsReady ? '15/15 完整獨立技' : '基礎 1/2/3（待擴充）'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smash-style READY TO FIGHT banner (appears once 2+ fighters joined) */}
      {activeCount >= 2 && (
        <button
          onClick={() => { onClickSound(); onNext(); }}
          className="char-ready pointer-events-auto self-center px-10 py-2 bg-[#1689ff] hover:bg-[#3aa0ff] text-white border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] font-black tracking-[0.18em] text-lg sm:text-2xl animate-pulse"
        >
          <span className="inline-block">READY TO FIGHT!</span>
        </button>
      )}

      {/* Bottom: 4-Player Slanted Selection Cards (Smash Ultimate reference style!) */}
      <div className="char-slots pointer-events-auto grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {config.slots.map((slotCfg) => {
          const isSelected = activeSlot === slotCfg.slot;
          const isOff = slotCfg.controller === 'off';
          const slotCol = PLAYER_COLORS[slotCfg.slot];
          const ch = getCharacter(slotCfg.characterId);
          const cardColor = isOff
            ? '#52525b'
            : config.mode === 'team'
              ? slotCfg.team === 'red'
                ? '#dc2626'
                : '#2563eb'
              : slotCol.hex;

          return (
            <div
              key={slotCfg.slot}
              onClick={() => {
                onClickSound();
                setActiveSlot(slotCfg.slot);
                onFocusCharacter(slotCfg.characterId);
              }}
              className={`char-slot-card relative cursor-pointer border-[3px] transition-transform overflow-hidden ${
                isSelected
                  ? 'border-yellow-300 -translate-y-1 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
                  : 'border-white/15 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
              }`}
              style={{
                background: isOff
                  ? '#3f3f46'
                  : `linear-gradient(125deg, ${cardColor} 0%, #151924 68%)`,
              }}
            >
              <div className="char-slot-inner flex items-stretch h-[92px] sm:h-[104px]">
                {/* Portrait */}
                <div className="char-slot-portrait w-[82px] sm:w-[94px] shrink-0 overflow-hidden border-white/10 border-white/15 bg-[#0f1c38] relative">
                  {isOff ? (
                    <div className="w-full h-full flex items-center justify-center text-3xl font-black text-zinc-400">
                      +
                    </div>
                  ) : (
                    <FighterPortrait characterId={slotCfg.characterId} className="w-full h-full" />
                  )}
                  <span
                    className="absolute bottom-0 left-0 px-1.5 py-0.5 text-[10px] font-black text-white border-t-2 border-r-2 border-white/15"
                    style={{ backgroundColor: cardColor }}
                  >
                    {slotCol.label}
                  </span>
                </div>

                {/* Slot Details */}
                <div className="char-slot-details flex-1 p-2 flex flex-col justify-between min-w-0 text-white">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm sm:text-base font-black truncate drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
                      {isOff ? '未加入' : ch.name}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleController(slotCfg.slot);
                      }}
                      className="px-2 py-0.5 text-[10px] font-black bg-white text-black border border-white/15 rounded-full hover:bg-yellow-200 shrink-0"
                    >
                      {CONTROLLER_LABEL[slotCfg.controller]}
                    </button>
                  </div>

                  {/* Team toggle or CP level stepper */}
                  <div className="flex items-center justify-between gap-1">
                    {slotCfg.controller === 'ai' ? (
                      <div
                        className="flex items-center gap-1 bg-black/70 border border-white/15 px-1.5 py-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[10px] font-black text-zinc-300">LV</span>
                        <button
                          onClick={() =>
                            updateSlot(slotCfg.slot, { aiLevel: Math.max(1, slotCfg.aiLevel - 1) })
                          }
                          className="p-0.5 hover:text-yellow-300"
                        >
                          <Minus className="w-3 h-3" strokeWidth={3} />
                        </button>
                        <span className="text-xs font-black text-yellow-300 w-3 text-center tabular-nums">
                          {slotCfg.aiLevel}
                        </span>
                        <button
                          onClick={() =>
                            updateSlot(slotCfg.slot, { aiLevel: Math.min(9, slotCfg.aiLevel + 1) })
                          }
                          className="p-0.5 hover:text-yellow-300"
                        >
                          <Plus className="w-3 h-3" strokeWidth={3} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] font-black text-zinc-300">
                        {slotCfg.controller === 'human'
                          ? slotCfg.slot === 0
                            ? 'WASD'
                            : slotCfg.slot === 1
                              ? '方向鍵'
                              : '手把'
                          : '點擊開啟'}
                      </span>
                    )}

                    {config.mode === 'team' && !isOff && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTeam(slotCfg.slot);
                        }}
                        className={`flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-black border border-white/15 ${
                          slotCfg.team === 'red' ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'
                        }`}
                      >
                        <Users className="w-2.5 h-2.5" />
                        {slotCfg.team === 'red' ? '紅' : '藍'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatRow({
  icon: Icon,
  label,
  pct,
  color,
}: {
  icon: typeof Swords;
  label: string;
  pct: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
      <span className="w-12 text-zinc-300">{label}</span>
      <div className="flex-1 h-2.5 bg-black border border-zinc-600 overflow-hidden">
        <div className="h-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
