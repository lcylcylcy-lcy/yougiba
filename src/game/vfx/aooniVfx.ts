import { BespokeVfxEffect } from './pikaVfxHelpers';
import { createFs218Vfx } from './fs218VfxEngine';

/**
 * 青鬼（Aooni）專屬 VFX 模組（218FS 新角色）。
 * 15 招各自有獨立輪廓構成，經 fs218VfxEngine（family='aooni'，青綠/紫家族色 + 奶蛋 motif）以 kind 分型組裝：
 * 1 奶蛋彈射 proj（奶蛋拋物彈跳軌跡+青綠殘影）/ 2 青鬼衝撞 dash（速度線+鬼角殘影）/
 * 3 奸笑震懾 guard（奸笑音波環+紫色護罩反擊）/ 12 打小腿 stomp（貼地低掃衝擊環）/
 * 21 奶蛋環繞 orbit（三顆奶蛋軌道環繞）/ 13 鬼爪撕裂 whip（三道鬼爪弧光橫掃）/
 * 31 陰森撲擊 slam（紫影飛撲+落地壓制）/ 23 雷鳴突刺 upper（沖天爪刺+雷光柱）/
 * 32 天花板墜落 meteor（倒吊墜落+震坑裂環）/ 123 奸笑迴廊 vortex（音波螺旋吸捲）/
 * 132 奶蛋爆裂 burst（奶蛋爆裂+蛋殼碎片放射）/ 213 青鬼結界 dome（結界穹頂+震退）/
 * 231 三連奶蛋 cannon（三段砲口環錯拍連射）/ 312 鬼影交叉 cross（鬼影雙爪 X 斬）/
 * 321 青鬼降臨・終 ult（真身降臨+鬼氣全屏爆發）。
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組；未知 style 回 null 走通用 fallback。
 */
export function createAooniVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  switch (style) {
    case 'aooni_naidan_bounce': // 1 奶蛋彈射
      return createFs218Vfx('aooni', 'proj', x, y, facing);
    case 'aooni_oni_dash': // 2 青鬼衝撞
      return createFs218Vfx('aooni', 'dash', x, y, facing);
    case 'aooni_sly_laugh_guard': // 3 奸笑震懾
      return createFs218Vfx('aooni', 'guard', x, y, facing);
    case 'aooni_calf_kick': // 12 打小腿
      return createFs218Vfx('aooni', 'stomp', x, y, facing);
    case 'aooni_naidan_orbit': // 21 奶蛋環繞
      return createFs218Vfx('aooni', 'orbit', x, y, facing);
    case 'aooni_oni_claw': // 13 鬼爪撕裂
      return createFs218Vfx('aooni', 'whip', x, y, facing);
    case 'aooni_eerie_pounce': // 31 陰森撲擊
      return createFs218Vfx('aooni', 'slam', x, y, facing);
    case 'aooni_thunder_thrust': // 23 雷鳴突刺
      return createFs218Vfx('aooni', 'upper', x, y, facing);
    case 'aooni_ceiling_drop': // 32 天花板墜落
      return createFs218Vfx('aooni', 'meteor', x, y, facing);
    case 'aooni_laugh_corridor': // 123 奸笑迴廊
      return createFs218Vfx('aooni', 'vortex', x, y, facing);
    case 'aooni_naidan_burst': // 132 奶蛋爆裂
      return createFs218Vfx('aooni', 'burst', x, y, facing);
    case 'aooni_oni_barrier': // 213 青鬼結界
      return createFs218Vfx('aooni', 'dome', x, y, facing);
    case 'aooni_triple_naidan': // 231 三連奶蛋
      return createFs218Vfx('aooni', 'cannon', x, y, facing);
    case 'aooni_ghost_cross': // 312 鬼影交叉
      return createFs218Vfx('aooni', 'cross', x, y, facing);
    case 'aooni_descent_ult': // 321 青鬼降臨・終
      return createFs218Vfx('aooni', 'ult', x, y, facing);
    default:
      return null;
  }
}
