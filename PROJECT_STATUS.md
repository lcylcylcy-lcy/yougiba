# PROJECT_STATUS — 優級吧！(yougiba)

更新：2026-12-25 第三十批（li 重測擊飛停頓，本地未 push）

## 第三十批（li 重測：每次有人被擊飛就停一下、手感卡）
- 真因：hitstop 是全場凍結——applyHit 每次命中把 authored hitstop（技能資料 2–13 幀）直接設為 state.hitstopFrames，stepSimulation 在凍結期間整幀 return（所有角色+投射物全停）。60Hz 下重擊=100–217ms 全停，4 人混戰一秒多次，讀起來像卡頓。盾擋更誇張（hitstop-1，最高 12 幀）、三連招施放固定凍 8 幀。
- 修復（中央映射，不動 60 招資料、皮卡丘 1/13 資料不變）：rules 新增 effectiveHitstopFrames——authored ≤5（輕/中擊飛）→0 幀不凍結、6–9（重）→1 幀、≥10（super）→上限 2 幀；盾擋完全不凍結；三連招施放 8→2 幀；KO 保留小停頓 5→4 幀（約 67ms，KO_HITSTOP_FRAMES）。最終 KO 的 ko_slow GAME 橫幅 84 幀維持（結算轉場，非擊飛停頓）。確定性不變（純函數映射，rollback hash 仍一致）。
- test:combat 新增 hitstop 6 項（映射三段、重擊飛 sim 內 ≤1 幀、盾擋 0 幀、KO 小停頓）；forcedHit 改量測期間最大擊飛速度（少了凍結後 120% 受害者會在量測窗內飛出邊界重生、速度歸零，舊量法失效）。
- 測試：tsc/build/audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：li 手機實機手感需上傳後再測；若仍覺得頓，下一步嫌疑是受擊 hitstun/擊飛初速曲線而非凍結。

## 第二十九批（li 回報四項；必殺技未做，等 yae 決定）
- 結算/排名：找到真因——match_over 時先切 podium view，tick 末 HUD emit 只在 battle view 執行，App 永遠收不到 match_over，結算畫面從未出現。改為 phase_change 當下立即 emitHud，GAME 橫幅（ko_slow 84 幀）後進結算；結算畫面短橫屏一屏化（4 欄排名卡、壓縮 banner/按鈕、不捲動）。
- 技能特效加濃：中央 boostVfxObject 於 spawn 時對所有特效材質提升飽和（HSL s×1.5+0.18）、additive 顏色 ×1.45 抗 ACES 沖淡、emissive 增強、base opacity 提高；涵蓋 bespoke 60 招、基本粒子、投射物、道具、皮卡丘 1/13 模組（動態材質每 15 幀補 boost，flag 防重複；近白/灰不變霓虹）。大耳狗/蜘蛛人/酪梨 mat() 改 pooledBasicMaterial（opacity 建立時即加濃，baseOpacity 捕捉到的就是加濃值）。
- 選關卡一屏：短橫屏左右並排（預覽 flex 撐滿+縮圖列 52px、規則欄壓縮、開戰鈕入畫面），overflow hidden 不滑動；桌面版不變。
- 偶發卡頓：bespoke 材質池（dispose 歸還不銷毀，存活期間仍各自獨立保淡出）；本機模擬每幀最多 3 步、丟棄積壓（卡頓後不再 6 步追趕螺旋，短暫慢動作代替凍結；線上維持全追趕保同步）。
- 測試：tsc/build/audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：li 手機實機結算/選關卡版面、特效濃度、卡頓改善需上傳後再測。

## 第二十八批（li 手機實測第二輪）
- 選角：全域膠囊圓角把名冊卡變圓圈被切→改 16px 圓角+名字列壓縮；短橫屏隱藏模式 pills（擋選擇地圖）與 READY 橫幅（與選擇地圖同功能）、右上說明卡壓縮（tagline 2 行、能力條/技能列縮小）、名冊卡 aspect 1.28、底部四卡強制 4 欄 56px 高（原 2 欄兩列溢出）。
- 主畫面：底部選單再壓縮全入畫面、副標換行不擋 logo、隱藏 badge/註腳、attract 鏡頭再拉近（z 21–26）角色放大。
- 對戰：右技能鈕移除被切的名字條（改數字徽章+圖示）、鈕/搖桿縮小下移；底部 HUD 卡壓扁（隱藏技能列、頭像縮小）不擋場地；KO 橫幅縮 0.62+半透明+上移、顯示 110→82 幀，READY/GAME 同步縮小。
- 鏡頭再放大跟自己：zoom 25.5–35（原 28.5–38.5）、focus 權重 0.65→0.78、pan 死區 0.14 防抖；test:camera 18/18。
- 偶發大卡：根因嫌疑為特效首次施放 shader 編譯+geometry 上傳+分配集中一幀，及技能圖示首次解碼、音效噪聲 buffer 每次重建。修復：60 招 VFX 於主畫面/選角逐幀預熱（場下微縮渲染一次後隱藏保留，程式快取不釋放）、大耳狗/蜘蛛人/酪梨常用幾何改共享快取不 dispose、MobileControls 預載預解碼全技能圖示、音效共用 1 秒噪聲 buffer。
- 測試：tsc/build/audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：li 手機實機版面與卡頓需上傳後再測。

## 第二十七批（li 手機實測主畫面修復）
- 問題：上方白色空白沒滿版、標題副標重疊、底部計時賽/團隊戰被切、角色太小被蓋。根因：短橫屏手機（寬<1024、高~390）落入直向堆疊版面，標題+5 列選單溢出。
- 修復：html 深藍底+theme-color、body/game-root position:fixed inset:0+100dvh 滿版延伸（safe-area padding）；短橫屏（landscape max-height 560px）主畫面改左右並排（標題左、選單右、角色展示中間背景）、按鈕/字級壓縮不切不重疊（logo line-height 1.05、副標間距）；attract 展示鏡頭拉近（z 31.5–37.5→24–29）角色放大。
- 測試：見本批 commit。未驗證：li 手機實機版面需上傳後再測。

## 第二十六批（yae 提供圖片做紙片角色）
- yae 提供皮卡丘（藍底）/大耳狗（白底，本身已透明）/蜘蛛人（白底）三張圖，要求去背使用。處理：邊緣 flood-fill 去背（皮卡丘藍底含耳臂間封閉藍色區塊一併清除、白邊貼紙描邊保留；蜘蛛人白底 flood、眼罩白眼因黑描邊封閉保留）、裁切、高度正規化 640px，存 public/assets/characters/{pikachu,cinnamoroll,spiderman}.png（432×640 / 1360×640 / 599×640）。去背結果已合成深色底預覽目視確認乾淨無殘底。
- paperArt 改載入圖片：IMAGE_ART 表（自訂角色之後加 PNG+一筆設定即可），程序立繪作即時 fallback、圖片載入後同 canvas 替換並 needsUpdate；立牌邊緣依圖片 alpha 剪影膨脹重繪；portrait 直接用 PNG。酪梨維持程序繪製。大耳狗畫布加寬 1024（長耳）+平面寬度依 getPaperAspect，角色高度正規化（皮卡丘 580/蜘蛛人 560/大耳狗 460，腳底對齊）。
- 測試：tsc 0、build 成功（dist 含三圖）、audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：實機立牌質感與相對大小，需上傳後 yae 實測。

## 第二十五批（壓克力立牌厚度）
- yae 問紙片可否有厚度，核准推薦的壓克力立牌厚度。paperArt 新增 getPaperEdgeTexture：立繪剪影膨脹 7px 填白的邊緣紋理（依角色快取）。fighterMesh 紙片改為立牌組：正面+背面立繪平面夾 7 層白色剪影層（總厚 0.16 世界單位），膨脹邊緣正面看是透明壓克力白邊，轉身時看得到擠出厚度；共用同一 geometry，每角色 9 平面，效能影響可忽略。
- 翻面改真 Y 軸旋轉（原 scale.x 紙薄翻轉），中途側面顯示厚度不再消失；squash/lean/bob/受擊閃白（含邊緣層）動畫不變。未加底座（跳躍時浮空底座會怪）。
- 測試：tsc 0、build 成功、audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：實機厚度質感，需 yae 上傳後實測。

## 第二十四批（2.5D 紙片角色）
- yae 實測 3D 建模截圖（尾巴錯位、腳分離、臉朝側）覺得都很怪，核准改 2.5D 紙片、還原度更高。新增 src/game/paperArt.ts：Canvas 2D 程序繪製四角色立繪（640×640 透明、賽璐璐上色+乾淨描邊、原作比例特徵：皮卡丘梨形身/長耳黑尖/紅頰/閃電尾、大耳狗特寬頭/長垂耳/藍眼粉頰/捲尾、蜘蛛人修長人體/蛛網紋/白眼罩/紅藍分區、酪梨梨形果身/果肉前片/果核肚/葉芽），紋理依角色快取共用。
- fighterMesh.ts 重寫為 billboard 紙片（介面不變）：平面永遠面向相機、左右翻轉平滑過渡、2D 變形動畫（idle 呼吸、走跑 bob+前傾、跳落拉伸、攻擊前衝、閃避傾斜、受擊閃白、落地 squash、勝利跳躍）；60 招各有紙片動畫類型表（lunge/spin/rise/slam/shoot/guard/dash/hop，audit animMissing 維持 none）。影子/槽位圈/護盾/buff 環/斬擊弧保留。效能：每角色 1 張紋理+1 平面，取代數十個 3D 部件。
- 圖鑑/選角/HUD portrait 改用同一立繪（portraitBaker 改為回傳 paperArt data URL，不再 WebGL 烘焙；FighterPortrait 改 object-contain）。戰鬥邏輯/技能/皮卡丘 1/13 未動。
- 測試：tsc 0、build 成功、audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：實機立繪還原度與紙片手感（本環境無瀏覽器截圖），需 yae 上傳後實測再微調。

## 第二十三批（角色建模重做）
- yae 實測回饋建模醜不還原，要求四隻一起改、盡量還原原作比例。fighterMesh 新增雕刻工具：lathe 車削剖面身體、extrude 剪影（尖耳/垂耳/葉）、tapered 漸細肢體。
- 皮卡丘：梨形圓胖身體、寬頰頭低接身體、長尖耳黑尖、扁圓紅頰、背部雙棕紋貼合曲面、閃電尾原比例、短手長扁腳。
- 大耳狗：小身體+特寬橢圓頭、長扁垂耳垂掛兩側（含淺藍內耳）、螺旋管捲尾、短手橢圓腳；移除藍色項圈（原作無）。
- 蜘蛛人：修長人體比例、V 形收腰軀幹、窄下巴橢圓頭罩、漸細四肢、經典配色分區（紅袖/手套/靴、藍腿/側腹）、移除方塊側腹。
- 酪梨：單一梨形果身（寬底窄頂）、同輪廓果肉前片、果核下移、尖葉、細手臂。
- 骨架介面/動畫/戰鬥邏輯不變，皮卡丘 1/13 未動；tsc/build/audit/rollback/visual/combat/balance/online/ai/perf/camera 全過。未驗證：實機視覺（本環境無法截圖 3D），需 yae 上傳後實測。

## 第二十二批（運鏡調整）
- yae 要求：運鏡不要太晃、只要跟隨玩家，保留一點點打擊震動。相機邏輯抽到 src/game/camera.ts（純函數可測）：以本地真人為主跟隨（線上用 onlineSlot、本機用第一個 human 槽，權重 65%＋全體中點 35% 保對手入鏡；KO/無真人退回全體取景）；平移平滑率 6.0→2.6/s 並加 0.1 死區；zoom 範圍 27.5–44.5 收窄為 28.5–38.5、距離反應減半、平滑率獨立降至 1.4/s＋0.45 死區，不再隨角色移動抽拉；移除大招戲劇 zoom-in（原拉到 14.5）。
- 打擊震動保留但大幅縮小：隨機抖動（最大約 0.47 單位）改為正弦平滑偏移、上限 0.12 單位，輕擊更小；只改呈現層，模擬 screenShake 與 rollback hash 不動，皮卡丘 1/13 未動。
- 新增 test:camera 15/15（跟隨權重、zoom 範圍/反應、無 overshoot、死區、抖動目標下相機穩定、震動上限與平滑）；tsc/build/audit/rollback/visual/combat/balance/online/ai/perf 全過。未驗證：實機運鏡手感（需 yae 上傳後實測）。

## 第二十一批（全部介面改版）
- yae 核准方向：深藍底、乾淨留白、糖果色（藍#1689ff/綠#09aa61/琥珀#f59e0b）大圓角膠囊按鈕、圓潤字體（Fredoka/Nunito/Noto Sans TC，同 cyparty）、原生 App 質感、不要太花太雜；推翻先前 Smash 斜切硬陰影風格。
- 全畫面統一：主選單/選角/舞台/線上大廳/圖鑑/HUD/結算/設定(DevDrawer)/暫停。移除 skew 斜切、黑粗邊、硬陰影、italic；卡片圓角+白邊微光+柔陰影；按鈕全域膠囊形+按壓 scale .96 彈簧回饋；畫面進場 screen-in 上浮轉場；深藍漸層底。未改角色建模與戰鬥邏輯。
- 測試：tsc 0、build 成功、audit/rollback/visual/combat/balance/online/ai/perf 全過。未驗證：實機視覺（需 yae 上傳後看）。

## 第二十批（效能+橫屏滿版）
- 熱點：本機對戰每幀 rollback 深拷貝快照（無人讀）已移除；attract 階段 HUD 每 2 幀觸發 React 全 App 重繪已停、戰鬥 HUD 降至 15Hz+phase/KO 即時；VFX 粒子/投射物/道具材質改物件池（不再每顆新建+dispose）；陰影 pass 隔幀更新（同解析度/柔邊）；pixelRatio 上限 2 且 backing pixels ≤3.6M（手機橫屏不受影響、4K 桌面不爆量）；新增 FPS/frame/drawcall overlay（F3 或 ?perf=1）+ test:perf 11/11。未降畫質：抗鋸齒/陰影/特效數量不變。
- 橫屏滿版：viewport-fit=cover、100dvw/dvh、安全區 padding、visualViewport/orientation resize、直屏手機「請橫屏遊玩」提示、短橫屏（max-height 500px）標題/選單壓縮、各畫面 overflow-y-auto 防裁切。未改介面風格與角色建模（yae 要另行討論）。
- 未驗證：iPhone17/電腦實機 FPS（需 yae 上傳後實測，可開 ?perf=1 看數字）、橫屏實機版面。
美術方向（2026-12-24 yae 改定）：**參考 cyparty 感覺、原生 App 質感**——深藍底、乾淨留白、糖果色圓角按鈕、圓潤字體，不要太花太雜、不要簡約高級；之後所有改動先問 yae 偏好討論、不猜效果。角色為皮卡丘/大耳狗/蜘蛛人/酪梨（注意版權風險，公開發布前需評估）。

## 整體完成度（誠實估，依可執行可測試功能）
約 **63%**（商業級目標）。骨架完整可玩，四角色 60 招皆專屬 VFX 模組+專屬 sfx，rollback 同步核心已本機驗證（延遲/丟包/亂序下與離線真值一致），部署定案：前端 GitHub Pages 子路徑 /yougiba/、後端 li cy 的 Firebase（RTDB）；SDK/config 已接、線上對戰開始流程已接線（等牧師套用 rules+啟用匿名登入後雙裝置實測）、大耳狗/蜘蛛人/酪梨待視覺驗收、未實機/瀏覽器視覺驗收。

## 系統狀態
| 系統 | 狀態 | 證據/備註 |
|---|---|---|
| 建置/部署 | ✅ Pages 子路徑 | vite base=/yougiba/；60 技能圖+3 舞台預覽改 import.meta.env.BASE_URL 前綴（tsx 環境 fallback /yougiba/）；preview 驗證 /yougiba/ 與技能圖 200 | 原 npm install 因 esbuild peer 衝突失敗，已升 esbuild ^0.28；tsc 0 錯誤；vite build 成功（JS 1.18MB/gzip318KB，chunk 警告；dist 21MB） |
| 核心模擬 | 實作完成待驗收 | src/core/simulation.ts 37KB，60Hz 確定性、擊飛/防禦/道具/AI 1-9 |
| 角色模型/動畫 | 2.5D 紙片待視覺驗收 | paperArt.ts Canvas 立繪 billboard + 2D 變形動畫（第二十四批）；品質未截圖驗證 |
| 技能 60 招 | 資料/圖示/VFX/sfx/動畫齊全 | audit 驗證 60/60；皮卡丘 benchmark；大耳狗 cinnamorollVfx.ts、蜘蛛人 spidermanVfx.ts、酪梨 avocadoVfx.ts，各 +15 專屬 sfx+qualityStatus=needs_rework，skillsReady=true（AI 可用連招）；四角色皆專屬模組 |
| 圖鑑 | 實作完成待驗收 | CharacterEncyclopedia 28KB，預覽共用 playPreviewSkill |
| 手機操作 | 實作完成待實機 | MobileControls 左搖桿上撥跳、右三技能鈕用技能圖 |
| 多人連線 | 同步核心✅／Firebase SDK 已接入待雲端設定 | RollbackSession 已驗證；第十三批：安裝 firebase SDK、src/core/firebaseAdapter.ts 實作 RtdbAdapter（initializeApp/getDatabase/ref/set/update/onValue/onDisconnect，dynamic import 不進首包）、公開 web config 預設值（yougiba-67c5b，env 可覆蓋）、匿名登入 signInAnonymously（失敗回 null 本機照玩）、database.rules.json 最小權限（auth 必須、房主改 meta、玩家只能寫自己 slot/inputs）、OnlineLobby 房間 UI（建立/代碼加入/玩家列表）接標題畫面。第十四批：選角/準備/房主選地圖寫入 meta、status lobby→playing 同步雙方進同一局（buildOnlineMatchConfig 保證同設定）、RollbackSession 接 FirebaseRoomTransport 輸入同步、離開/房主關房/onDisconnect presence、線上重賽改回主選單防 desync、無 Firebase 本機照玩；新增 test:online 假 RTDB 雙人流程測試 14/14（600 幀 hash 一致）。待牧師 Console：啟用 Authentication 匿名登入、套用 database.rules.json，之後雙裝置實測 |
| UI (Smash 風) | 部分完成 | 選角牆/玩家卡/% HUD 已有；本批新增 READY TO FIGHT 橫幅 |
| 音效/BGM | 實作完成待驗收 | audio.ts Web Audio 合成 |
| 自動測試 | 已建立 | test:audit + test:rollback + test:visual + test:combat（第十批）+ test:balance（第十二批：60招數值邊界）+ test:online（第十四批：線上流程） |

## 60 招進度表
| 角色 | 組合 | 招名 | 資產 | 狀態 |
|---|---|---|---|---|
| 皮卡丘 | 1 | 靜電貼貼・電弧彈跳 | 圖示✓ 資料✓ | 正式驗收（使用者初步驗收，品質基準） |
| 皮卡丘 | 2 | Z 字折射・電光步 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 3 | 靜電炸毛・斥力脈衝 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 12 | 電荷標記・瞬移合流 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 21 | 電磁跳板・後空反彈 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 13 | 避雷尾針・雙極落雷 | 圖示✓ 資料✓ | 正式驗收（使用者初步驗收，品質基準） |
| 皮卡丘 | 31 | 銅線甩尾・鐵尾放電鞭 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 23 | 洛倫茲彈射・感應跳躍 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 32 | 感應滾輪・球型閃電落擊 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 123 | 法拉第籠・四極圍困放電 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 132 | 電磁軌道砲・音爆穿透 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 213 | 帶電塵捲・電漿極光帶 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 231 | 積雨電網・對流雷雲陣 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 312 | 示波器裂縫・正交駐波 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 皮卡丘 | 321 | 地磁反轉・超新星停電衝擊 | 圖示✓ 資料✓ | 專屬VFX類別+專屬sfx，待視覺驗收(needs_rework) |
| 大耳狗 | 1 | 雲朵噗噗彈 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 2 | 大耳旋風 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 3 | 甜點星爆 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 12 | 羽翼微風滑翔 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 21 | 彩虹雲墊彈跳 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 13 | 積雨雲昇柱 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 31 | 月桂肉桂漩渦 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 23 | 青羽上昇氣流 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 32 | 星糖流星雨 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 123 | 極光雲海天柱・終 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 132 | 心型絲帶旋風 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 213 | 晶露泡泡穹頂 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 231 | 甜心雲雨灑落 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 312 | 銀風十字雙弧 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 大耳狗 | 321 | 天穹雲冠輝煌 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 1 | 蛛絲射擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 2 | 蛛絲擺盪突進 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 3 | 蜘蛛網張開 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 12 | 雙腕連射蛛束 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 21 | 回旋蛛鞭飛踢 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 13 | 高空蛛錨急墜 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 31 | 同心蛛震環 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 23 | 蛛絲旋風龍捲 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 32 | 蜘蛛感應反擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 123 | 交鋒銀絲雙刃 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 132 | 鈎索昇龍重拳 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 213 | 六角蛛繭防壁 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 231 | 蛛箭齊發連襲 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 312 | 赤網裂地重擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 蜘蛛人 | 321 | 赤紅蛛影風暴・終 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 1 | 果核投擲 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 2 | 旋轉滾輪衝撞 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 3 | 果殼震反擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 12 | 大地重踏震波 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 21 | 果核環繞護衛 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 13 | 翠藤長鞭掃擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 31 | 翡翠重拳碎地 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 23 | 盤根岩柱昇擊 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 32 | 巨核流星重墜 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 123 | 森綠旋風漩渦 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 132 | 金種破片爆裂 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 213 | 翡翠草木聖盾 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 231 | 三連果核重砲 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 312 | 碧綠地裂交叉 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |
| 酪梨 | 321 | 翡翠泰坦破天・終 | 圖示✓ 資料✓ | 實作完成(專屬VFX模組+專屬sfx)待視覺驗收 |

## 已知 Bug / 技術債
1. ~~npm install peer 衝突~~（本批修復 esbuild 版本）
2. ~~ARCHITECTURE/metadata 過時~~（第二批同步現行角色/名稱）
3. JS 已分割 three 593KB/react 218KB/index 382KB（gzip 149/68/105KB）；dist 仍含 src/assets 全複製（未用 portrait/stage 圖待瘦身）
4. ~~冗餘歷史（12 幀）無法承受 >12 連續丟包~~（第十七批 ack+重送修復，本地驗證）；斷線重連回同一局第十八批本地實作（同 uid reclaim+在局 peer 快照 resync+fillRange 補缺幀；真實 Firebase/實機未驗證，見第十八批限制）
5. ~~酪梨缺專屬模組/sfx/qualityStatus~~（第四批完成）；AI 連招佇列現四角色皆可用
6. 無瀏覽器/實機視覺驗證紀錄；本環境無 headless 瀏覽器，未截圖

## Top 10 改善（優先序）
1. 多人連線傳輸層（WebSocket 房間+ack/重送，接上已驗證的 RollbackSession）
2. 大耳狗瀏覽器視覺驗收（截圖逐招）後升 benchmark
3. 蜘蛛人瀏覽器視覺驗收（截圖逐招）後升 benchmark
4. ~~酪梨專屬模組化~~（第四批完成）；酪梨瀏覽器視覺驗收（截圖逐招）後升 benchmark
5. 瀏覽器實機視覺驗收流程（截圖回歸：標題/選角/圖鑑/戰鬥/手機尺寸）
6. Bundle code-split 與資產瘦身（首載速度）
7. ~~Smash KO 演出+勝利結算~~（第十批 KO 橫幅；第十一批結算 1st-4th 名次/得分/剩餘命數/獎項徽章）
8. ~~戰鬥判定自動化測試~~（第十批 test:combat）；平衡數值調校待實機回饋
9. 文件同步（ARCHITECTURE/metadata 改現行角色與名稱）
10. 版權資產評估與原創化備案

## 本批測試結果（2026-12-23）
- npm install：修復前失敗（esbuild peer），修復後成功 182 packages
- tsc --noEmit：通過 0 錯誤
- vite build：通過（chunk >500KB 警告）
- vite preview：root 200、技能圖 200
- npm run test:audit：60/60 資料+圖示通過
- 未驗證：實際畫面截圖、技能施放手感、多人連線、手機觸控

## 本批測試結果（2026-12-23 第二批）
- tsc --noEmit：通過 0 錯誤（vite manualChunks 需函式形式，已修正）
- vite build：通過；three 593KB / react 218KB / index 382KB（gzip 149/68/105KB），three chunk 仍 >500KB 警告
- npm run test:audit：強化版通過（60 招資料+圖示+VFX+sfx case+動畫 case+幀數；大耳狗 sfx 15/15 唯一、qualityStatus 15/15；蜘蛛人 sfxUnique=5、酪梨=6）
- vite preview：root 200、大耳狗技能圖 200
- 圖鑑共用確認：playPreviewSkill 與戰鬥同走 spawnSkillCastVfx(sk.vfxStyle)+playSkillSfx(sk.sfxKey)，大耳狗新模組自動共用
- 未驗證：大耳狗 15 招實際畫面/手感/音效聽感（無瀏覽器截圖）、AI 連招實戰、手機觸控

## 本批測試結果（2026-12-23 第三批）
- 新增 src/game/vfx/spidermanVfx.ts（15 招獨立輪廓：錐絲球/斜錨擺盪/放射網盤/雙股編織/套索環/垂錨/三層震環/絲流龍捲/感應鋸齒/雙刃X/鈎索昇龍/六角繭穹頂/扇形蛛箭/赤網裂地/蛛徽風暴，各有延遲/成長/淡出生命週期）；vfx.ts 蜘蛛人改 fallthrough 派發至專屬模組，移除舊共用 switch 本體
- 15 專屬 sfx（spidey_* 全唯一，audio.ts 各自合成參數）；qualityStatus=needs_rework 15/15 誠實標記待視覺驗收；registry skillsReady=true（AI 連招可用，ai.ts:67 依此開佇列）
- tsc --noEmit：通過 0 錯誤；vite build：通過（index 397KB/gzip110KB，three chunk >500KB 警告同前）
- npm run test:audit：強化版通過（新增蜘蛛人門檻：sfx 15 唯一+qualityStatus 15+專屬模組 15 case 齊全；spiderman sfxUnique=15，酪梨仍 6）
- vite preview：root 200、蜘蛛人技能圖 200
- 圖鑑共用確認：renderer playPreviewSkill 與戰鬥同走 spawnSkillCastVfx(sk.vfxStyle)+playSkillSfx(sk.sfxKey)，蜘蛛人新模組自動共用，單一實作
- 皮卡丘 1/13 未動（diff 無 pika 檔案）
- 未驗證：蜘蛛人 15 招實際畫面/手感/音效聽感（無瀏覽器截圖）、AI 連招實戰、手機觸控

## 本批測試結果（2026-12-23 第四批）
- 新增 src/game/vfx/avocadoVfx.ts（15 招獨立輪廓：拋物果核/胎紋滾輪/雙半果殼盾/裂環碎石柱/三核軌道/螺旋藤鞭/翡翠晶簇拳/纏根岩柱/隕星火尾震坑/雙藤葉龍捲/金種破片/藤編穹頂/三連砲口環/地裂交叉刃/酪梨徽記泰坦風暴，各有延遲/成長/淡出生命週期）；vfx.ts 酪梨改 fallthrough 派發至專屬模組，移除舊共用 switch 本體
- 15 專屬 sfx（avo_* 全唯一，audio.ts 各自合成參數，skillTypes SkillSfxKey 同步擴充）；qualityStatus=needs_rework 15/15 誠實標記待視覺驗收；registry skillsReady=true（AI 連招可用）
- tsc --noEmit：通過 0 錯誤；vite build：通過（index 413KB/gzip113KB，three chunk >500KB 警告同前）
- npm run test:audit：強化版通過（新增酪梨門檻：sfx 15 唯一+qualityStatus 15+專屬模組 15 case 齊全；四角色 sfxUnique 皆 15）
- vite preview：root 200、酪梨技能圖 200
- 圖鑑共用確認：renderer playPreviewSkill 與戰鬥同走 spawnSkillCastVfx(sk.vfxStyle)+playSkillSfx(sk.sfxKey)，酪梨新模組自動共用，單一實作
- 皮卡丘 1/13 未動（diff 無 pika 檔案）
- 未驗證：酪梨 15 招實際畫面/手感/音效聽感（無瀏覽器截圖）、AI 連招實戰、手機觸控

## 本批測試結果（2026-12-23 第五批，方案C）
- src/core/netcode.ts 重寫擴充：computeStateHash 改全狀態雜湊（原僅 x/y/vx/vy/傷害/命數，投射物/冷卻/技能佇列/計時器變化偵測不到=假同步）；RollbackBuffer 加 recordedMask（原 getInput 無法區分「未收到」與「空輸入」，預測會誤判）+淘汰改刪全部過期（原僅刪恰 frame-capacity，跳幀會漏刪）；新增 RollbackSession（遠端輸入預測=重複上次確認、遲到輸入觸發回滾重模擬、封包冗餘帶最近 12 幀輸入抗丟包、confirmedThrough 增量追蹤供 ack）；新增 LoopbackTransport（種子化確定性延遲/抖動亂序/丟包/重複注入，tick 驅動）；LoopbackTransportStub 保留相容
- 新增 scripts/test-rollback.ts（npm run test:rollback）：雙 peer（酪梨 vs 大耳狗，道具開）各 990 幀腳本化輸入，5 情境（零延遲／6f／12f+抖動5f亂序／8f+抖動4f+丟包20%+重複10%／18f+抖動8f+丟包35%），最終全狀態 hash 與 canonical 全狀態皆等於離線真值模擬；回滾實際觸發（每 peer 200-370 次、重模擬最高 4791 幀）、丟包實際注入（最高 349 包/向）、無 too-old、遠端輸入全確認無缺口；單元檢查含 hash 敏感度/buffer 語意。測試過程中抓到並修復 confirmedThrough 被 buffer 淘汰打斷的 bug（改增量追蹤）
- tsc --noEmit：通過；npm run build：通過（three chunk >500KB 警告同前）；npm run test:audit：60/60 通過
- 皮卡丘 1/13 未動（diff 僅 netcode.ts/package.json/新測試/PROJECT_STATUS）
- 未驗證：真實網路（WebSocket/WebRTC）、>12 連續丟包（需 ack 重送）、4 人同步、斷線重連、瀏覽器/實機

## 本批測試結果（2026-12-23 第七批）
- 稽核結論：皮卡丘其餘 13 招原已有專屬 VFX 類別（pikachuSingleDouble 7 招/pikachuTripleUltimates 6 招）、15 專屬 sfx 全唯一、獨立 animId/判定、圖鑑戰鬥共用；真正缺口是 qualityStatus 15 招全標 benchmark 但僅 1/13 經使用者驗收
- 修正：其餘 13 招 qualityStatus 改 needs_rework（誠實待視覺驗收），1/13 保持 benchmark 且 diff 確認其區塊零改動；audit 新增皮卡丘門檻（sfx 15 唯一、benchmark=2/needs_rework=13、13 專屬 VFX 類別齊全）
- 未驗證：13 招實際畫面/手感/音效（無瀏覽器截圖），驗收後逐招升 benchmark

## 本批測試結果（2026-12-23 第八批，視覺驗收）
- 瀏覽器截圖嘗試失敗（誠實記錄）：系統 Chrome 啟動被 WebGL domain policy 擋下；下載 chrome-headless-shell 需使用者核准且逾時未執行，不重試。改做靜態渲染檢查
- 新增 scripts/visual-audit.mjs（npm run test:visual）：60 技能圖 PNG 完整性/尺寸/重複/過小檢查。結果：60/60 唯一無重複、53 張 192x192、皮卡丘 7 張 256x256（1/123/132/213/231/312/321，object-cover 顯示無礙，不動基準資產）
- 產出四角色 15 招圖示總覽圖至 workspace/yougiba-screenshots/icons-{pikachu,cinnamoroll,spiderman,avocado}.png 並實際檢視：圖示品質高、每招輪廓獨立；蜘蛛人 3/213/312 皆蛛網主題但構圖不同，可接受
- VFX 色盤靜態檢查：各模組獨立色數 大耳狗21/蜘蛛人10/酪梨15/皮卡丘模組10-22，非單色換色
- tsc 0 錯誤、build 通過、test:audit 60/60、test:visual OK、test:rollback 全過
- 未驗證：3D 實際渲染畫面/動畫/特效時序（需瀏覽器或手機實測），qualityStatus 維持 needs_rework

## 本批測試結果（2026-12-23 第九批，角色/場景/手機）
- 稽核：fighterMesh 四角色程序建模辨識度已有（專屬臉部貼圖/耳朵/尾巴/葉/果核+描邊+接觸陰影）；明顯缺陷=戰鬥轉向 yaw 瞬間翻面、落地無重量回饋、空中無拉伸、跑動無慣性傾斜；場景三主題共用正午光照（黃昏/暮櫻被洗白）；手機搖桿 knob 有 75ms transition 造成拖曳延遲感、無觸覺回饋、左右無 safe-area、長按可能叫出選單、unmount 中途觸控輸入可能卡住
- 修正 fighterMesh：戰鬥 facing yaw 平滑轉向（0.35 lerp，圖鑑預覽/手動拖曳維持 1:1）、落地 squash（依下落速度、衰減）、空中 stretch、地面移動 momentum lean；皆乘算 pose scale、不改技能 pose 本體，皮卡丘 1/13 核心未動
- 修正 renderer：光照 rig 依舞台主題切換（sky 正午/ foundry 暖橘黃昏低角度主光/ blossom 粉色暮光），含 hemi/key/rim/fill 顏色強度與曝光
- 修正 MobileControls：knob 移除 transition 延遲、技能/防禦/跳躍觸覺回饋（navigator.vibrate 守衛）、左右 safe-area inset、禁長按 callout/context menu、unmount 清除全部輸入防卡鍵
- 測試：tsc 0 錯誤、build 通過（three chunk 警告同前）、test:audit 60/60、test:visual OK、test:rollback 全過
- 未驗證：實際畫面/手感/手機觸控與震動（無瀏覽器/實機），數值為保守低風險，待手機實測微調

## 本批測試結果（2026-12-23 第十批，戰鬥驗證+KO 演出）
- 新增 scripts/test-combat.ts（npm run test:combat，23 項檢查）：擊飛曲線隨傷害%單調+超線性、重量影響、命中/落空判定、120% 擊飛速度 >0% 的 1.5 倍、盾擋（零傷害+盾量消耗）、重生無敵、閃避 i-frame（[2,13] 覆蓋判定幀）、冷卻閘門（冷卻中按鍵不重放、到期可再放）、邊界 KO（fall/命數/擊殺歸屬/重生無敵/震動）、最終 KO 進 ko_slow+勝者判定、4 人混戰 3600 幀腳本輸入（命中實際發生、雙跑 hash 一致=確定性、狀態全有限且在範圍、投射物有界）
- 測試過程未發現戰鬥邏輯 bug（初期 5 項失敗為測試時序設定問題：盾需持續按住、閃避 i-frame 需對齊判定幀、冷卻 commit 時序；已修正測試並記錄）
- KO 演出（Smash 風）：SimEvent ko 新增 killerSlot/dirX/dirY/stocksLeft；handleKO 震動依擊飛速度縮放（0.92→最高 1.25）+5 幀 hitstop（確定性、rollback 安全）；vfx 新增沿擊飛反方向的軌跡光痕+雙層衝擊波；HUD 新增斜切紅底「KO!」擊殺橫幅（擊殺者→被擊飛者+剩餘命數，顯示約 110 幀，renderer lastKo 純表現層不進模擬）
- 測試：test:combat 23/23、tsc 0 錯誤、build 通過（three chunk 警告同前）、test:audit 60/60、test:visual OK、test:rollback 全過（KO hitstop 改變混戰節奏，命中 19 次）
- 皮卡丘 1/13 未動（diff 無 pika 檔案）
- 未驗證：KO 橫幅/軌跡實際畫面（無瀏覽器截圖）、擊飛手感與平衡數值（待手機實測）

## 本批測試結果（2026-12-23 第十一批，結算+效能）
- 結算 Smash 強化（ResultsScreen）：名次改 1st/2nd/3rd/4th 大字、新增得分（擊倒-落下，Smash 計分）與剩餘命數、獎項徽章（擊倒王/最高輸出/最強擊飛/零落下，純表現層由既有統計計算）；再戰流程檢查：onRematch→startMatch 重置 config 並重開、重選鬥士/切換地圖/主選單齊全
- 效能：vite 複製 src/assets 改為僅複製實際引用的 2 張舞台預覽圖（原全複製 13MB 含退役角色 portrait/圖示表），dist 21MB→9.6MB；VFX 粒子硬上限 480（滿時淘汰最舊）、材質快取免每幀 traverse、粒子陣列原地壓縮免每幀配置
- 測試：tsc 0 錯誤、build 通過、test:combat OK、test:audit 60/60、test:visual OK、test:rollback 全過
- 皮卡丘 1/13 未動（diff 無 pika 檔案）
- 未驗證：結算畫面實際視覺、粒子上限下四人終極技同放的畫面完整度（需瀏覽器/手機）

## 本批測試結果（2026-12-23 第十二批，60招平衡稽核）
- 方法：逐招統計總傷上限（判定+投射物全中）、100%傷害擊飛、冷卻/總幀、DPS；分佈：單鍵總傷6-15、雙鍵12-35(皮卡丘13基準35)、三鍵21-47；角色總傷上限 皮卡丘375/大耳狗325/酪梨324/蜘蛛人273（蜘蛛人定位高速低傷、皮卡丘偏高）
- 異常與保守調整：皮卡丘123總傷47→41(18→15,22→19)、321總傷46→40(25→22,投射15→12)，皆遠高三鍵中位數~29；酪梨雙鍵擊飛31/32 scaling 1.18/1.22→1.05（雙鍵擊飛逼近三鍵）；大耳狗32三投射總傷26→23；酪梨213防禦三鍵總傷最低且冷卻最長，冷卻165→150
- 新增 scripts/test-balance.ts（npm run test:balance）：依類別邊界防極端值（單鍵傷5-16/雙鍵10-36/三鍵18-42、擊飛/冷卻範圍），並鎖定皮卡丘1總傷13、13總傷35防基準漂移；本批未動1/13數值（diff僅123/321）
- 測試：test:balance OK、tsc 0錯誤、build通過、test:audit 60/60、test:rollback全過、test:combat OK、test:visual OK
- 未驗證：實際對戰平衡（多段全中率、角色重量/移速互動需實機與真人對戰數據）；蜘蛛人總傷明顯偏低是否需補強待實測，不先盲目buff

## 下一批任務
Firebase SDK adapter 實作（等 li cy config）；手機實測回饋修正；3D 逐招截圖驗收（需可用瀏覽器環境）；平衡實測微調（待手機/真人對戰）。

## 架構決策
- 邏輯/表現分離、60Hz 確定性核心保留，不大規模重寫
- 圖鑑與戰鬥共用技能實作
- 美術全面 Smash 設計語言
- 協作：li cy 可下指令、詳細進度同步牧師；發布/刪除/花費/憑證需 yae 同意


## 第十三批（Firebase 接入，2026-12-23）
- 安裝 firebase SDK；firebaseAdapter.ts：dynamic import、匿名登入、失敗降級本機
- 公開 web config 寫入預設值（apiKey 為公開識別碼非密鑰，權限靠 rules+Auth），VITE_FIREBASE_* 可覆蓋
- database.rules.json + firebase.json：auth 必須；meta 僅房主；players/inputs 僅本人 slot；根節點全拒
- OnlineLobby UI：標題畫面「線上對戰」→ 建立房間顯示 6 碼 / 輸入代碼加入 / 玩家在線列表
- 測試：tsc 0、build 通過、audit/rollback/combat/balance/visual 全過
- 卡點（需牧師在 Firebase Console 操作）：1) Authentication → Sign-in method → 啟用「匿名」 2) Realtime Database → Rules → 貼上 database.rules.json 內容並發布 3) 之後雙裝置實測建房/加入/輸入同步；對戰開始流程（房主開打→雙方進同一局）尚未接線，為下一批

## 第十四批（線上對戰開始流程，2026-12-23）
- firebaseTransport：RoomMeta（stageId/mode/stocks/timer/itemFrequency/matchId/characters 快照）+ parseRoomMeta（相容舊房間）+ buildOnlineMatchConfig（雙方同設定、空槽 off）；transport 新增 watchMeta/updateOwnPlayer/hostUpdateMeta/leave（房主離開關房、presence offline）
- OnlineLobby：選角色、準備、房主選地圖（寫 meta）、房主開始（status=playing+matchId+角色快照）、客人 watchMeta 自動進同一局、離開房間；滿房/已開打加入被拒（既有 joinRoom）
- renderer：startOnlineMatch 接 RollbackSession（本機 P1 控制 advance→sendInput、遠端 packet receive 回滾重模擬）；App 線上 slot 的觸控 HUD、線上重賽/重開改回主選單防 desync；無 Firebase 時 initOnline 回 null、本機照玩（既有降級）
- 新增 scripts/test-online-flow.ts（npm run test:online）：假 RTDB 雙人全流程 14 項全過（建房/加入/選角地圖同步/開始/遲到加入拒絕/同設定/600 幀輸入同步 hash 一致/離開/關房/onDisconnect）
- 測試：tsc 0、build 通過、audit/rollback/combat/balance/visual/online 全過
- 未驗證：真實 Firebase 雙裝置連線（待牧師 Console 啟用匿名登入+套用 rules）、真實網路延遲下手感、4 人線上、斷線重連回同一局（目前斷線=presence offline，session 預測續跑）
- 下一批：雙裝置實測修正（待牧師設定）；3D 逐招截圖驗收；平衡實測

## 第十五批（真實 Firebase 雙客戶端實測，2026-12-23）
- 新增 scripts/test-firebase-live.ts（npm run test:firebase-live）：兩個獨立 Firebase app 匿名登入→createRoom/joinRoom→roster/meta 訂閱同步→雙向 input 同步→rules 負向測試（客人寫房主 inputs/meta 應被拒）→leave/關房清理；走正式程式路徑（firebaseTransport）
- 實測結果：卡在本環境網路——匿名登入 auth/network-request-failed；診斷：RTDB 端點可達（未登入回 401，證明 rules 已發布且要求 auth），但 identitytoolkit.googleapis.com（匿名登入端點）從本 VM 出口 proxy 連線 timeout（curl 15-20s 無回應），SDK 與 curl 皆然。屬本機出口限制，非 Firebase 設定問題證據；牧師已啟用匿名登入+發布修正版 rules
- 未驗證：真實雙客戶端建房/加入/輸入同步（需在可連 identitytoolkit 的環境跑：手機/瀏覽器開啟測試版，或 li/yae 本機 node 執行 npm run test:firebase-live）
- 注意（待實測確認）：createRoom 以 set(rooms/{code}) 整房寫入，rules 只在 meta/players/inputs 子路徑授權、房間根節點無 .write，RTDB 規則不向上授權，預期 PERMISSION_DENIED；若實測證實，改為分開寫 meta 與 players/0

## 第十六批（createRoom/rules 相容修正，2026-12-23）
- 修第十五批預警：createRoom 原 set(rooms/{code}) 整房寫入，房間根節點無 .write 授權（rules 只授權 meta/players/{slot}/inputs/{slot}，不向上授權），手機建房預期 PERMISSION_DENIED。改分開寫 players/0 → meta（先寫玩家讓房間在 meta 出現前不可加入；碰撞/孤兒 slot 被 rules 拒時換新房號重試，最多 8 次）
- 全寫入路徑稽核（對照 database.rules.json）：joinRoom set players/{slot}（!exists 或本人 uid ✓，另加雙客人搶同 slot 被拒時重讀換槽重試 4 次）；updateOwnPlayer update players/{slot} ✓；hostUpdateMeta/leave 關房 update meta（hostUid 本人 ✓，status validate ✓）；start/disconnect/onDisconnect set players/{slot}/online（.write 在 players/{slot} 向下涵蓋，online boolean validate ✓）；sendInput set inputs/{slot}（players uid 本人 + frame number validate ✓）；讀取 rooms/{code}、meta、players、inputs 皆在 rooms/{code} .read auth!=null 涵蓋下 ✓。除 createRoom 外無違規路徑，rules 本身不需修改（牧師不用重貼）
- test:online 新增寫入路徑稽核：FakeRtdb 記錄所有 set/update/onDisconnect 路徑，斷言全部落在 rules 授權路徑、且 createRoom 確實分開寫 players/0+meta；17/17 全過
- 測試：tsc 0、build 通過、audit/rollback/online 全過；test:firebase-live 本環境仍連不到 identitytoolkit（同第十五批），未重跑
- 未驗證：真實 Firebase 建房/加入（待手機測試版或可連 identitytoolkit 環境跑 test:firebase-live）

## 第十七批（4 人線上：ack+重送、快照權威 config，2026-12-24，本地 only 未 push）
- 稽核缺口證據：(1) 封包 history 只帶最近 12 幀且無 ack——客人晚進場 >12 幀（>200ms，4 人更常見）或連線停頓 >12 幀，缺口輸入永遠補不回，confirmedThrough 卡住、預測永不修正=永久 desync（confirmedThrough 註解早已預警、未實作）；(2) buildOnlineMatchConfig 用各 peer 本地 roster 決定 human/off，roster 到達時間不同（stale roster 漏 P4／離線幽靈留 roster）會讓各 peer 模擬不同比賽。新增測試先證明舊碼失敗：46 幀停頓 confirmedThrough 卡 199、P4 晚進場 45 幀 confirmedThrough 卡 0、stale/幽靈 roster config 分歧
- 修復 netcode.ts：InputPacket 新增 acks（sender 各 slot confirmedThrough）；RollbackSession 保留自己輸入至 capacity（240 幀）、追蹤各 peer ack，history=最近 12 幀+最舊未 ack 區塊（每包上限 48 幀重送）；未曾 ack 的 peer 不觸發重送（防幽靈 slot 永久灌包），缺口超過 capacity 停止重送（救不回、不無界掃描）；stats 新增 resentInputs。renderer/attachSession 不需改（advance/receive 自動帶 ack）
- 修復 firebaseTransport.ts：buildOnlineMatchConfig 以房主 meta.characters 快照為權威決定 human/off（非空=參戰、''=off；無快照舊房間 fallback roster）；OnlineLobby hostStart 快照只含在線玩家（離線幽靈 slot 變 off）
- 新增測試：test:rollback 46 幀停頓情境（3f 延遲、A→B 200-245 全丟，恢復後 confirmedThrough 全滿、frame260 已回滾修正至真值 hash、最終全狀態=離線真值）+死 peer 重送啟停邊界；test:online 4 人全流程（建房+3 加入、滿房拒第 5 人、stale/幽靈 roster config 一致、P4 晚 45 幀進場、645 幀四 peer hash 一致且每對 confirmedThrough 全滿、無 tooOld），共 25 項全過
- 測試：tsc 0 錯誤、build 通過（three chunk >500KB 警告同前）、test:audit 60/60、test:rollback 全過、test:online 25/25、test:combat OK、test:balance OK、test:visual OK；test:firebase-live 本環境連不到 identitytoolkit（同第十五批），未跑、未宣稱實測
- 皮卡丘 1/13 未動（diff 僅 netcode/firebaseTransport/OnlineLobby/兩測試檔/PROJECT_STATUS，無 pika 檔案與數值）
- 完成度維持約 63% 不灌：本批是本地假 RTDB/loopback 驗證，真實網路未驗證
- 未驗證：真實 Firebase 雙裝置/4 人實機（待可連 identitytoolkit 環境或手機測試版，發布待 yae 決定）、真實網路延遲/停頓下手感與 RTDB 寫入量（重送期間封包較大）、斷線重連回同一局（需快照同步，未實作）、>240 幀（4 秒）停頓仍不可恢復（tooOld desync，無 resync 流程）
- 下一批建議：斷線 presence/重連行為（同 uid 回原 slot+快照 resync 設計）；或真實 Firebase 實測修正（待 yae 發布決定）；3D 逐招截圖驗收

## 第十八批（斷線重連回同一局，2026-12-24，本地 only 未 push）
- 稽核缺口：joinRoom 在 status=playing 一律拒絕（同 uid 也回不去）、大廳同 uid 重進會佔新 slot 留幽靈；缺席 >240 幀（4 秒）後 ack+重送救不回（localInputs/快照環已淘汰），必須快照 resync；頁內斷網後 onDisconnect 已寫 online=false、SDK 重連後無人寫回 true。關鍵發現：現行 rules 下 players/{自己slot} $other validate=true，快照握手可放自己節點，**不需改 rules**（牧師不用重貼）；快照 payload 用 JSON 字串（RTDB 會把整數鍵物件如 skillCooldowns 轉陣列，字串精確往返，實測僅約 4.6KB）
- firebaseTransport：joinRoom 同 uid reclaim（大廳/對局中皆可，保留角色/準備、presence 回 online；陌生 uid 仍拒絕已開打/滿房、closed 房不可 reclaim）；requestReconnect/clearReconnectRequest/watchReconnectRequests/publishReconnectSnapshot/watchReconnectSnapshot（nonce+forSlot 對應、payload 形狀檢查）；transport.start 冪等化+resume()（重設 presence/重訂閱不疊加）
- netcode：SessionSnapshot export/fromSnapshot（hash 驗證、竄改拒絕；快照幀前輸入視為已確認，之後靠 ack+重送補）；InputPacket.fillRange（重連者宣告缺席幀=peer 預測的重複輸入，緊湊區間形式不受 240 幀容量限制，peer 確認後 confirmedThrough 不再卡住、預測相符不回滾；上限 36000 幀防惡意封包）
- renderer/App/OnlineLobby：對局中回答重連請求（任一在局 peer 可答，房主掉線客人也能救；matchId 對應+nonce 去重）、window online 事件 resume presence；大廳輸入房號若 reclaim 到 playing 房間→請求快照（12 秒逾時誠實提示可能無人在線/版本太舊）→以快照進局，不再 frame 0 假開局
- 測試：test:online 25→51 項全過，新增大廳 reclaim/陌生 uid 換槽/presence resume/2 人對局 400 幀缺席（>容量）快照重連後再打 300 幀 hash 一致+缺席確認+無 tooOld/陌生 uid 拒絕/closed 拒絕/竄改快照拒絕/4 人 P4 缺席 355 幀重連後四方 hash 一致且缺席在每位 peer 確認/重連寫入全落在 rules 授權路徑；tsc 0 錯誤、build 通過（three chunk >500KB 警告同前）、test:audit 60/60、test:rollback/combat/balance/visual 全過；test:firebase-live 本環境連不到 identitytoolkit（同第十五批），未跑、未宣稱實測
- 皮卡丘 1/13 未動（diff 僅 netcode/firebaseTransport/renderer/OnlineLobby/App/test-online-flow/PROJECT_STATUS，無 pika 檔案與數值）
- 完成度維持約 63% 不灌：本地假 RTDB 驗證，真實網路未驗證
- 未驗證/限制（誠實）：真實 Firebase 雙裝置重連（待可連 identitytoolkit 環境或手機測試版，發布待 yae 決定）；reclaim 靠匿名登入 uid（同瀏覽器/裝置重載保留，換裝置/清資料=新 uid 無法 reclaim，無帳號系統前無解）；對局中已無任何 peer 在線時無人能給快照（12 秒逾時提示）；快照以回答者狀態為準（回答者若漏收重連者掉線前最後輸入、其他 peer 有收到，理論上仍可能分歧）；重連者以快照幀進局、與即時幀有傳輸延遲差（未做快轉追幀，手感待實機）；舊版本 peer 不會回答快照請求
- 下一批建議：真實 Firebase 實測修正（待 yae 發布決定）；3D 逐招截圖驗收；重連快轉追幀（若實機手感需要）

## 第十九批（AI 品質/難度 + DI + 設定持久化，2026-12-24，本地 only 未 push）
- 稽核缺口：AI 僅 107 行——難度只調 aggro 機率（Lv1/Lv9 手感差異小）、不會撿道具、炸彈隨機丟、回場浪費二段跳、連招固定順序、無 DI/邊緣防守/投射物反應；全專案無 localStorage，靜音/音樂/上次選角設定每次重開歸零；模擬核心無 DI（擊飛中輸入完全無效，與 Smash 手感差距）
- AI 重寫（src/core/ai.ts）：aiProfile 等級只改「打得多好」不改數值——反應間隔 16f(Lv1)→3f(Lv9)、aggro/連招率/DI 技巧隨級上升、Lv6+ 邊緣防守（到崖邊等回場者）、Lv4+ 道具意識（無敵近身時繞去撿）、炸彈在爆風範圍內才丟、回場保留二段跳至低於崖高、連招隨機排列（非固定 1-2-3）、目標選擇偏向收尾高%／剩 1 命對手、高% AI 拉開距離、反應投射物盾/閃、平台下穿追擊；確定性（只用 state.rngState）
- DI 進模擬核心（simulation.ts）：hitstun 空中持方向彎曲擊飛軌跡（朝場內+上），輸入驅動故 rollback 安全，真人與 AI 同享
- 設定持久化（src/core/settings.ts + App 接線）：靜音/音樂開關+上次本地對戰設定（模式/舞台/命數/道具頻率/四槽角色與 AI 等級）存 localStorage、啟動還原；逐欄位驗證（壞資料/未知角色或舞台→預設、數值 clamp、保證至少一真人槽）；線上對戰 config 不寫入（不污染本地設定）
- 新增 test:ai 15 項全過：profile 單調縮放、DI 軌跡差異、Lv9 場外回場成功、Lv9 對木樁傷害 > Lv1×1.3（3 seed）、道具繞行、設定 round-trip/壞資料/clamp/storage；tsc 0、build 通過、audit/rollback/visual/combat/balance/online 全過
- 皮卡丘 1/13 未動（diff 僅 ai/settings/App/simulation DI 段/package.json/test-ai/PROJECT_STATUS，無 pika 檔案與招式數值）
- 完成度維持約 63% 不灌：AI 強度為模擬驗證，真人對戰手感/難度曲線待實機
- 未驗證：真人 vs 各等級 AI 手感、手機上設定還原實測、DI 強度是否合適（14/9 加速度為初值）
- 下一批建議：教學/新手引導或舞台互動；真實 Firebase 實測修正（待 yae 發布，yae 已確認做好再上傳）；3D 逐招截圖驗收
