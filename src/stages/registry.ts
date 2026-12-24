import { StageDef } from '../core/types';

export const STAGES: StageDef[] = [
  {
    id: 'sky_sanctum',
    name: '天界聖域',
    englishName: 'SKY SANCTUM',
    themeLabel: '陽光浮島・經典三平台',
    description: '懸浮於碧藍瀑布海之上的大理石遺跡，設有發光符文浮台與遠景浮空列島。',
    theme: 'sky_sanctum',
    previewUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}src/assets/images/stage_sanctum_1798029033045.jpg`,
    mainGroundY: 0,
    mainWidth: 32,
    platforms: [
      { id: 's_left', x: -9.2, y: 4.5, width: 6.8, thickness: 0.62, passThrough: true },
      { id: 's_right', x: 9.2, y: 4.5, width: 6.8, thickness: 0.62, passThrough: true },
      { id: 's_top', x: 0, y: 8.6, width: 7.4, thickness: 0.62, passThrough: true },
    ],
    blastZones: {
      left: -34,
      right: 34,
      top: 25,
      bottom: -15.5,
    },
    spawnPoints: [-9.5, -3.2, 3.2, 9.5],
  },
  {
    id: 'solar_foundry',
    name: '炎鐵要塞',
    englishName: 'SOLAR FOUNDRY',
    themeLabel: '黃昏齒輪・雙高台要塞',
    description: '佇立於暮色峽谷上空的青銅機械堡壘，巨大黃銅齒輪與熔光導管交織。',
    theme: 'solar_foundry',
    previewUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}src/assets/images/stage_foundry_1798029032688.jpg`,
    mainGroundY: 0,
    mainWidth: 34,
    platforms: [
      { id: 'f_left', x: -10.4, y: 4.6, width: 6.6, thickness: 0.58, passThrough: true },
      { id: 'f_right', x: 10.4, y: 4.6, width: 6.6, thickness: 0.58, passThrough: true },
      { id: 'f_mid', x: 0, y: 7.6, width: 8.2, thickness: 0.58, passThrough: true },
    ],
    blastZones: {
      left: -36,
      right: 36,
      top: 25.5,
      bottom: -16,
    },
    spawnPoints: [-10.5, -3.5, 3.5, 10.5],
  },
  {
    id: 'blossom_spire',
    name: '櫻嵐高塔',
    englishName: 'BLOSSOM SPIRE',
    themeLabel: '暮櫻庭園・對稱決鬥台',
    description: '飄滿櫻花瓣與紅燈籠的朱漆庭園高台，節奏緊湊，適合高手正面對決。',
    theme: 'blossom_spire',
    previewUrl: `${import.meta.env?.BASE_URL ?? '/yougiba/'}src/assets/images/stage_sanctum_1798029033045.jpg`,
    mainGroundY: 0,
    mainWidth: 30,
    platforms: [
      { id: 'b_left', x: -8.6, y: 4.8, width: 6.2, thickness: 0.5, passThrough: true },
      { id: 'b_right', x: 8.6, y: 4.8, width: 6.2, thickness: 0.5, passThrough: true },
    ],
    blastZones: {
      left: -32,
      right: 32,
      top: 24,
      bottom: -15,
    },
    spawnPoints: [-8.8, -2.9, 2.9, 8.8],
  },
];

export function getStage(id: string): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}
