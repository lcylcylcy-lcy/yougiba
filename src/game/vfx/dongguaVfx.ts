import { BespokeVfxEffect } from './pikaVfxHelpers';
import { createFs218Vfx } from './fs218VfxEngine';

/**
 * 冬瓜哥哥專屬 VFX 模組：15 招 style 對應 fs218VfxEngine kind，
 * family='donggua'（粉/黃/彩虹、星星/麥克風/彩虹弧簽名形狀）。
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組。
 */
export function createDongguaVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  switch (style) {
    case 'donggua_momo_family': // 1 MOMO家族大出動
      return createFs218Vfx('donggua', 'proj', x, y, facing);
    case 'donggua_revolution67': // 2 「67革命」
      return createFs218Vfx('donggua', 'dash', x, y, facing);
    case 'donggua_joy_shield': // 3 歡樂護罩
      return createFs218Vfx('donggua', 'guard', x, y, facing);
    case 'donggua_garbage_truck': // 12 垃圾車碾壓
      return createFs218Vfx('donggua', 'stomp', x, y, facing);
    case 'donggua_rainbow_orbit': // 21 彩虹環繞
      return createFs218Vfx('donggua', 'orbit', x, y, facing);
    case 'donggua_mic_whip': // 13 麥克風迴旋
      return createFs218Vfx('donggua', 'whip', x, y, facing);
    case 'donggua_bedwetting_flood': // 31 尿床洪水
      return createFs218Vfx('donggua', 'slam', x, y, facing);
    case 'donggua_joy_bounce': // 23 歡樂彈跳
      return createFs218Vfx('donggua', 'upper', x, y, facing);
    case 'donggua_donggua_drop': // 32 冬瓜重墜
      return createFs218Vfx('donggua', 'meteor', x, y, facing);
    case 'donggua_kids_tornado': // 123 兒童台龍捲
      return createFs218Vfx('donggua', 'vortex', x, y, facing);
    case 'donggua_fireworks67': // 132 「67煙火」
      return createFs218Vfx('donggua', 'burst', x, y, facing);
    case 'donggua_momo_dome': // 213 MOMO結界
      return createFs218Vfx('donggua', 'dome', x, y, facing);
    case 'donggua_joy_cannon': // 231 三連歡樂砲
      return createFs218Vfx('donggua', 'cannon', x, y, facing);
    case 'donggua_rainbow_cross': // 312 彩虹交叉
      return createFs218Vfx('donggua', 'cross', x, y, facing);
    case 'donggua_donggua_ult': // 321 冬瓜哥哥全場大出動・終
      return createFs218Vfx('donggua', 'ult', x, y, facing);
    default:
      return null;
  }
}
