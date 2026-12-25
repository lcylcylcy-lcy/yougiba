// 120 招資產稽核：每角色 15 招資料、圖示檔、VFX 實作、sfx case、動畫 case、幀數合理性
import fs from 'node:fs';
const chars = [['pikachu', 'pikachuSkills'], ['cinnamoroll', 'cinnamorollSkills'], ['spiderman', 'spidermanSkills'], ['avocado', 'avocadoSkills'], ['aooni', 'aooniSkills'], ['steelgate', 'steelgateSkills'], ['donggua', 'dongguaSkills'], ['xiyuxu', 'xiyuxuSkills']];
const order = ['1', '2', '3', '12', '21', '13', '31', '23', '32', '123', '132', '213', '231', '312', '321'];
// VFX 實作可分佈於 vfx.ts 與 vfx/ 專屬模組
const vfxAll = fs.readFileSync('src/game/vfx.ts', 'utf8')
  + fs.readdirSync('src/game/vfx').filter((f) => f.endsWith('.ts'))
    .map((f) => fs.readFileSync(`src/game/vfx/${f}`, 'utf8')).join('\n');
const audio = fs.readFileSync('src/game/audio.ts', 'utf8');
const fighterMesh = fs.readFileSync('src/game/fighterMesh.ts', 'utf8');
let fail = 0;
for (const [id, file] of chars) {
  const s = fs.readFileSync(`src/characters/${file}.ts`, 'utf8');
  for (const k of order) {
    const icon = `public/assets/skills/${id}/${k}.png`;
    const hasData = new RegExp(`'${k}':\\s*\\{`).test(s);
    const hasIcon = fs.existsSync(icon) && fs.statSync(icon).size > 1000;
    if (!hasData || !hasIcon) { console.error(`MISSING ${id} ${k} data=${hasData} icon=${hasIcon}`); fail++; }
  }
  const styles = [...s.matchAll(/vfxStyle:\s*'([^']+)'/g)].map((m) => m[1]);
  const missing = styles.filter((st) => !vfxAll.includes(`'${st}'`));
  const sfxKeys = [...s.matchAll(/sfxKey:\s*'([^']+)'/g)].map((m) => m[1]);
  const sfxMissing = sfxKeys.filter((k) => !audio.includes(`case '${k}'`));
  const animIds = [...s.matchAll(/animId:\s*'([^']+)'/g)].map((m) => m[1]);
  const animMissing = animIds.filter((a) => !fighterMesh.includes(a));
  const totals = [...s.matchAll(/totalFrames:\s*(\d+)/g)].map((m) => +m[1]);
  const cds = [...s.matchAll(/cooldownFrames:\s*(\d+)/g)].map((m) => +m[1]);
  const badFrames = totals.filter((t) => t <= 0).length + cds.filter((c) => c <= 0).length;
  console.log(`${id}: skills=${styles.length} vfxMissing=${missing.length ? missing.join(',') : 'none'} sfx=${sfxKeys.length} sfxUnique=${new Set(sfxKeys).size} sfxMissing=${sfxMissing.length ? sfxMissing.join(',') : 'none'} animMissing=${animMissing.length ? animMissing.join(',') : 'none'} badFrames=${badFrames}`);
  if (styles.length !== 15 || missing.length || sfxMissing.length || animMissing.length || badFrames) fail++;
}
// 大耳狗第二批門檻：15 招專屬 sfx（全唯一）+ qualityStatus 標記齊全
const cinna = fs.readFileSync('src/characters/cinnamorollSkills.ts', 'utf8');
const cinnaSfx = [...cinna.matchAll(/sfxKey:\s*'(cinna_[^']+)'/g)].map((m) => m[1]);
if (cinnaSfx.length !== 15 || new Set(cinnaSfx).size !== 15) { console.error(`CINNA SFX NOT 15 UNIQUE: ${cinnaSfx.length}/${new Set(cinnaSfx).size}`); fail++; }
if ((cinna.match(/qualityStatus:/g) || []).length !== 15) { console.error('CINNA qualityStatus != 15'); fail++; }
// 蜘蛛人第三批門檻：15 招專屬 sfx（全唯一）+ qualityStatus 標記齊全 + 專屬 VFX 模組 15 case
const spidey = fs.readFileSync('src/characters/spidermanSkills.ts', 'utf8');
const spideySfx = [...spidey.matchAll(/sfxKey:\s*'(spidey_[^']+)'/g)].map((m) => m[1]);
if (spideySfx.length !== 15 || new Set(spideySfx).size !== 15) { console.error(`SPIDEY SFX NOT 15 UNIQUE: ${spideySfx.length}/${new Set(spideySfx).size}`); fail++; }
if ((spidey.match(/qualityStatus:/g) || []).length !== 15) { console.error('SPIDEY qualityStatus != 15'); fail++; }
const spideyVfx = fs.existsSync('src/game/vfx/spidermanVfx.ts') ? fs.readFileSync('src/game/vfx/spidermanVfx.ts', 'utf8') : '';
const spideyStyles = [...spidey.matchAll(/vfxStyle:\s*'([^']+)'/g)].map((m) => m[1]);
const spideyVfxMissing = spideyStyles.filter((st) => !spideyVfx.includes(`case '${st}'`));
if (spideyVfxMissing.length) { console.error(`SPIDEY VFX MODULE MISSING CASES: ${spideyVfxMissing.join(',')}`); fail++; }
// 酪梨第四批門檻：15 招專屬 sfx（全唯一）+ qualityStatus 標記齊全 + 專屬 VFX 模組 15 case
const avo = fs.readFileSync('src/characters/avocadoSkills.ts', 'utf8');
const avoSfx = [...avo.matchAll(/sfxKey:\s*'(avo_[^']+)'/g)].map((m) => m[1]);
if (avoSfx.length !== 15 || new Set(avoSfx).size !== 15) { console.error(`AVO SFX NOT 15 UNIQUE: ${avoSfx.length}/${new Set(avoSfx).size}`); fail++; }
if ((avo.match(/qualityStatus:/g) || []).length !== 15) { console.error('AVO qualityStatus != 15'); fail++; }
const avoVfx = fs.existsSync('src/game/vfx/avocadoVfx.ts') ? fs.readFileSync('src/game/vfx/avocadoVfx.ts', 'utf8') : '';
const avoStyles = [...avo.matchAll(/vfxStyle:\s*'([^']+)'/g)].map((m) => m[1]);
const avoVfxMissing = avoStyles.filter((st) => !avoVfx.includes(`case '${st}'`));
if (avoVfxMissing.length) { console.error(`AVO VFX MODULE MISSING CASES: ${avoVfxMissing.join(',')}`); fail++; }

// 皮卡丘第七批門檻：15 專屬 sfx 唯一 + qualityStatus 誠實（僅已驗收 1/13 為 benchmark，其餘 13 needs_rework）+ 專屬 VFX 類別齊全
const pika = fs.readFileSync('src/characters/pikachuSkills.ts', 'utf8');
const pikaSfx = [...pika.matchAll(/sfxKey:\s*'(electric_[^']+)'/g)].map((m) => m[1]);
if (pikaSfx.length !== 15 || new Set(pikaSfx).size !== 15) { console.error(`PIKA SFX NOT 15 UNIQUE: ${pikaSfx.length}/${new Set(pikaSfx).size}`); fail++; }
const pikaBench = (pika.match(/qualityStatus: 'benchmark'/g) || []).length;
const pikaRework = (pika.match(/qualityStatus: 'needs_rework'/g) || []).length;
if (pikaBench !== 2 || pikaRework !== 13) { console.error(`PIKA qualityStatus bench=${pikaBench} rework=${pikaRework}, expect 2/13`); fail++; }
const pikaClasses = ['PikachuZigzagBlinkVfx','PikachuRepelBurstVfx','PikachuChargeMergeVfx','PikachuCapacitorPadVfx','PikachuIronWhipVfx','PikachuLorentzRailVfx','PikachuBallLightningVfx','PikachuFaradayCageVfx','PikachuRailgunVfx','PikachuAuroraCurtainVfx','PikachuStormCloudVfx','PikachuOscilloscopeVfx','PikachuEmpBlackoutVfx'];
const pikaClassMissing = pikaClasses.filter((c) => !vfxAll.includes(`class ${c}`));
if (pikaClassMissing.length) { console.error(`PIKA BESPOKE VFX CLASSES MISSING: ${pikaClassMissing.join(',')}`); fail++; }

// 218FS 四角色門檻：15 招專屬 sfx 全唯一 + qualityStatus 齊全 + 專屬 VFX 模組 15 case
for (const [file, prefix, vfxFile] of [['aooniSkills','aooni_','aooniVfx'],['steelgateSkills','gate_','steelgateVfx'],['dongguaSkills','donggua_','dongguaVfx'],['xiyuxuSkills','xiyu_','xiyuxuVfx']]) {
  const src = fs.readFileSync(`src/characters/${file}.ts`, 'utf8');
  const sfx = [...src.matchAll(new RegExp(`sfxKey:\\s*'(${prefix}[^']+)'`, 'g'))].map((m) => m[1]);
  if (sfx.length !== 15 || new Set(sfx).size !== 15) { console.error(`${file} SFX NOT 15 UNIQUE: ${sfx.length}/${new Set(sfx).size}`); fail++; }
  if ((src.match(/qualityStatus:/g) || []).length !== 15) { console.error(`${file} qualityStatus != 15`); fail++; }
  const vfx = fs.existsSync(`src/game/vfx/${vfxFile}.ts`) ? fs.readFileSync(`src/game/vfx/${vfxFile}.ts`, 'utf8') : '';
  const styles = [...src.matchAll(/vfxStyle:\s*'([^']+)'/g)].map((m) => m[1]);
  const missingCases = styles.filter((st) => !vfx.includes(`case '${st}'`));
  if (missingCases.length) { console.error(`${file} VFX MODULE MISSING CASES: ${missingCases.join(',')}`); fail++; }
}

console.log(fail ? `AUDIT FAILED (${fail})` : 'AUDIT OK: 120 skills data+icons+vfx+sfx+anim present');
process.exit(fail ? 1 : 0);
