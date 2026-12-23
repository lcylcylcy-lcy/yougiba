import { ArrowLeft, Flame, Play, Sparkles, Timer, Trophy, Users } from 'lucide-react';
import { GameMode, ItemFrequency, MatchConfig } from '../core/types';
import { STAGES, getStage } from '../stages/registry';

interface StageSelectProps {
  config: MatchConfig;
  onChange: (next: MatchConfig) => void;
  onBack: () => void;
  onStartMatch: () => void;
  onClickSound: () => void;
}

const ITEM_OPTIONS: { id: ItemFrequency; label: string }[] = [
  { id: 'off', label: '無' },
  { id: 'low', label: '少量' },
  { id: 'normal', label: '標準' },
  { id: 'high', label: '大量' },
];

export function StageSelect({
  config,
  onChange,
  onBack,
  onStartMatch,
  onClickSound,
}: StageSelectProps) {
  const stage = getStage(config.stageId);

  const setMode = (mode: GameMode) => {
    onClickSound();
    onChange({ ...config, mode });
  };

  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col justify-between p-4 sm:p-6 overflow-y-auto bg-[#0f172a]/70">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              onClickSound();
              onBack();
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#e6232f] hover:bg-[#c81d28] text-white font-black text-sm border-[3px] border-black shadow-[4px_4px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={3} style={{ transform: 'skewX(10deg)' }} />
            <span style={{ transform: 'skewX(10deg)' }}>返回選角</span>
          </button>

          <div
            className="px-6 py-1.5 bg-yellow-300 border-[3px] border-black shadow-[4px_4px_0_#000]"
            style={{ transform: 'skewX(-10deg)' }}
          >
            <h2
              className="text-lg sm:text-2xl font-black tracking-wider text-black"
              style={{ transform: 'skewX(10deg)' }}
            >
              選擇舞台與規則
            </h2>
          </div>
        </div>
      </div>

      {/* Center Split: Large Stage Preview + Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 my-4 flex-1 items-center max-w-6xl mx-auto w-full">
        {/* Stage Showcase & Thumbnails */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative aspect-[16/9] w-full overflow-hidden border-[4px] border-black shadow-[8px_8px_0_#000] bg-zinc-900">
            {stage.previewUrl && (
              <img
                src={stage.previewUrl}
                alt={stage.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-black tracking-[0.2em] text-yellow-300">
                {stage.themeLabel}
              </div>
              <div className="flex items-baseline gap-3">
                <h3 className="text-3xl sm:text-4xl font-black text-white drop-shadow-[2px_3px_0_#000]">
                  {stage.name}
                </h3>
                <span className="text-xs sm:text-sm font-black tracking-widest text-zinc-200">
                  {stage.englishName}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-200 mt-1 max-w-xl">
                {stage.description}
              </p>
            </div>
          </div>

          {/* 3 Stage Thumbnail Cards */}
          <div className="grid grid-cols-3 gap-3">
            {STAGES.map((st) => {
              const selected = st.id === config.stageId;
              return (
                <button
                  key={st.id}
                  onClick={() => {
                    onClickSound();
                    onChange({ ...config, stageId: st.id });
                  }}
                  className={`relative aspect-[16/9] overflow-hidden border-[3px] transition-transform hover:scale-[1.03] ${
                    selected
                      ? 'border-yellow-300 shadow-[0_0_0_2px_#000,5px_5px_0_#000]'
                      : 'border-black shadow-[3px_3px_0_#000]'
                  }`}
                >
                  {st.previewUrl && (
                    <img
                      src={st.previewUrl}
                      alt={st.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-black/75 px-2 py-1 text-left">
                    <div className="text-xs sm:text-sm font-black text-white truncate">
                      {st.name}
                    </div>
                  </div>
                  {selected && (
                    <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-yellow-300 text-black text-[9px] font-black border border-black">
                      已選
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rules Panel */}
        <div className="lg:col-span-5 bg-[#141824] border-[4px] border-black shadow-[8px_8px_0_#000] p-5 text-white flex flex-col gap-5">
          <div>
            <div className="text-xs font-black tracking-[0.2em] text-yellow-300 mb-2 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> 對戰模式
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'stock', label: '命數戰', icon: Flame },
                  { id: 'timed', label: '計時賽', icon: Timer },
                  { id: 'team', label: '團隊戰', icon: Users },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={`py-2.5 flex flex-col items-center gap-1 border-[3px] border-black font-black text-xs shadow-[3px_3px_0_#000] ${
                    config.mode === id
                      ? 'bg-[#2081f5] text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Stock Count */}
          {config.mode !== 'timed' && (
            <div>
              <div className="flex justify-between text-xs font-black mb-2">
                <span className="text-zinc-300">生命數 (Stock)</span>
                <span className="text-yellow-300">{config.stocks} 命</span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => {
                      onClickSound();
                      onChange({ ...config, stocks: n });
                    }}
                    className={`py-1.5 font-black text-sm border-2 border-black ${
                      config.stocks === n
                        ? 'bg-yellow-300 text-black'
                        : 'bg-zinc-800 text-white hover:bg-zinc-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Match Time */}
          <div>
            <div className="flex justify-between text-xs font-black mb-2">
              <span className="text-zinc-300">對戰時間</span>
              <span className="text-yellow-300">{config.timerMinutes} 分鐘</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[2, 3, 4, 5].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    onClickSound();
                    onChange({ ...config, timerMinutes: m });
                  }}
                  className={`py-1.5 font-black text-sm border-2 border-black ${
                    config.timerMinutes === m
                      ? 'bg-yellow-300 text-black'
                      : 'bg-zinc-800 text-white hover:bg-zinc-700'
                  }`}
                >
                  {m} 分
                </button>
              ))}
            </div>
          </div>

          {/* Item Frequency */}
          <div>
            <div className="text-xs font-black text-zinc-300 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-yellow-300" /> 道具出現頻率
            </div>
            <div className="grid grid-cols-4 gap-2">
              {ITEM_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    onClickSound();
                    onChange({ ...config, itemFrequency: opt.id });
                  }}
                  className={`py-1.5 font-black text-xs border-2 border-black ${
                    config.itemFrequency === opt.id
                      ? 'bg-[#22c55e] text-black'
                      : 'bg-zinc-800 text-white hover:bg-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Big Launch Button */}
          <button
            onClick={() => {
              onClickSound();
              onStartMatch();
            }}
            className="mt-1 w-full py-4 flex items-center justify-center gap-2.5 bg-[#e6232f] hover:bg-[#ff2f3d] text-yellow-300 font-black text-2xl italic tracking-wider border-[4px] border-black shadow-[6px_6px_0_#000] active:translate-x-[3px] active:translate-y-[3px]"
            style={{ transform: 'skewX(-6deg)' }}
          >
            <Play className="w-6 h-6 fill-yellow-300" style={{ transform: 'skewX(6deg)' }} />
            <span style={{ transform: 'skewX(6deg)' }}>開戰!</span>
          </button>
        </div>
      </div>

      <div />
    </div>
  );
}
