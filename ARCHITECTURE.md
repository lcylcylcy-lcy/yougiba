# 蒼穹亂鬥 Solar Brawl — 架構說明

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
  - `registry.ts`：4 名原創角色（`蓮 REN`、`米菈 MIRA`、`黑曜 KURO`、`琉璃 LYRA`）與 JSON 驗證/註冊表。
  - `template.ts`：開發者自訂角色範本。
- `src/stages/`
  - `registry.ts`：3 座大型 3D 舞台（`天界聖域` 32u、`炎鐵要塞` 34u、`櫻嵐高塔` 30u）。
- `src/game/` — **Three.js 3D 表現層**
  - `fighterMesh.ts`： sculpted 有機骨架建模（`LatheGeometry`、`CapsuleGeometry`、`TubeGeometry`、`ExtrudeGeometry`）與狀態動畫。
  - `stageMesh.ts`：全景繪製遠景、多層前/中/遠景、動態齒輪/浮島/櫻花燈籠與環境粒子。
  - `vfx.ts`：打擊火花、衝擊環、爆炸、必殺光束、飛行道具與 3D 漂浮道具。
  - `renderer.ts`：`GameSceneManager`（純平移鎖定角度追蹤鏡頭、Super 鏡頭拉近、`char_preview` 轉盤展示、`podium` 勝利頒獎台、軟體 WebGL 降級防護）。
  - `hitboxDebug.ts`：4 人即時 3D Hurtbox / Hitbox / Shield / 道具框偵錯。
  - `audio.ts`：Web Audio 合成音效（打擊/跳躍/爆炸/道具/必殺/KO）與可開關的主機風 BGM 循環。
- `src/components/` — **主機風格 UI**
  - `TitleScreen` (內建於 `App.tsx`)、`CharacterSelect.tsx`、`StageSelect.tsx`、`CombatHud.tsx`、`ResultsScreen.tsx`、`DevDrawer.tsx`、`FighterPortrait.tsx`。

## 如何擴充自訂角色與 3D 模型

1. 可直接在遊戲內點擊右上角工具按鈕 →「新增角色」貼上並驗證 JSON 即時試玩。
2. 正式新增角色可於 `src/characters/registry.ts` 註冊 `CharacterDef` 並填入 `portraitUrl`。
3. 若要匯入自製 `.glb` / `.gltf` 骨骼模型，可在 `src/game/fighterMesh.ts` 內擴充 `GLTFLoader` 分支，依 `FighterSnapshot.state` 切換 `AnimationMixer` 剪輯。

## 如何接入線上連線 (Online Multiplayer)

1. 使用 WebSocket / WebRTC 建立傳輸層，取代 `src/core/netcode.ts` 的 `LoopbackTransportStub`。
2. 每幀交換 `packInput()` 產生的 2-byte 封包。
3. 收到遠端異步輸入時，透過 `RollbackBuffer` 回退至該幀快照並重新執行 `stepSimulation()` 至最新幀；定時比對 `computeStateHash()` 確保多端完全同步。
