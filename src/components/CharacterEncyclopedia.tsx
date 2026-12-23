import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  MoveHorizontal,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getCharacter, getCharacters } from '../characters/registry';
import { ALL_SKILL_IDS, IndependentSkillDef, SkillSequenceId } from '../core/skillTypes';
import { FighterPortrait } from './FighterPortrait';

type SkillCategory = 'single' | 'double' | 'triple';

interface CharacterEncyclopediaProps {
  initialCharacterId: string;
  onBack: () => void;
  onFocusCharacter: (characterId: string) => void;
  onRotatePreview: (deltaRad: number) => void;
  onZoomPreview: (zoomZ: number) => void;
  onPlaySkill: (characterId: string, skillId: SkillSequenceId) => void;
  onClearSkill: () => void;
  onSelectForBattle: (characterId: string) => void;
  onClickSound: () => void;
}

type EncView = 'grid' | 'detail' | 'skills';

const CATEGORY_TABS: { id: SkillCategory; label: string; badge: string }[] = [
  { id: 'single', label: '單鍵（3）', badge: 'bg-amber-400 text-slate-950' },
  { id: 'double', label: '雙鍵（6）', badge: 'bg-sky-400 text-slate-950' },
  { id: 'triple', label: '三鍵（6）', badge: 'bg-rose-500 text-white' },
];

function computeSkillStats(sk: IndependentSkillDef) {
  const hbDmg = sk.hitboxes.reduce((sum, h) => sum + h.damage, 0);
  const prDmg = sk.projectiles.reduce((sum, p) => sum + p.damage, 0);
  const totalDamage = Math.round(hbDmg + prDmg);

  const hbKb = sk.hitboxes.reduce((m, h) => Math.max(m, h.knockbackBase), 0);
  const prKb = sk.projectiles.reduce((m, p) => Math.max(m, p.knockbackBase), 0);
  const maxKnockback = Math.max(hbKb, prKb);

  const cooldownSec = (sk.cooldownFrames / 60).toFixed(2);
  const durationSec = (sk.totalFrames / 60).toFixed(2);
  return { totalDamage, maxKnockback, cooldownSec, durationSec };
}

/**
 * Full Console-Grade Character & Skill Encyclopedia (角色圖鑑)
 * - Grid View: 4 fighter showcase cards with baked 3D portraits, role, and 15-skill count.
 * - Detail View: Open center 3D viewport with manual drag-to-rotate + zoom + real stats.
 * - Skills View: All 15 bespoke PNG icons grouped into Single / Double / Triple with live
 *   isolated 3D animation + shader VFX + SFX playback and Replay control!
 */
export function CharacterEncyclopedia({
  initialCharacterId,
  onBack,
  onFocusCharacter,
  onRotatePreview,
  onZoomPreview,
  onPlaySkill,
  onClearSkill,
  onSelectForBattle,
  onClickSound,
}: CharacterEncyclopediaProps) {
  const chars = useMemo(() => getCharacters(), []);
  const [view, setView] = useState<EncView>('grid');
  const [charId, setCharId] = useState<string>(initialCharacterId || chars[0]?.id || 'pikachu');
  const [category, setCategory] = useState<SkillCategory>('single');
  const [selectedSkillId, setSelectedSkillId] = useState<SkillSequenceId>('1');
  const [zoomZ, setZoomZ] = useState(8.4);

  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  const def = getCharacter(charId);
  const selectedSkill = def.skills[selectedSkillId] ?? def.skills['1'] ?? Object.values(def.skills)[0]!;

  const openDetail = (id: string) => {
    onClickSound();
    setCharId(id);
    setSelectedSkillId('1');
    setCategory('single');
    setView('detail');
    setZoomZ(8.4);
    onClearSkill();
    onFocusCharacter(id);
  };

  const openSkills = (id?: string) => {
    onClickSound();
    const targetId = id ?? charId;
    const isPika = targetId === 'pikachu';
    const defaultCat: SkillCategory = 'single';
    const defaultSkill: SkillSequenceId = '1';
    setCharId(targetId);
    setView('skills');
    setCategory(defaultCat);
    setSelectedSkillId(defaultSkill);
    const z = isPika ? 13.5 : 11.4;
    setZoomZ(z);
    onZoomPreview(z);
    onFocusCharacter(targetId);
    onPlaySkill(targetId, defaultSkill);
  };

  const handleSelectSkill = (skId: SkillSequenceId) => {
    onClickSound();
    setSelectedSkillId(skId);
    onPlaySkill(charId, skId);
  };

  const handleReplay = () => {
    onClickSound();
    onPlaySkill(charId, selectedSkill.id);
  };

  const handleZoom = (delta: number) => {
    const next = Math.min(13.5, Math.max(5.4, zoomZ + delta));
    setZoomZ(next);
    onZoomPreview(next);
  };

  const groupSkills = useMemo(() => {
    return ALL_SKILL_IDS.map((id) => def.skills[id]).filter(
      (sk): sk is IndependentSkillDef => Boolean(sk && sk.category === category)
    );
  }, [def, category]);

  const skillStats = computeSkillStats(selectedSkill);

  const totalCompleted = useMemo(
    () =>
      chars.reduce(
        (sum, c) =>
          sum + ALL_SKILL_IDS.filter((id) => c.skills[id]?.qualityStatus === 'benchmark').length,
        0
      ),
    [chars]
  );
  const totalRemaining = chars.length * ALL_SKILL_IDS.length - totalCompleted;

  // ── 1. HOME GRID VIEW ─────────────────────────────────────────────────────
  if (view === 'grid') {
    return (
      <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col bg-[#080e1c]/88 text-white overflow-y-auto">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 bg-[#0c1428] border-b-2 border-yellow-300/60 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                onClickSound();
                onClearSkill();
                onBack();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-black transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              返回
            </button>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-yellow-300" />
              <div>
                <h2 className="text-lg sm:text-xl font-black italic tracking-wide leading-tight">
                  角色圖鑑
                </h2>
                <p className="text-[10px] sm:text-xs text-slate-300 font-semibold">
                  品質重製中：正式完成 {totalCompleted} / 60（皮卡丘 15/15 已完成），其餘 {totalRemaining} 招待製作
                </p>
              </div>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-black">
            <Sparkles className="w-3.5 h-3.5" />
            已完成 {totalCompleted} / 60・皮卡丘 15/15
          </div>
        </div>

        {/* 4 Fighter Showcase Cards */}
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 max-w-6xl w-full">
            {chars.map((c) => {
              const readyCount = ALL_SKILL_IDS.filter(
                (id) => c.skills[id]?.qualityStatus === 'benchmark'
              ).length;
              return (
                <div
                  key={c.id}
                  onClick={() => openDetail(c.id)}
                  className="group relative flex flex-col rounded-2xl overflow-hidden bg-[#10192e] border-2 border-white/15 hover:border-yellow-300 shadow-[0_12px_30px_rgba(0,0,0,0.45)] cursor-pointer transition-all hover:-translate-y-1 active:scale-[0.98]"
                >
                  {/* Top Series Color Accent Bar */}
                  <div className="h-1.5 w-full" style={{ backgroundColor: c.seriesColor }} />

                  {/* Baked 3D Portrait Hero */}
                  <div className="relative aspect-[4/3] bg-gradient-to-b from-[#1e2d4c] to-[#0d1527] overflow-hidden">
                    <FighterPortrait
                      characterId={c.id}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-black border border-white/25 ${
                        readyCount === 15
                          ? 'bg-emerald-400 text-slate-950'
                          : readyCount > 0
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800/90 text-slate-200'
                      }`}
                    >
                      {readyCount === 15 ? '已完成 15/15' : readyCount > 0 ? `樣板 ${readyCount}/15` : '待重製 0/15'}
                    </span>
                    <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold text-yellow-200">
                      {c.archetypeLabel}
                    </span>
                  </div>

                  {/* Card Info */}
                  <div className="p-4 flex flex-col flex-1 gap-2">
                    <div>
                      <div className="text-[10px] font-mono font-bold tracking-widest text-slate-400">
                        {c.englishName}
                      </div>
                      <div className="text-xl font-black tracking-wide text-white flex items-baseline gap-2">
                        {c.name}
                        <span className="text-xs font-bold text-yellow-300">{c.title}</span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed flex-1 line-clamp-2">
                      {c.tagline}
                    </p>

                    {/* Preview 3 starter PNG icons */}
                    <div className="flex items-center justify-between pt-2 border-t border-white/10">
                      <div className="flex items-center gap-1.5">
                        {(['1', '2', '3'] as SkillSequenceId[]).map((sid) => {
                          const sk = c.skills[sid];
                          return (
                            <div
                              key={sid}
                              className="w-7 h-7 rounded-md overflow-hidden border border-white/25 bg-slate-950"
                            >
                              {sk?.iconUrl && (
                                <img
                                  src={sk.iconUrl}
                                  alt={sk.label}
                                  className="w-full h-full object-cover"
                                  draggable={false}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <span className="text-[11px] font-black text-yellow-300 group-hover:translate-x-0.5 transition-transform">
                        查看詳情 →
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ── 2. DETAIL & 3. SKILL ENCYCLOPEDIA (Open Center 3D Viewport!) ──────────
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between text-white overflow-hidden">
      {/* Top Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 sm:px-6 py-3 bg-[#0a1223]/92 border-b border-white/15">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              onClickSound();
              onClearSkill();
              if (view === 'skills') {
                setView('detail');
                setZoomZ(8.4);
                onZoomPreview(8.4);
              } else {
                setView('grid');
              }
            }}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-black"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {view === 'skills' ? '角色資訊' : '角色列表'}
          </button>

          {/* Compact Character Switcher */}
          <div className="hidden md:flex items-center gap-1.5 ml-2">
            {chars.map((c) => (
              <button
                key={c.id}
                onClick={() => (view === 'skills' ? openSkills(c.id) : openDetail(c.id))}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-black transition-all ${
                  c.id === charId
                    ? 'bg-yellow-300 text-slate-950 border-white'
                    : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/15'
                }`}
              >
                <div className="w-5 h-5 rounded overflow-hidden bg-slate-900">
                  <FighterPortrait characterId={c.id} className="w-full h-full object-cover" />
                </div>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              onClickSound();
              onClearSkill();
              onSelectForBattle(charId);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#e6232f] hover:bg-[#ff2f3d] border border-white/30 text-xs font-black shadow-md"
          >
            <Swords className="w-3.5 h-3.5" />
            選用出戰
          </button>
        </div>
      </div>

      {/* Middle Row: Open Interactive Drag-to-Rotate 3D Viewport + Side Panels */}
      <div className="flex-1 flex flex-col lg:flex-row items-stretch justify-between min-h-0 overflow-hidden">
        {/* LEFT PANEL: Detail Info OR 15-Skill Icon Grid */}
        {view === 'detail' ? (
          <div className="pointer-events-auto w-full lg:w-[340px] max-h-[44vh] lg:max-h-none overflow-y-auto p-4 sm:p-5 bg-[#0a1223]/90 border-b lg:border-b-0 lg:border-r border-white/15 flex flex-col gap-4 order-2 lg:order-1">
            <div className="flex items-center gap-3">
              <div
                className="w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 bg-slate-900"
                style={{ borderColor: def.seriesColor }}
              >
                <FighterPortrait characterId={def.id} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono text-slate-400 tracking-widest">
                  {def.englishName}
                </div>
                <h2 className="text-2xl font-black italic leading-none text-white">{def.name}</h2>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-black text-white"
                    style={{ backgroundColor: def.seriesColor }}
                  >
                    {def.archetypeLabel}
                  </span>
                  <span className="text-xs font-bold text-yellow-300">{def.title}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed bg-white/5 p-3 rounded-xl border border-white/10">
              {def.tagline}
            </p>

            {/* Real Numerical Stats from FighterDef */}
            <div className="space-y-2">
              <div className="text-[11px] font-black tracking-wider text-yellow-300">基礎戰鬥數值</div>
              {[
                { label: '重量（耐擊飛）', val: def.stats.weight, max: 140 },
                { label: '衝刺速度', val: def.stats.runSpeed, max: 18 },
                { label: '空中機動', val: def.stats.airSpeed, max: 14 },
                { label: '跳躍爆發', val: def.stats.jumpForce, max: 20 },
              ].map((st) => (
                <div key={st.label} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-300">
                    <span>{st.label}</span>
                    <span className="text-white tabular-nums">{st.val}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, (st.val / st.max) * 100)}%`,
                        backgroundColor: def.seriesColor,
                      }}
                    />
                  </div>
                </div>
              ))}
              <div className="text-[11px] text-slate-300 font-bold pt-1">
                空中最大跳躍段數：<span className="text-yellow-300">{def.stats.maxJumps} 段</span>
              </div>
            </div>

            <button
              onClick={() => openSkills(def.id)}
              className="mt-auto py-3 px-4 rounded-xl bg-yellow-300 hover:bg-yellow-200 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(250,204,21,0.3)] active:scale-95 transition-transform"
            >
              <Sparkles className="w-4 h-4" />
              進入技能圖鑑（15 招即時預覽）
            </button>
          </div>
        ) : (
          /* SKILL ENCYCLOPEDIA LIST PANEL */
          <div className="pointer-events-auto w-full lg:w-[360px] max-h-[46vh] lg:max-h-none flex flex-col bg-[#0a1223]/92 border-b lg:border-b-0 lg:border-r border-white/15 order-2 lg:order-1">
            {/* Category Tabs: Single (3) / Double (6) / Triple (6) */}
            <div className="grid grid-cols-3 gap-1.5 p-2.5 bg-[#0e182e] border-b border-white/15 shrink-0">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      onClickSound();
                      setCategory(tab.id);
                      const first = ALL_SKILL_IDS.map((id) => def.skills[id]).find(
                        (s) => s && s.category === tab.id
                      );
                      if (first) {
                        setSelectedSkillId(first.id);
                        onPlaySkill(charId, first.id);
                      }
                    }}
                    className={`py-2 px-1 rounded-lg text-[11px] font-black transition-all border ${
                      active
                        ? `${tab.badge} border-white shadow-sm`
                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Skill Icon Cards */}
            <div className="flex-1 overflow-y-auto p-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2 content-start">
              {groupSkills.map((sk) => {
                const active = sk.id === selectedSkill.id;
                const isBench = sk.qualityStatus === 'benchmark';
                return (
                  <button
                    key={sk.id}
                    onClick={() => handleSelectSkill(sk.id)}
                    className={`relative flex flex-col items-center gap-1.5 p-2 rounded-xl border text-left transition-all active:scale-95 ${
                      active
                        ? 'bg-yellow-400/20 border-yellow-300 shadow-[0_0_16px_rgba(250,204,21,0.28)]'
                        : isBench
                          ? 'bg-amber-500/12 border-amber-300/60 hover:bg-amber-500/20'
                          : 'bg-white/5 border-white/10 hover:bg-white/10 opacity-80'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1 z-10 px-1 py-px rounded text-[8px] font-black leading-none ${
                        isBench ? 'bg-amber-400 text-slate-950' : 'bg-slate-800/90 text-slate-300'
                      }`}
                    >
                      {isBench ? '★完成' : '待重製'}
                    </span>
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-white/25 bg-slate-950 shrink-0">
                      {sk.iconUrl && (
                        <img
                          src={sk.iconUrl}
                          alt={sk.label}
                          className="w-full h-full object-cover"
                          draggable={false}
                        />
                      )}
                      <span className="absolute bottom-0.5 right-0.5 px-1 py-px rounded bg-black/80 text-[9px] font-black text-yellow-300 tabular-nums">
                        {sk.id.split('').join('→')}
                      </span>
                    </div>
                    <div className="w-full text-center">
                      <div className="text-[11px] font-black text-white truncate">{sk.label}</div>
                      <div className="text-[9px] font-bold text-sky-200/80 truncate">
                        {sk.attackType ?? sk.category}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* CENTER: OPEN INTERACTIVE 3D DRAG-TO-ROTATE STAGE */}
        <div
          className="pointer-events-auto relative flex-1 min-h-[200px] cursor-grab active:cursor-grabbing touch-none order-1 lg:order-2"
          onPointerDown={(e) => {
            draggingRef.current = true;
            lastXRef.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            const dx = e.clientX - lastXRef.current;
            lastXRef.current = e.clientX;
            onRotatePreview(dx * 0.012);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          {/* Floating subtle viewport hints & zoom controls */}
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 border border-white/15 flex items-center gap-1.5 text-[10px] font-bold text-white/90">
            <MoveHorizontal className="w-3.5 h-3.5 text-yellow-300" />
            拖曳旋轉 3D 模型
          </div>

          <div className="pointer-events-auto absolute bottom-3 right-3 flex items-center gap-1.5">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleZoom(-1.0);
              }}
              aria-label="放大"
              className="w-9 h-9 rounded-lg bg-[#0b1325]/85 hover:bg-[#172442] border border-white/20 flex items-center justify-center"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleZoom(1.0);
              }}
              aria-label="縮小"
              className="w-9 h-9 rounded-lg bg-[#0b1325]/85 hover:bg-[#172442] border border-white/20 flex items-center justify-center"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* RIGHT PANEL (Only in Skills view): Selected Skill Real Spec Inspector + Replay */}
        {view === 'skills' && (
          <div className="pointer-events-auto w-full lg:w-[300px] p-4 bg-[#0a1223]/92 border-t lg:border-t-0 lg:border-l border-white/15 flex flex-col gap-3 order-3 overflow-y-auto shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-yellow-300 bg-slate-950 shrink-0 shadow-[0_0_16px_rgba(250,204,21,0.3)]">
                {selectedSkill.iconUrl && (
                  <img
                    src={selectedSkill.iconUrl}
                    alt={selectedSkill.label}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded bg-yellow-300 text-slate-950 text-[10px] font-black tabular-nums">
                    {selectedSkill.id.split('').join(' → ')}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                      selectedSkill.qualityStatus === 'benchmark'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {selectedSkill.qualityStatus === 'benchmark' ? '★ 獨立實作已完成' : '待重製（舊草稿）'}
                  </span>
                </div>
                <h3 className="text-lg font-black text-white truncate mt-0.5">
                  {selectedSkill.label}
                </h3>
                <div className="text-[11px] font-bold text-sky-300">
                  {selectedSkill.attackType ?? '獨立技能'}・{selectedSkill.rangeLabel ?? '中距離'}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed bg-white/5 p-2.5 rounded-xl border border-white/10">
              {selectedSkill.summary}
            </p>

            {selectedSkill.designNote && (
              <div
                className={`text-[11px] leading-relaxed p-2.5 rounded-xl border ${
                  selectedSkill.qualityStatus === 'benchmark'
                    ? 'bg-amber-500/12 border-amber-300/60 text-amber-100'
                    : 'bg-sky-500/10 border-sky-300/35 text-sky-100'
                }`}
              >
                {selectedSkill.designNote}
              </div>
            )}

            {/* Real Single-Source-of-Truth Combat Metrics */}
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400 font-bold">總傷害值</div>
                <div className="text-base font-black text-amber-300 tabular-nums">
                  {skillStats.totalDamage}%
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400 font-bold">最大擊飛值</div>
                <div className="text-base font-black text-rose-300 tabular-nums">
                  {skillStats.maxKnockback.toFixed(1)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400 font-bold">冷卻時間</div>
                <div className="text-base font-black text-sky-300 tabular-nums">
                  {skillStats.cooldownSec}s
                </div>
              </div>
              <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400 font-bold">動作時長</div>
                <div className="text-base font-black text-emerald-300 tabular-nums">
                  {selectedSkill.totalFrames}F
                </div>
              </div>
            </div>

            <div className="mt-auto flex items-center gap-2 pt-1">
              <button
                onClick={handleReplay}
                className="flex-1 py-2.5 rounded-xl bg-yellow-300 hover:bg-yellow-200 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重播技能預覽
              </button>
              <button
                onClick={() => {
                  onClickSound();
                  onPlaySkill(charId, selectedSkill.id);
                }}
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center"
                title="播放"
              >
                <Play className="w-4 h-4 fill-white" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
