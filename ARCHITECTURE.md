# 優級吧！(yougiba) — 架構說明

本專案採用 **邏輯層與表現層完全分離** 的 60Hz 確定性平台派對格鬥架構，支援 1～4 名本機玩家、團隊戰、道具系統，並預留 **自訂角色 / `.glb` 模型** 與 **Rollback 連線對戰** 擴充介面。

## 目錄結構

- `src/core/` — **純 TypeScript 確定性模擬核心**（零 Three.js / React / DOM 依賴）
  - `types.ts`：完整資料結構、`GameMode` (`stock` / `timed` / `team`)、`MatchConfig`、4 人 `FighterSnapshot`、`ItemSnapshot`、`packInput` / `unpackInput` (11-bit)。
  - `rules.ts`：物理常數、擊飛曲線、道具間隔與確定性 PRNG (`nextRandom`)。
  - `simulation.ts`：60Hz 固定幀模擬（移動、二段跳、防禦/破防、閃避、道具拾取/投擲/爆炸、Super Cutscene、命數/計時/團隊勝負判定）。
  - `ai.ts`：CP 等級 1～9 的多角色 AI（回台救援、道具追擊、團隊識別）。
  - `input.ts`：支援 1P (WASD+J/K/L/U/I/E)、2P (方向鍵+小鍵盤)、3P/4P (Web Gamepad)。
  - `netcode.ts`：`RollbackBuffer`、`computeStateHash()`、`cloneSnapshot()`、`LoopbackTransportStub`。
- `src/characters/`
  - `registry.ts`：4 名角色（皮卡丘、大耳狗、蜘蛛人、酪梨）與 JSON 驗證/註冊表；每角色 15 招獨立技能在 `*Skills.ts`（60 招，組合 1/2/3/12/21/13/31/23/32/123/132/213/231/312/321）。
  - 美術/介面參考《任天堂明星大亂鬥》設計語言（選角牆、玩家卡、傷害 % HUD、READY TO FIGHT 橫幅、KO 演出），不複製任天堂資產；現行角色含第三方 IP，公開發布前需版權評估。
  - 技能品質：皮卡丘 15 招 benchmark（1、13 使用者驗收）；大耳狗第二批已有專屬 VFX 模組與 15 招專屬 sfx，qualityStatus=needs_rework 待視覺驗收；蜘蛛人/酪梨待同規格提升。
  - `template.ts`：開發者自訂角色範本。
- `src/stages/`
  - `registry.ts`：3 座大型 3D 舞台（`天界聖域` 32u、`炎鐵要塞` 34u、`櫻嵐高塔` 30u）。
- `src/game/` — **Three.js 3D 表現層**
  - `fighterMesh.ts`： sculpted 有機骨架建模（`LatheGeometry`、`CapsuleGeometry`、`TubeGeometry`、`ExtrudeGeometry`）與狀態動畫。
  - `stageMesh.ts`：全景繪製遠景、多層前/中/遠景、動態齒輪/浮島/櫻花燈籠與環境粒子。
  - `vfx.ts`：打擊火花、衝擊環、爆炸、飛行道具與技能 VFX 分派；皮卡丘專屬模組在 `vfx/pikachu*.ts`，大耳狗專屬模組在 `vfx/cinnamorollVfx.ts`，戰鬥與圖鑑預覽共用同一實作（`spawnSkillCastVfx`）。
  - `renderer.ts`：`GameSceneManager`（純平移鎖定角度追蹤鏡頭、Super 鏡頭拉近、`char_preview` 轉盤展示、`podium` 勝利頒獎台、軟體 WebGL 降級防護）。
  - `hitboxDebug.ts`：4 人即時 3D Hurtbox / Hitbox / Shield / 道具框偵錯。
  - `audio.ts`：Web Audio 合成音效（打擊/跳躍/爆炸/道具/必殺/KO）與可開關的主機風 BGM 循環。
- `src/components/` — **主機風格 UI**
  - `TitleScreen` (內建於 `App.tsx`)、`CharacterSelect.tsx`、`StageSelect.tsx`、`CombatHud.tsx`、`ResultsScreen.tsx`、`DevDrawer.tsx`、`FighterPortrait.tsx`、`CharacterEncyclopedia.tsx`（角色/技能圖鑑，預覽共用戰鬥技能實作）、`MobileControls.tsx`（左搖桿上撥跳、右三技能鈕顯示技能圖）、`SkillShowcase.tsx`。

## 如何擴充自訂角色與 3D 模型

1. 可直接在遊戲內點擊右上角工具按鈕 →「新增角色」貼上並驗證 JSON 即時試玩。
2. 正式新增角色可於 `src/characters/registry.ts` 註冊 `CharacterDef` 並填入 `portraitUrl`。
3. 若要匯入自製 `.glb` / `.gltf` 骨骼模型，可在 `src/game/fighterMesh.ts` 內擴充 `GLTFLoader` 分支，依 `FighterSnapshot.state` 切換 `AnimationMixer` 剪輯。

## 如何接入線上連線 (Online Multiplayer)

1. 使用 WebSocket / WebRTC 建立傳輸層，取代 `src/core/netcode.ts` 的 `LoopbackTransportStub`。
2. 每幀交換 `packInput()` 產生的 2-byte 封包。
3. 收到遠端異步輸入時，透過 `RollbackBuffer` 回退至該幀快照並重新執行 `stepSimulation()` 至最新幀；定時比對 `computeStateHash()` 確保多端完全同步。

## 專案狀態

持續更新見 `PROJECT_STATUS.md`（完成度、60 招進度、已知問題、下一批任務）。技能資產稽核：`npm run test:audit`。
