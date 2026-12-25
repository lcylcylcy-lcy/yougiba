import { BespokeVfxEffect } from './pikaVfxHelpers';
import { createFs218Vfx } from './fs218VfxEngine';

/**
 * 大鋼門（Steelgate）專屬 VFX 模組。
 * 形狀語言由 fs218VfxEngine 的 'gate' 家族提供（金幣/鋼門），
 * 本模組只負責把 15 招的 vfxStyle 一一對應到引擎 kind；
 * 戰鬥與圖鑑預覽共用 spawnSkillCastVfx → 本模組。
 */
export function createSteelgateVfx(style: string, x: number, y: number, facing: number): BespokeVfxEffect | null {
  switch (style) {
    case 'gate_coin_scatter': return createFs218Vfx('gate', 'proj', x, y, facing); // 1 大撒幣
    case 'gate_gate_clamp': return createFs218Vfx('gate', 'dash', x, y, facing); // 2 夾緊鋼門
    case 'gate_money_shield': return createFs218Vfx('gate', 'guard', x, y, facing); // 3 鈔能力護盾
    case 'gate_gate_stomp': return createFs218Vfx('gate', 'stomp', x, y, facing); // 12 鋼門重踏
    case 'gate_coin_orbit': return createFs218Vfx('gate', 'orbit', x, y, facing); // 21 金幣環繞
    case 'gate_bill_whip': return createFs218Vfx('gate', 'whip', x, y, facing); // 13 鈔票鞭
    case 'gate_butt_flame': return createFs218Vfx('gate', 'slam', x, y, facing); // 31 屁股噴火
    case 'gate_jet_liftoff': return createFs218Vfx('gate', 'upper', x, y, facing); // 23 噴射升空
    case 'gate_gate_meteor': return createFs218Vfx('gate', 'meteor', x, y, facing); // 32 鋼門隕墜
    case 'gate_coin_tornado': return createFs218Vfx('gate', 'vortex', x, y, facing); // 123 撒幣龍捲
    case 'gate_vault_burst': return createFs218Vfx('gate', 'burst', x, y, facing); // 132 金庫爆裂
    case 'gate_gate_fortress': return createFs218Vfx('gate', 'dome', x, y, facing); // 213 鋼門要塞
    case 'gate_coin_cannon': return createFs218Vfx('gate', 'cannon', x, y, facing); // 231 三連金幣砲
    case 'gate_double_gate_cross': return createFs218Vfx('gate', 'cross', x, y, facing); // 312 雙門交叉
    case 'gate_trump_nuke': return createFs218Vfx('gate', 'ult', x, y, facing); // 321 川普核彈・終
    default: return null;
  }
}
