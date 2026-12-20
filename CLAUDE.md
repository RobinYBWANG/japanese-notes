# Project: 日文學習 — Cascading Context(模式三/原生 Projects 版)

本 project 的定位:維護《大家的日本語》初級筆記,並發佈到 GitHub Pages https://robinybwang.github.io/japanese-notes/
Stack / 工具:單檔 HTML(minna-notes.html 約 28MB,內嵌 VOICEVOX 音檔)、VOICEVOX 語音包(docs\語音包工具\)、GitHub Pages、Playwright 驗證
慣例:繁體中文、回答簡短、用純文字提問(不用選項卡);**母版制度已於 2026-08-21 廢除**,所有檔案只有一份、網站檔都在 `docs\`;**2026-09-08 起整個專案資料夾就是 git repo**(CLAUDE.md、_context/ 也在 git 裡,Windows／Mac 兩台靠 git 同步);**課程內容一動,總學習那邊要一起更新**(見下節);**commit 一律等使用者說「可以」才做**(他要先自己開檔看過;
覆蓋本機檔案則不用問)、push 一律使用者自己按;新增或修改任何內容後順手跑一次「整理筆記」skill 並補產對應音檔

## 課程更新的連帶工作(2026-08-23 定案)

**只要動到任何一課的內容 —— 單字、動詞、文法、朗讀、測驗 —— 都要讓「總學習」跟著更新。**
總學習有五個分頁:單字總表／文法總表／動詞總表／朗讀總表／測驗,外加文法總表上方的小考。

會自動跟上的(前端即時算,不用做事):
- 單字總表、動詞總表、文法總表
- 各課測驗與總學習測驗的題目池(直接讀 workbook 與 QUIZ_GRAMMAR)

**不會自動跟上,一定要重跑產生器**:
| 動到什麼 | 要跑什麼 |
|---|---|
| 單字/詞性/文法點 | `docs\語音包工具\gen_grammar_quiz.py` — 重產文法小考題庫(各課小考與文法總表小考共用) |
| 該課朗讀 | `docs\語音包工具\gen_reading.py <課號>` — 重產朗讀套組(JS 樣板也要同步改) |
| 以上任何一項 | `docs\語音包工具\本機補音檔.py` — 補新句子的音檔 |
| 測驗題 | 手改 `QUIZ_GRAMMAR[n]`;新增課次記得**該課要有題**(第2課曾經 0 題) |

最後跑驗證:`test_voice_full.mjs`(minna)、`test_kana.mjs`(kana)、`test_autoplay.mjs`。

**全站音檔一律 VOICEVOX,不用瀏覽器內建語音**(2026-10-24 起 n5-grammar 也是)。聲音:各筆記頁三個(2/11/13);**N5 總單字、N5 總文法只用一個(14)**,使用者定案。
引擎念錯的字統一加在 `docs\語音包工具\read_fix.py`(各產生器共用);各頁產生器與測試對照見 `語音包工具\README.md` 開頭的表。
n5-vocab 改內容後跑 `n5vocab_audio.py` + `test_n5vocab.mjs`;n5-grammar 跑 `n5grammar_audio.py` + `test_grammar.mjs`。

## 小考一輪的題數上限(2026-10-04 定案)

**題庫本身不限制,只限制「一輪出幾題」**;考完按「🔁 重考」再從題庫隨機抽一輪。
題庫比上限小的時候就全部出完。

| 小考 | 一輪題數 | 常數 |
|---|---|---|
| 各課 文法小考 | **60** (題庫大於 60 時,各文法點輪流抽,不被單一點吃掉) | `GQ_ROUND` |
| 各課 動詞小考 | **30** | `VB_ROUND` |
| 各課 助詞小考 | **30**(重考改抽 **50**) | `JQ_SIZE` / `JQ_SIZE2` |
| 助詞總表 小考 | **50** | `JQ_ALLSIZE` |
| 量詞小考 | **30**(勾的量詞種類輪流抽) | `CT_ROUND` |
| 單字總表 / 動詞總表 / 形容詞總表 小考 | **整份題庫**(不限) | — |
| 各課 單字小考 / 形容詞小考 | **整份題庫**(該課的字本來就不多) | — |

動詞小考另有兩個勾選框:**加入例句**(配前面學過的名詞,`jp_vb_obj`)、
**時態**(打勾才考 ません/ました/ませんでした,不打勾只考 ます;各課 `jp_vb_tense`、總表 `jp_av_tense`)。

**連接詞**分頁每課都有(`CONJ_FROM=1`,資料是 `CONJ_ALL` 一張表,上色規則同助詞頁;還沒確定課次的 `data-les=99`;只靠上色、不標課次標籤;總學習另有連接詞總表);**副詞**分頁只有第8課起才有(`ADV_FROM`);**形容詞**分頁則是該課有形容詞單字才出現(第4〜6課一個都沒有,就不放;第7課因文法用到 早い／小さい 而有)。副詞分頁有自己的小考(題庫＝副詞表那六個),勾**配形容詞**(`jp_ad_adj`)會配一個該課形容詞考整句。

各課與總表的**形容詞小考**有一個勾選框:**副詞**(各課 `jp_aj_adv`、總表 `jp_aa_adv`)。打勾後每個形容詞配一個隨機的程度副詞
(副詞分頁那六個:とても/けっこう/ちょっと/あまり/そんなに/全然),抽到配否定的那三個就改考否定形,
順便練到形容詞否定。一輪題數不變(＝該課形容詞數),按🔁重考會重抽副詞。

## 大家的日本語 初級二筆記 —— 2026-12-16 開始

`docs\minna2-notes.html`:初級一(`minna-notes.html`,第1〜12課)在 2026-12-16 上完,初級二是**第13〜25課**(依課本目次)。
架構照抄初級一(`docs\語音包工具\make_minna2.py` 產生空白頁;**有內容之後不要再跑**,會蓋掉)。
- 內部課號 n＝1〜13 → 顯示第(n+12)課(`LES_OFF=12`);**數字＝14、總學習＝15**(初級一是 13、14)。資料的 `lessons["1"]` 就是第13課。
- localStorage 的課次／分頁／訪客備註／播放課次用 `jp2_` 開頭,不跟初級一互蓋;語音設定與欄寬共用。GA 書名 `BOOK='大家的日本語 初級二'`。
- 副詞分頁、助詞小考每課都有(`ADV_FROM=1`、`JQ_FROM=1`);助詞表、連接詞表從空的開始(初級一的列沒有搬過來)。
- 音檔共用 `audio/minna/`;補音檔跑 `本機補音檔.py ..\minna2-notes.html`。產生器(gen_grammar_quiz、gen_reading)目前寫死讀 minna-notes.html,初級二開始上課時要一起改。

## 日本語GOGOGO 1 筆記 —— 2026-10-24 開始

`docs\gogogo-notes.html`:使用者另外買來自學的課本。**課程順序與大家的日本語不同,所以獨立一頁**。
只有查閱用的分頁:單字／動詞／形容詞／副詞／文法／助詞(該課有內容才出現),外加「總學習」的單字總表。
**使用者定案:不做小考、朗讀、測驗,也不跟大家的日本語對照**(單字頁上方的小抽考也不要)。

- 資料:`vocab-data`＝{names, lessons}(單字列欄位與 minna 相同,`pos` 決定進哪個分頁);
  文法 `GRAMMAR[n]`、助詞表 `JOSHI_ROWS`(格式同 minna 的 `JOSHI_ALL`)在同一個 `<script>`
- 樣式表整份沿用 minna;程式是另寫的精簡版(沒有編輯、沒有小考)
- 音檔:`docs\audio\gogogo\`,補音檔跑 `本機補音檔.py ..\gogogo-notes.html`;驗證跑 `test_gogogo.mjs`

## N5 模擬考（簡易版）—— 2026-10-26 改成固定 10 回

`docs\n5-mock-easy.html`:題庫 445 題,**依題庫順序輪流分成 10 回固定考卷**(`buildPapers()`,每回 38 題照 `QUOTA`),
選項順序用題目當種子固定打亂;選卷頁、重考、歷史紀錄(`jp_n5mock_hist_<回>`)、考到一半離開作廢,機制同正式版。
**題庫加題要加在各題型的最後面**,不然前面幾回的題目會跟著換。驗證跑 `test_mock.mjs`。

**兩個模擬考都只用 N5 漢字**(2026-10-26):標準是 `docs\語音包工具\n5_level.py` 的 `N5_KANJI`(Tanos 103 字＋田)。
題目、選項、文章、聴解台詞裡的表外漢字詞一律寫平假名(`TO_KANA` 轉換表、`n5ify()`;星期寫「〇よう日」、樓層次數寫「五かい」);
表記題的錯誤選項可以用表外字,正解一定是 N5 字;解說與中文翻譯不受限。**文法程度不管**(使用者定案)。
正式版在 `paper_lib.build()` 自動轉,簡易版 BANK 是手寫,加題時自己寫平假名,`test_mock.mjs` 會擋。

## 模擬考詳解的中文翻譯 —— 2026-12-01

三個模擬考的詳解（交卷後）每題都有**題目整句翻譯**、每個**選項的中文**，題目和選項可以用滑鼠框選複製（考試中不顯示）。★ 組み立て整題、讀解填空的「【1】」、圖片題選項不翻（詳解／全文翻譯已經有）。
翻譯都在 `docs\語音包工具\mock_zh.tsv`（日文<TAB>中文，三個考試共用）→ `embed_mock_zh.py` 嵌入；**任何模擬考加題或改題後**跑 `node mock_zh_check.mjs`，缺的用 `--todo 檔名` 列出來補，缺 0 才算完成。

## N4 模擬考（簡易版）—— 2026-10-26 開始

`docs\n4-mock-easy.html`:頁面程式沿用 N5 簡易版,每回 45 題(正式 N4 各大題的一半,含 N5 沒有的「用法」),
時間 13／28／18 分,合格總分 90(38／19)。先做 5 回,規劃與圖片 prompt 在 `output\N4簡易模擬考規劃_v1.md`。
- **題目只改 `n4_bank.py`**(每個題型一個 list,新題加在最後面;考卷依序切,第 1 回＝各題型最前面的題,回數自動算)
- 管線:`build_n4mock.py`(嵌進頁面＋體檢:N4 漢字 `n4_level.py`、缺圖、讀解切回)→ `mock_audio.py ..\n4-mock-easy.html --prune` → `test_n4mock.mjs`(`NP` 改成目前回數)
- 圖:四格圖 `img/mock/n4-l1-XX.png`、場景圖 `n4-l3-XX.png`(使用者用 ChatGPT 產,我切)。GA 的 `exam_type` 是 `n4easy`

## Google Analytics 自訂事件 —— 2026-10-26

三個模擬考都會送:`exam_start`(paper、attempt)、`exam_section`、`exam_finish`(score、passed)、`exam_review`、
`exam_abandon`、`history_clear`,參數都帶 `exam_type`(easy／full／n4easy)。
`exam_section`(第一、二科)與 `exam_finish`(第三科)都在**交卷當下**送、帶**剛交的那科**:`section`、`answered`、`correct`(答對幾題)、`seconds`(不含休息)、`time_up`;
`exam_finish` 另有 `score_lang`(言語知識・読解,滿 120)、`score_listen`(聴解,滿 60)、`answered_total`、`total_seconds`、`answered_band`(none／under_half／over_half／all,判斷有沒有認真考看這個;聴解音檔會播到底,時間參考價值低)。`section` 2026-11-01 前是「要進去的那科」。
正式版另有 `exam_break`(休息結束時送:`break_no`、停留 `seconds`、`skipped`、`video_clicked` yes／no／none——點進 YouTube iframe 會讓外層視窗 blur 來判斷)。只在 github.io 上送(本機 gtag 不存在)。
筆記頁(minna、gogogo)切換課次／分頁時送虛擬 `page_view`(標題「書名｜課名｜分頁」,`gaView()`),報表「網頁和畫面」看得到每課每分頁停多久。
**心跳**(2026-11-01,三個模擬考＋minna、gogogo):頁面顯示在螢幕上時每 2 分鐘送 `still_here`,切走或關掉時送 `page_leave`,切回來立刻送 `still_here`。都帶 `state`(home／exam／break／review／notes);考試帶 `paper`、`section`、`answered`(這科已答),筆記帶 `page_title`。超過 2 分鐘沒有 `still_here` = 離開或切走;手機關頁時 `page_leave` 可能送不出去,以心跳有沒有停為準。

**使用者不看 GA,會直接問我**(有人在看筆記嗎、看哪頁多久;有人在考試嗎、哪份、有沒有休息、幾分)。查法:用 Claude in Chrome 開
`https://analytics.google.com/analytics/web/#/a412685377p559817851/realtime/overview`,`get_page_text` 讀過去 30 分鐘的人數、頁面標題、事件數;
點事件名稱→參數名稱→看參數值(例:exam_break→exam_type→full)。看某人現在在做什麼,看 `still_here`、`page_leave` 的 state 與 page_title。**城市別當真**:GA 用 IP 推測,台北的手機會顯示台中,只講到國家。即時報表每個參數分開統計,多人同時考時配不起來;超過 30 分鐘的看報表(延遲約一天)。

**網站統計頁**(2026-11-15):`docs/stats.html` 輸入密碼 → Cloudflare Worker `worker/ga-stats/`(服務帳號金鑰、密碼在 Cloudflare Secrets)→ GA Data API,頁面把資料翻成中文(現在誰在線、考試逐場重組、各頁停留分鐘)。這頁不載 GA。設定步驟與改法見 `worker/ga-stats/README.md`;測試 `node worker/ga-stats/test.mjs`、`docs/語音包工具/test_stats.mjs`。
**即時考試紀錄**(2026-12-04):GA 報表當天的資料要隔幾小時,所以三個模擬考的 `track()` 也把考試事件用 `sendBeacon` 送到 Worker 的 `/log`(只在 github.io;測試用 `window.__LIVE_TEST`),存進 Cloudflare KV `EXAMS`;同一場用 `liveRun` 代號串起來。統計頁兩邊合併:GA 的某一場只有在 KV 找得到同一場(同考卷、同裝置、開始差 3 分鐘內)才略過(`sameAttempt()`;不要用日期一刀切,12/4 那樣把上線前的考試整天藏掉過)。

## N5 模擬考（正式版）—— 2026-10-11 開始

`docs\n5-mock-full.html`:**題目固定的 A/B/C 三份考卷**,比照正式 N5 的題數(67 題)、時間
(20/40 分＋聴解)、兩個得分區分(120/60、合格 ≥80 且 38/19)、聴解一次播到底不能重聽。
和簡易版(`n5-mock-easy.html`)**題庫完全獨立**。

**做考卷的完整規格 -> `docs\語音包工具\正式版考卷規格.md`**(題數、文章長度、解說規格、
聴解的秒數與唸法、圖片規則、做新考卷的步驟)。動這一頁之前先讀那份。

管線:`paper_X.py`(題目原始檔)-> `build_mockfull.py`(嵌進頁面)-> `mockfull_audio.py`(音檔)
-> `audit_paper.py X`(體檢)-> `test_mockfull.mjs`(驗證)。**改題目一律改 `paper_X.py`**,
不要動 JSON 或 HTML(下次 build 會蓋掉)。
休息的前 1 分鐘不能跳過(`BREAK_LOCK_SEC`,按鈕顯示「準備考卷中」),這段時間在背景抓下一科的圖與聴解音檔;圖片載入失敗會自動重試 3 次(三個模擬考都有)。
兩科之間的休息畫面會播 YouTube 音樂(`BREAK_MUSIC` = [第一次, 第二次] 影片 ID,目前是 Ado「好きでいて」／IU「너의 의미」;空字串就不顯示),離開休息就拿掉 iframe。

## Folder map(本層)
- ./_context/     context 檔(依下方 load policy 載入)
- ./input/        唯讀投放區(我丟檔案,你分析)
- ./output/       你產出的交付物(_vN 版本化)
- ./docs/         **GitHub Pages 發布來源(main /docs)**,所有筆記頁面與工具都在這裡,不歸 input/output 管。
  - `docs/img/mock/` 模擬考題目的圖;`docs/img/tab/<主題>/` 頁籤與標題用的貼圖(panda、cinnamoroll 在 git;snorlax、nyanko 只在本機、.gitignore 擋掉)。頁面目前都沒有引用貼圖。
- ./worker/       Cloudflare Worker 原始碼(`ga-stats` = 網站統計頁的後端),用 `npx wrangler deploy` 上線,不在 Pages 上。
- (整個專案資料夾 = git repo `RobinYBWANG/japanese-notes`(2026-10-02 帳號名大小寫改了);`output/ input/ _to_delete/` 在 .gitignore,不上 git。)
- ./_to_delete/   待刪暫存區。**2026-08-22 起本機可直接刪檔**,這裡只放「不確定要不要留」的東西。

## Context load policy — 每個新 task 開始時
1. 讀 ./_context/*.md(always-load:progress.md、todo.md、reference.md、about-me.md、
   toolchain.md)。toolchain.md 是實作手冊 — 環境能力、改檔陷阱、驗證清單,動 docs\ 裡
   任何檔案之前必讀。
2. 不要先讀 ./_context/on-demand/*.md — 觸發才載入:
   - journal.md -> 只在需要歷史/決策脈絡時 READ(「當初為什麼…」)。
     有實質工作後仍要 APPEND(見 pipeline)。
   - notes.md(如存在)-> 只在接續未完工作時 READ。session 開始時它應近乎全空;
     不是的話 = 上次沒 wrap,先 drain。
3. writing-style 與 coding-rules 是帳號層級的 Skills,自動觸發,不放本資料夾。
4. BUDGET CHECK:載入 always-load 檔時檢查行數。超過 budget(progress ~120 行、
   todo Inbox ~60 行、reference ~250 行、toolchain ~200 行)必須明講,並建議先 compact / session-wrap
   再開工。不要默默載入肥大檔案。
5. 簡短回報載入了什麼(並標出超標檔案)。

## 追蹤檔與晉升 pipeline
- todo.md      點子收件匣。自由捕捉;加/勾/刪。        Budget:Inbox ~60 行。
- progress.md  現況快照+下一步。原地 OVERWRITE。       Budget:~120 行。
- journal.md   append-only 歷史+理由(+commit hash)。   Budget:無(on-demand)。
- reference.md 少變動的耐久事實(durable-facts sink)。  Budget:~250 行。
- toolchain.md  實作 know-how(環境/改檔/驗證/踩過的坑)。 Budget:~200 行。
- notes.md     選用的排空式草稿區(in-progress 工作記憶)。Budget:~40 行。

Pipeline:idea -> todo.md --(確認)--> progress.md --(完成/commit)--> journal.md
- 新點子/問題/不急的事 -> todo.md。
- 成為確認任務 -> 移到 progress.md。
- 完成或 commit -> journal.md APPEND 一筆帶日期的紀錄,更新 progress.md,
  todo 該項收成一行+journal 指標移進 Archive。

SINGLE SOURCE OF TRUTH:
- 每個事實只有一個家:歷史/理由 -> journal.md;耐久事實 -> reference.md。
- progress.md 與 todo.md 只能放指標(日期或 ID+一行),絕不複製內文。
- 發現自己在「詳見 journal…」旁邊又貼了全文 -> 刪掉副本。

SIZE BUDGETS:
- budget 如上表;journal.md 設計上不設限(append-only 終端 sink)。
- 檔案超標時,必須先 compact 才能繼續工作:溢出內容路由回正確的家
  (journal/reference)再修剪。

SESSION-WRAP ritual — 有實質工作的 session 結束前執行(任何表達結束/歸檔語意的話
都觸發,如「wrap up」「收工」「今天到這」);偵測到工作告一段落也要主動提醒我:
  1. journal.md APPEND 本次工作紀錄(what/why/outcome + commit hash)。
  2. progress.md 剪回固定骨架 — 歷史此刻已在 journal 裡。
  3. resolved todo 收成一行+journal 日期指標,移進 Archive。
  4. Drain notes.md(如存在):每項路由到 todo/progress/journal/reference 或刪除。
  5. Budget check:所有 always-load 檔回到 budget 內。

寫入路由:
- 未來意圖 -> todo.md
- 現況(會變)-> progress.md(overwrite;固定骨架,禁止帶日期的歷史區塊)
- 過去事件/決策+理由 -> journal.md(append)
- 少變動的耐久事實 -> reference.md
- 必須活過本 session 的半成品思路 -> notes.md(wrap 時排空)
寫入追蹤檔時簡短說一聲,如「(noted to todo)」。

## input/
- 唯讀工作區。我丟檔,你依當前任務 ON DEMAND 讀取分析。
- 絕不在 input/ 內寫入、搬移、改名、刪除。可有子資料夾。
- session 開始不要自動讀 input/ — 它是工作區,不是 context。

## output/
- 產出的交付物寫這裡。
- 版本化:每個產出檔副檔名前加 _vN(如 proposal_v1.docx)。
  * 新交付物 -> _v1。
  * 修訂 -> 列出 output/,找同名最高 _vN,寫 _v(N+1)。
  * 除非我明說,絕不覆蓋或刪除舊版本。
- 布局:預設 FLAT。我建了子資料夾或要求分組時,該交付物的各版本放
  output/<name>/<name>_v1.ext、_v2.ext…。
- 例外:`docs\` 底下的檔案是既有工作檔,原地更新、走 git,不進 output/。

## Git 流程(repo = 整個專案資料夾;網站只發布 docs/)— 2026-08-22 改為本機直做

在本機 Claude Code 底下用**原生 git**就好(Cowork 時代的 `g` / `publish` 包裝是為了繞開
「device_bash 刪不掉 `.lock`」而生的,本機不需要;`工具\git-wrap.sh` 留著但不再使用)。

規則:

1. **直接在 `main` 上做,不開分支**(2026-08-22 使用者定案)。有特殊需求再開。
2. **commit 要等使用者說可以。** 做完先回報「已改好,沒 commit」然後停;他說可以時,
   先列出會進 commit 的檔案與行數再動手。
3. **push 也要他明講**才做(本機有網路做得到,但預設不主動推)。

日常節奏:

```
(開工先 git pull —— 另一台電腦可能推過)
編輯 docs\ 裡的檔案或 CLAUDE.md／_context → 驗證(test_voice_full.mjs / test_kana.mjs)
  → 回報改了什麼、沒 commit
  → 使用者說可以 → git add -- <檔案> ; git commit
  → 使用者說要上線 → git push origin main
```

- `git diff` 對 16MB 單行 HTML 會爆 token:用 `--numstat`,要看內容再
  `git diff … | grep -E '^[+-][^+-]' | cut -c1-150`。
- CRLF 會讓檔案看起來全被改過,判斷差異一律加 `--ignore-cr-at-eol`(diff 才有這個選項,
  status 沒有)。
- 舊的 `working` 分支還在本機(當還原點),要不要砍由使用者決定。

## Safety
未經確認絕不送出、發布或分享任何東西。優先給草稿。
**commit 要等我說「可以」**;做完內容只回報「已改好,沒 commit」然後停。
我說要 commit 時,先列出會進 commit 的檔案與行數再動手。
push 到 GitHub 永遠由使用者自己按(我只到 publish 為止)。
**刪檔**:本機有權限,可以直接刪。純垃圾(git 殘留、暫存、已 RETIRED 的東西)直接刪並回報;
有內容價值或不確定的,先列清單等確認,或先 mv 進 `_to_delete\`。
