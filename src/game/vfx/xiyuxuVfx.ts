import { BespokeVfxEffect } from './pikaVfxHelpers';
import { createFs218Vfx } from './fs218VfxEngine';

/**
 * 溪魚許專屬 VFX 模組（218FS 新角色）。
 * 15 招 style 一一對應 fs218VfxEngine kind，family='xiyu'
 * （青 #06b6d4／紫 #a855f7 霓虹，音符子彈飛彈形狀語言）。
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組。
 */
export function createXiyuxuVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  switch (style) {
    case 'xiyu_gatling': // 1 砰砰加特林
      return createFs218Vfx('xiyu', 'proj', x, y, facing);
    case 'xiyu_skate_dash': // 2 滑板突進
      return createFs218Vfx('xiyu', 'dash', x, y, facing);
    case 'xiyu_sonic_guard': // 3 音波護盾
      return createFs218Vfx('xiyu', 'guard', x, y, facing);
    case 'xiyu_bass_slam': // 12 重低音貝斯重擊
      return createFs218Vfx('xiyu', 'slam', x, y, facing);
    case 'xiyu_graffiti_orbit': // 21 塗鴉環繞
      return createFs218Vfx('xiyu', 'orbit', x, y, facing);
    case 'xiyu_bite_grenade': // 13 咬咬手雷
      return createFs218Vfx('xiyu', 'whip', x, y, facing);
    case 'xiyu_bass_stomp': // 31 貝斯震地
      return createFs218Vfx('xiyu', 'stomp', x, y, facing);
    case 'xiyu_spray_upper': // 23 噴漆升空
      return createFs218Vfx('xiyu', 'upper', x, y, facing);
    case 'xiyu_reaper_meteor': // 32 死神飛彈俯衝
      return createFs218Vfx('xiyu', 'meteor', x, y, facing);
    case 'xiyu_bass_vortex': // 123 低音龍捲
      return createFs218Vfx('xiyu', 'vortex', x, y, facing);
    case 'xiyu_graffiti_burst': // 132 塗鴉爆裂
      return createFs218Vfx('xiyu', 'burst', x, y, facing);
    case 'xiyu_rock_dome': // 213 搖滾結界
      return createFs218Vfx('xiyu', 'dome', x, y, facing);
    case 'xiyu_triple_missile': // 231 三連飛彈
      return createFs218Vfx('xiyu', 'cannon', x, y, facing);
    case 'xiyu_sonic_cross': // 312 音波交叉
      return createFs218Vfx('xiyu', 'cross', x, y, facing);
    case 'xiyu_reaper_bass_ult': // 321 超究極死神飛彈低音砲・終
      return createFs218Vfx('xiyu', 'ult', x, y, facing);
    default:
      return null;
  }
}
