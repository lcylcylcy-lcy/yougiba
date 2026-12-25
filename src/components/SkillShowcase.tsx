import { Play, Sparkles, X } from 'lucide-react';
import { getCharacter } from '../characters/registry';
import { ALL_SKILL_IDS, SkillSequenceId } from '../core/skillTypes';
import { HudFighterSnapshot } from '../game/renderer';

interface SkillShowcaseProps {
  open: boolean;
  player: HudFighterSnapshot;
  onClose: () => void;
  onCastSkill: (skillId: SkillSequenceId) => void;
}

const GROUPS: { id: 'single' | 'double' | 'triple'; title: string; badge: string }[] = [
  { id: 'single', title: '單鍵技能（3）', badge: 'bg-amber-400 text-slate-950' },
  { id: 'double', title: '雙鍵獨立組合（6）', badge: 'bg-sky-400 text-slate-950' },
  { id: 'triple', title: '三鍵獨立終極（6）', badge: 'bg-rose-400 text-white' },
];

/**
 * In-battle quick 15-Skill Showcase Drawer displaying real bespoke PNG icons
 * and letting players one-click cast every independent permutation skill ('1'..'321').
 */
export function SkillShowcase({ open, player, onClose, onCastSkill }: SkillShowcaseProps) {
  if (!open) return null;
  const def = getCharacter(player.characterId);

  return (
    <div className="pointer-events-auto fixed inset-y-0 left-0 z-40 w-full max-w-sm bg-[#0b1222]/96 border-r-2 border-yellow-300/60 shadow-[8px_0_32px_rgba(0,0,0,0.65)] flex flex-col text-white">
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-amber-500/20 to-sky-500/18 border-b border-white/15">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-yellow-300" />
          <div>
            <div className="text-sm font-black tracking-wide">
              {def.name}・15 招獨立技能展示
            </div>
            <div className="text-[10px] text-slate-300 font-semibold">
              點擊任一招式即可於場上立即重置冷卻並施放測試
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-hidden p-3 space-y-4">
        {GROUPS.map((grp) => {
          const items = ALL_SKILL_IDS.map((id) => def.skills[id]).filter(
            (s): s is NonNullable<typeof s> => Boolean(s && s.category === grp.id)
          );
          return (
            <div key={grp.id} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded text-[10px] font-black ${grp.badge}`}>
                  {grp.title}
                </span>
              </div>
              <div className="space-y-1.5">
                {items.map((sk) => {
                  const cd = player.skillCooldowns[sk.id] ?? 0;
                  const isActive = player.activeSkillId === sk.id;
                  return (
                    <div
                      key={sk.id}
                      className={`p-2 rounded-xl border transition-colors flex items-center justify-between gap-2.5 ${
                        isActive
                          ? 'bg-yellow-400/20 border-yellow-300'
                          : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {/* Real standalone PNG skill icon */}
                      <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-white/25 bg-[#050d1f]">
                        {sk.iconUrl ? (
                          <img
                            src={sk.iconUrl}
                            alt={sk.label}
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-black text-yellow-300">
                            {sk.id}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-px rounded bg-[#050d1f] border border-white/20 text-[10px] font-black text-yellow-300 tabular-nums shrink-0">
                            {sk.id.split('').join('→')}
                          </span>
                          <span className="text-xs font-black truncate">{sk.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[9px] text-sky-200/85 font-bold">
                          {sk.attackType && <span>{sk.attackType}</span>}
                          {sk.rangeLabel && <span>・{sk.rangeLabel}</span>}
                        </div>
                        <p className="text-[10px] text-slate-300 leading-snug mt-0.5 line-clamp-1">
                          {sk.summary}
                        </p>
                      </div>

                      <button
                        onClick={() => onCastSkill(sk.id)}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-slate-950 text-[10px] font-black flex items-center gap-1 active:scale-95 transition-transform"
                        title={`立即施放 ${sk.label}`}
                      >
                        <Play className="w-2.5 h-2.5 fill-slate-950" />
                        {cd > 0 ? '施放' : '施放'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
