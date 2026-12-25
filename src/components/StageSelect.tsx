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
    <div className="stage-select screen-in pointer-events-auto absolute inset-0 flex flex-col justify-between p-4 sm:p-6 overflow-hidden bg-[#081426]/80 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              onClickSound();
              onBack();
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1689ff] hover:bg-[#c81d28] text-white font-black text-sm border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={3} />
            <span>返回選角</span>
          </button>

          <div
            className="px-6 py-1.5 bg-yellow-300 border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)]"
          >
            <h2
              className="text-lg sm:text-2xl font-black tracking-wider text-black"
            >
              選擇舞台與規則
            </h2>
          </div>
        </div>
      </div>

      {/* Center Split: Large Stage Preview + Rules */}
      <div className="stage-main grid grid-cols-1 lg:grid-cols-12 gap-5 my-4 flex-1 items-center max-w-6xl mx-auto w-full min-h-0">
        {/* Stage Showcase & Thumbnails */}
        <div className="stage-left lg:col-span-7 flex flex-col gap-3 min-h-0">
          <div className="stage-preview relative aspect-[16/9] w-full overflow-hidden border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] bg-[#0a1730]">
            {stage.previewUrl && (
              <img
                src={stage.previewUrl}
                alt={stage.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
            <div className="stage-preview-info absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-black tracking-[0.2em] text-yellow-300">
                {stage.themeLabel}
              </div>
              <div className="flex items-baseline gap-3">
                <h3 className="text-3xl sm:text-4xl font-black text-white drop-shadow-[0_10px_24px_rgba(2,6,24,0.45)]">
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
          <div className="stage-thumbs grid grid-cols-3 gap-3">
            {STAGES.map((st) => {
              const selected = st.id === config.stageId;
              return (
                <button
                  key={st.id}
                  onClick={() => {
                    onClickSound();
                    onChange({ ...config, stageId: st.id });
                  }}
                  className={`stage-thumb relative aspect-[16/9] overflow-hidden border-[3px] transition-transform hover:scale-[1.03] ${
                    selected
                      ? 'border-yellow-300 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
                      : 'border-white/15 shadow-[0_10px_24px_rgba(2,6,24,0.45)]'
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
                    <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-yellow-300 text-black text-[9px] font-black border border-white/15">
                      已選
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rules Panel */}
        <div className="stage-rules lg:col-span-5 bg-[#0f1c38] border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] p-5 text-white flex flex-col gap-5">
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
                  className={`py-2.5 flex flex-col items-center gap-1 border border-white/15 rounded-2xl font-black text-xs shadow-[0_10px_24px_rgba(2,6,24,0.45)] ${
                    config.mode === id
                      ? 'bg-[#2081f5] text-white'
                      : 'bg-[#0f1c38] text-zinc-200 hover:bg-[#17294d]'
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
                    className={`py-1.5 font-black text-sm border border-white/15 rounded-full ${
                      config.stocks === n
                        ? 'bg-yellow-300 text-black'
                        : 'bg-[#0f1c38] text-white hover:bg-[#17294d]'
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
                  className={`py-1.5 font-black text-sm border border-white/15 rounded-full ${
                    config.timerMinutes === m
                      ? 'bg-yellow-300 text-black'
                      : 'bg-[#0f1c38] text-white hover:bg-[#17294d]'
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
                  className={`py-1.5 font-black text-xs border border-white/15 rounded-full ${
                    config.itemFrequency === opt.id
                      ? 'bg-[#22c55e] text-black'
                      : 'bg-[#0f1c38] text-white hover:bg-[#17294d]'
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
            className="mt-1 w-full py-4 flex items-center justify-center gap-2.5 bg-[#1689ff] hover:bg-[#3aa0ff] text-yellow-300 font-black text-2xl tracking-wider border border-white/15 rounded-2xl shadow-[0_10px_24px_rgba(2,6,24,0.45)] active:translate-x-[3px] active:translate-y-[3px]"
          >
            <Play className="w-6 h-6 fill-yellow-300" />
            <span>開戰!</span>
          </button>
        </div>
      </div>

      <div />
    </div>
  );
}
