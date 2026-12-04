// n5-mock-full.html（正式版模擬考）驗證：題庫結構、三科流程、休息、聴解、計分、歷史、詳解
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(HERE, '..');
const HTML = path.join(DOCS, 'n5-mock-full.html');
const URL = pathToFileURL(HTML).href;

let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n + (c ? '' : '  -> ' + JSON.stringify(x))); if (!c) fail++; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
page.on('dialog', d => d.accept());
// GA 只在 github.io 上載入；這裡先放一個假的 gtag 把送出的自訂事件記下來（2026-10-26）
await page.addInitScript(() => { window.__ga = []; window.gtag = function(){ window.__ga.push([].slice.call(arguments)); }; });
// 休息時的 YouTube 影片：測試不連外網，回一頁空白
await page.route(/youtube(-nocookie)?\.com/, r => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
await page.goto(URL);
await page.waitForTimeout(500);

// ───────── 題庫結構 ─────────
const info = await page.evaluate(() => {
  const p = PAPERS.A, out = { secs: [], bad: [], imgs: [], lines: 0, pos: {} };
  p.sections.forEach((sec, si) => {
    let n = 0;
    sec.parts.forEach((part, pi) => part.items.forEach((it, ii) => {
      n++;
      const tag = sec.label + ' ' + part.title + ' #' + (ii + 1);
      if (!(it.c.length === 3 || it.c.length === 4)) out.bad.push(tag + ' 選項數');
      if (!(it.a >= 0 && it.a < it.c.length)) out.bad.push(tag + ' 正解索引');
      if (new Set(it.c).size !== it.c.length) out.bad.push(tag + ' 選項重複');
      if (!it.e || it.e.length < 40) out.bad.push(tag + ' 解說太短');
      if (sec.key === 'choukai' && !(it.play && it.play.length)) out.bad.push(tag + ' 沒有音檔');
      if (sec.key !== 'choukai' && it.play) out.bad.push(tag + ' 非聴解卻有音檔');
      out.pos[it.a] = (out.pos[it.a] || 0) + 1;
      if (it.img) out.imgs.push(it.img);
      if (it.scene) out.imgs.push(it.scene);
      if (it.play) out.lines += it.play.length;
    }));
    out.secs.push({ label: sec.label, n, declared: sec.n });
  });
  return out;
});
ok('三科題數 21 / 22 / 24', JSON.stringify(info.secs.map(s => s.n)) === '[21,22,24]', info.secs);
ok('sections.n 和實際題數一致', info.secs.every(s => s.n === s.declared), info.secs);
ok('每題結構正確（選項數、正解、解說）', info.bad.length === 0, info.bad.slice(0, 5));
ok('正解不集中在同一個位置', Object.values(info.pos).every(v => v >= 8), info.pos);
ok('聴解 24 題共 ' + info.lines + ' 行（含留白）', info.lines > 100);
const pau = await page.evaluate(() => {
  const sec = PAPERS.A.sections[2], out = {};
  sec.parts.forEach(p => {
    out[p.title] = p.items.map(it => (it.play.find(l => l.p) || {}).p || 0);
  });
  return {out, closing: !!sec.closing, opening: !!sec.opening};
});
// 2026-11-28：正式 N5 沒有「讀選項時間」，題目唸完 3 秒就開始對話；問題4 那句話唸完停 1.5 秒才唸選項
ok('問題1・2 每題唸完題目留 3 秒', Object.values(pau.out)[0].concat(Object.values(pau.out)[1]).every(v => v === 3), pau.out);
ok('問題3 沒有留白、問題4 唸完那句話停 1.5 秒', Object.values(pau.out)[2].every(v => v === 0)
   && Object.values(pau.out)[3].every(v => v === 1.5), pau.out);
const opt4 = await page.evaluate(() => ['A', 'B', 'C'].map(id => {
  const p4 = PAPERS[id].sections[2].parts[3];
  return [p4.ex].concat(p4.items).every(it => {
    const t = it.play.map(l => l.p ? '·' : l.t), k = t.indexOf('·');
    return k > 0 && [1, 2, 3].every(i => t[k + 2 * i - 1] === i + 'ばん。' && t[k + 2 * i] === it.c[i - 1]);
  });
}));
ok('問題4（含例題）每個選項前面都唸「1ばん。2ばん。3ばん。」', opt4.every(Boolean), opt4);
ok('聴解有開頭總說明與結束語', pau.opening && pau.closing);

// 圖片檔存在
const missImg = [...new Set(info.imgs)].filter(p => !fs.existsSync(path.join(DOCS, p)));
ok('聴解用到的 ' + new Set(info.imgs).size + ' 張圖都在', missImg.length === 0, missImg);

// 音檔：每一行（含大題說明與例題）都查得到 clip，而且檔案存在
const au = await page.evaluate(() => {
  const need = [], p = PAPERS.A;
  p.sections.filter(s => s.key === 'choukai').forEach(sec => {
    if (sec.opening) need.push(['N', sec.opening]);
    sec.parts.forEach(part => {
    need.push(['N', part.instr]);
    (part.ex ? part.ex.play : []).forEach(l => { if (!l.p) need.push([l.r, l.t]); });
    part.items.forEach(it => it.play.forEach(l => { if (!l.p) need.push([l.r, l.t]); }));
  });});
  const miss = need.filter(([r, t]) => !SAY[r + '|' + t]);
  return { n: need.length, miss: miss.slice(0, 5), ids: [...new Set(need.map(([r, t]) => SAY[r + '|' + t]).filter(Boolean))] };
});
ok('每一行旁白／對白都有 clip（' + au.n + ' 行）', au.miss.length === 0, au.miss);
const missFile = au.ids.filter(id => !fs.existsSync(path.join(DOCS, 'audio', 'mockfull', id + '.ogg')));
ok('clip 檔案都存在（' + au.ids.length + ' 個）', missFile.length === 0, missFile.slice(0, 5));

// ───────── 計分 ─────────
const sc = await page.evaluate(() => {
  const p = PAPERS.A, all = {}, none = {}, edge = {};
  let i = 0;
  p.sections.forEach((sec, si) => sec.parts.forEach((part, pi) => part.items.forEach((it, ii) => {
    const k = si + '-' + pi + '-' + ii;
    all[k] = it.a;
    none[k] = (it.a + 1) % it.c.length;
    i++;
  })));
  // 邊界：言語知識對 14 題、聴解對 8 題 → 剛好到基準分
  let a = 0, b = 0;
  p.sections.forEach((sec, si) => sec.parts.forEach((part, pi) => part.items.forEach((it, ii) => {
    const k = si + '-' + pi + '-' + ii;
    if (sec.key === 'choukai') edge[k] = (b++ < 8) ? it.a : (it.a + 1) % it.c.length;
    else edge[k] = (a++ < 14) ? it.a : (it.a + 1) % it.c.length;
  })));
  return { all: grade(p, all), none: grade(p, none), edge: grade(p, edge) };
});
ok('全對 = 180 分、合格', sc.all.total === 180 && sc.all.pass, sc.all);
ok('全錯 = 0 分、不合格', sc.none.total === 0 && !sc.none.pass, sc.none);
ok('兩區分剛好到基準分（39+20=59）就不合格（總分沒到 80）',
   sc.edge.sa >= 38 && sc.edge.sb >= 19 && !sc.edge.pass, sc.edge);

// ───────── 流程：第1科 ─────────
await page.click('[data-start="A"]');
await page.waitForTimeout(300);
ok('第1科標題與計時', (await page.textContent('#secname')).includes('文字・語彙')
   && (await page.textContent('#clock')).startsWith('20:'), await page.textContent('#clock'));
ok('第1科 21 張題卡', await page.locator('#qbody .q').count() === 21);
ok('沒有洩漏答案（作答中看不到解說）', await page.locator('#qbody .exp').count() === 0);

// 全部答對
async function answerAll(si){
  await page.evaluate(s => {
    PAPERS.A.sections[s].parts.forEach((part, pi) => part.items.forEach((it, ii) => {
      const b = document.querySelector('[data-pick="' + s + '-' + pi + '-' + ii + ':' + it.a + '"]');
      if (b) b.click();
    }));
  }, si);
}
await answerAll(0);
ok('第1科答案都記下來了', Object.keys(await page.evaluate(() => state.ans)).length === 21);
await page.click('#foot button');
await page.waitForTimeout(300);
ok('進入休息畫面、倒數 20:00', !(await page.locator('#brk').isHidden())
   && (await page.textContent('#brkclock')) === '20:00');
ok('休息畫面有預告下一科', (await page.textContent('#brknext')).includes('文法'));
const music = await page.evaluate(() => BREAK_MUSIC);
const musicOk = async n => music[n]
  ? !(await page.locator('#brkmusic').isHidden()) && (await page.getAttribute('#brkyt iframe', 'src') || '').includes('/embed/' + music[n])
  : await page.locator('#brkmusic').isHidden();
ok('第一次休息：有設定音樂就顯示「聽個音樂吧」和第一首，沒設定就不顯示', await musicOk(0));
// 模擬使用者點了影片（焦點跑進 iframe、外層視窗 blur），第二次休息則不點
await page.waitForTimeout(3100);
await page.evaluate(() => { const f = document.querySelector('#brkyt iframe'); if (f) f.focus(); window.dispatchEvent(new Event('blur')); });
await page.waitForTimeout(100);

// ───────── 第2科 ─────────
ok('休息前 1 分鐘：跳過鍵不能按、顯示「準備考卷中」', await page.locator('#brkskip').isDisabled()
   && (await page.textContent('#brkskip')).includes('準備考卷中'));
// 測試不等 60 秒：把鎖定時間改成 0，下一秒就開放
const unlockBreak = async () => { await page.evaluate(() => { BREAK_LOCK_SEC = 0; }); await page.waitForTimeout(1100); };
const relockBreak = () => page.evaluate(() => { BREAK_LOCK_SEC = 60; });
await unlockBreak();
ok('1 分鐘到了：跳過鍵恢復可以按', !(await page.locator('#brkskip').isDisabled())
   && (await page.textContent('#brkskip')) === '跳過休息，直接開始');
await page.click('#brkskip');
await relockBreak();
await page.waitForTimeout(300);
ok('離開休息後影片拿掉（音樂不會播進下一科）', await page.locator('#brkyt iframe').count() === 0);
ok('跳過休息後進入第2科、計時 40:00', (await page.textContent('#secname')).includes('文法')
   && (await page.textContent('#clock')).startsWith('40:'));
ok('第2科 22 張題卡', await page.locator('#qbody .q').count() === 22);
// 問題3 併成一篇（正式 N5 是一篇 4 格）後，第2科共 5 篇文章：問題3×1、問題4×2、問題5×1、問題6×1
ok('読解 5 篇文章都有顯示', await page.locator('#qbody .pass').count() === 5, await page.locator('#qbody .pass').count());
await answerAll(1);
await page.click('#foot button');
await page.waitForTimeout(300);
ok('第2科交卷後又是休息畫面', !(await page.locator('#brk').isHidden()));
ok('休息畫面提醒聴解不能重聽', (await page.textContent('#brknext')).includes('耳機'));
ok('第二次休息放的是第二首', await musicOk(1));

// ───────── 第3科 聴解 ─────────
ok('第二次休息一樣先鎖 1 分鐘', await page.locator('#brkskip').isDisabled());
await unlockBreak();
await page.click('#brkskip');
await page.waitForTimeout(600);
await page.evaluate(() => { state.stop = true; if (window.player) player.pause(); });  // 測試不等 10 分鐘的音檔
ok('進聴解時休息的影片已拿掉（音樂不會蓋過聴解）', await page.locator('#brkyt iframe').count() === 0);
ok('聴解沒有倒數計時器', await page.locator('#clock').isHidden());
ok('聴解顯示進度', !(await page.locator('#prog').isHidden()));
ok('聴解 24 張題卡＋4 張例題卡', await page.locator('#qbody .q').count() === 28
   && await page.locator('#qbody .q.exq').count() === 4, await page.locator('#qbody .q').count());
ok('例題卡直接標出答案', await page.locator('#qbody .q.exq ol.ch button.ok').count() === 4);
ok('例題卡標示不計分', (await page.textContent('#qbody')).includes('例題・不計分'));
ok('播說明／例題時有調音量的提示', await page.locator('#qbody .banner').count() === 1);
const hid = await page.evaluate(() => {
  const parts = PAPERS.A.sections[2].parts;
  const hideN = parts.filter(p => p.items[0].hideChoices).reduce((a, p) => a + p.items.length, 0);
  const picN = parts.reduce((a, p) => a + p.items.filter(it => it.img).length, 0);
  const shown = [...document.querySelectorAll('#qbody .q:not(.exq)')].filter(q =>
    [...q.querySelectorAll('ol.ch button span:not(.n)')].some(s => s.textContent.trim())).length;
  return { hideN, picN, shown };
});
// 四格圖題的選項只有 1〜4、発話表現／即時応答的選項作答中不顯示文字 → 只有ポイント理解看得到文字選項
ok('作答中只有ポイント理解看得到文字選項（圖片題 ' + hid.picN + '、只唸不顯示 ' + hid.hideN + '）',
   hid.shown === 24 - hid.hideN - hid.picN, hid);
await answerAll(2);
ok('考試中沒有題目與選項的中文翻譯', await page.locator('.qzh, .cz').count() === 0);
await page.click('#foot button');
await page.waitForTimeout(400);

// ───────── 成績 ─────────
ok('成績頁出現', !(await page.locator('#result').isHidden()));
const rtxt = await page.textContent('#result');
ok('全對 180 分、判定合格', rtxt.includes('180') && rtxt.includes('合格'), rtxt.slice(0, 80));
ok('成績列出兩個得分區分與基準分', rtxt.includes('120') && rtxt.includes('60') && rtxt.includes('38') && rtxt.includes('19'));

// ───────── 詳解 ─────────
await page.click('#foot button');   // 看詳解
await page.waitForTimeout(400);
ok('詳解頁出現、67 題都有解說（例題不列進去）', await page.locator('#review .exp').count() === 67
   && await page.locator('#review .q.exq').count() === 0);
ok('詳解標出正解', await page.locator('#review ol.ch button.ok').count() === 67);
ok('聴解有「重聽這一題」的按鈕（24 題）', await page.locator('#review [data-replay]').count() === 24);
const scr = await page.evaluate(() => [document.querySelectorAll('#review .script').length,
  document.querySelector('#review #q-2-3-0 .script').innerText.replace(/\s+/g, ' ')]);
ok('聴解詳解有日文原文（24 題），選項前標號碼、不列題號', scr[0] === 24 && /1\.ええ、/.test(scr[1]) && scr[1].startsWith("女：") && !/^\d+ばん/.test(scr[1].trim()), scr);
ok('読解有全文翻譯', (await page.textContent('#review')).includes('passZh') === false
   && await page.locator('#review .zh').count() >= 24);

// 三科分頁＋題號表
// 詳解：題目一句、選項一個中文翻譯（★ 組み立て與「【1】」不翻、圖片題選項只有號碼）；題目和選項可以用滑鼠框選（2026-12-01）
const zh = await page.evaluate(() => {
  let qN = 0, cN = 0;
  paper.sections.forEach((s, si) => s.parts.forEach((pt, pi) => pt.items.forEach((it, ii) => {
    const k = zk(it.q);
    if (!/^【\d+】$/.test(k) && !k.includes('★')) qN++;
    if (!it.img && !k.includes('★')) cN += it.c.length;
  })));
  return { q: document.querySelectorAll('#review .qzh').length, qN, c: document.querySelectorAll('#review ol.ch .cz').length, cN };
});
ok('詳解：每題都有題目翻譯、每個選項都有中文', zh.q === zh.qN && zh.c === zh.cN && zh.qN > 0, zh);
const dragSel = async sel => {
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  const bb = await el.boundingBox();
  await page.evaluate(() => getSelection().removeAllRanges());
  await page.mouse.move(bb.x + 2, bb.y + bb.height / 2); await page.mouse.down();
  await page.mouse.move(bb.x + bb.width - 2, bb.y + bb.height / 2, { steps: 6 }); await page.mouse.up();
  return page.evaluate(() => getSelection().toString());
};
const selQ = await dragSel('#review .rsec:not([hidden]) .q .text'), selC = await dragSel('#review .rsec:not([hidden]) ol.ch:not(.row) li button span:last-child');
ok('詳解：題目和選項的文字可以用滑鼠框選', selQ.length > 3 && selC.length > 1, [selQ, selC]);

ok('新紀錄帶 v: 3（不再換算）', await page.evaluate(() => loadHist('A')[0].v === 3));
ok('★組み立て：選項不是照正確語序排、正解位置有打散（三份考卷）', await page.evaluate(() => {
  const ks = ['A', 'B', 'C'].flatMap(id => allItems(PAPERS[id]).filter(o => o.it.q.includes('class="star"')).map(o => o.it));
  return ks.length === 12 && ks.every(it => it.order && it.order.join() !== '0,1,2,3' && it.a === it.order[2]) && new Set(ks.map(it => it.a)).size === 4;
}));
const rv = await page.evaluate(() => {
  const vis = () => [...document.querySelectorAll('#review .rsec')].map(d => !d.hidden);
  const out = {tabs: document.querySelectorAll('#review [data-tab]').length, vis0: vis().join()};
  out.maps = [...document.querySelectorAll('#review .qmap')].map(m => [...m.querySelectorAll('[data-go]')].map(b => b.textContent).join(','));
  out.allOk = document.querySelectorAll('#review .qmap button.ok').length;
  document.querySelector('#review [data-tab="2"]').click();
  out.vis2 = vis().join();
  out.no = [...document.querySelectorAll('#review .rsec[data-si="2"] .q .no')].map(x => x.textContent).slice(5, 9).join(',');
  return out;
});
ok('詳解分成三個分頁、一次只顯示一科', rv.tabs === 3 && rv.vis0 === 'true,false,false' && rv.vis2 === 'false,false,true', rv);
ok('題號表：文字語彙 1〜21、文法読解 1〜22 連號，聴解每大題從 1 重算（7+6+5+6）',
   rv.maps[0] === Array.from({length: 21}, (_, i) => i + 1).join() && rv.maps[1].split(',').length === 22
   && rv.maps[2] === '1,2,3,4,5,6,7,1,2,3,4,5,6,1,2,3,4,5,1,2,3,4,5,6' && rv.allOk === 67, rv);
ok('聴解卡片題號跟著音檔唸的「Nばん」走', rv.no === '6ばん,7ばん,1ばん,2ばん', rv.no);
await page.click('#review .rsec[data-si="2"] [data-go="2-1-0"]');
await page.waitForTimeout(2000);
const jump = await page.evaluate(() => { const r = document.querySelector('#review #q-2-1-0').getBoundingClientRect(); return [Math.round(r.top), innerHeight]; });
ok('點題號會捲到那一題（不被上面的分頁列擋住）', jump[0] > 40 && jump[0] < 200, jump);
const rtx = await page.textContent('#review .score');
ok('詳解頁上面也有各科答對與合格標準', rtx.includes('試験Ⅲ　聴解') && rtx.includes('24 / 24') && rtx.includes('≥ 80') && rtx.includes('≥ 38'), rtx.slice(0, 120));

// ───────── 歷史紀錄 ─────────
await page.click('#foot button:has-text("回選卷頁")');
await page.waitForTimeout(300);
ok('回到選卷頁、歷史多一筆', (await page.textContent('#home')).includes('180 / 180'));
const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('mf_hist_A') || '[]'));
ok('歷史紀錄存進 localStorage', hist.length === 1 && hist[0].total === 180 && hist[0].pass, hist[0]);

// ───────── Google Analytics 自訂事件 ─────────
const ga = await page.evaluate(() => window.__ga.filter(a => a[0] === 'event').map(a => [a[1], a[2]]));
const ev = n => ga.filter(e => e[0] === n);
ok('GA：exam_start（full、A 卷、第 1 次）', ev('exam_start').length === 1 && ev('exam_start')[0][1].exam_type === 'full'
   && ev('exam_start')[0][1].paper === 'A 卷' && ev('exam_start')[0][1].attempt === 1, ev('exam_start'));
const secs = ev('exam_section').map(e => e[1]);
ok('GA：exam_section 兩次，帶剛交的那科（第1科 21 題、第2科 22 題、沒時間到）',
   secs.length === 2 && secs[0].section === '言語知識（文字・語彙）' && secs[1].section === '言語知識（文法）・読解'
   && secs[0].answered === 21 && secs[1].answered === 22 && secs.every(s => s.time_up === 'no'), secs);
ok('GA：exam_section 帶各科答對題數', secs[0].correct === 21 && secs[1].correct === 22, secs);
ok('GA：exam_section 在交卷當下送（早於休息結束的 exam_break）',
   ga.findIndex(e => e[0] === 'exam_section') < ga.findIndex(e => e[0] === 'exam_break'), ga.map(e => e[0]));
ok('GA：exam_finish 180 分、合格', ev('exam_finish').length === 1 && ev('exam_finish')[0][1].score === 180 && ev('exam_finish')[0][1].passed === 'yes', ev('exam_finish'));
const fin = ev('exam_finish')[0][1];
ok('GA：exam_finish 帶聴解 24 題、全卷 67 題、全答', fin.section === '聴解' && fin.answered === 24 && fin.answered_total === 67 && fin.answered_band === 'all' && fin.time_up === 'no', fin);
ok('GA：exam_finish 帶聴解答對題數與兩個區分分數', fin.correct === 24 && fin.score_lang === 120 && fin.score_listen === 60, fin);
ok('GA：total_seconds 是三科加總', fin.total_seconds === secs[0].seconds + secs[1].seconds + fin.seconds, fin);
ok('GA：看詳解送出 exam_review', ev('exam_review').length === 1, ev('exam_review'));
const brk = ev('exam_break').map(e => e[1]);
ok('GA：exam_break 兩次（第幾次休息、停留秒數、按了跳過、第一次有點影片／第二次沒點）',
   brk.length === 2 && brk[0].break_no === 1 && brk[1].break_no === 2 && brk[0].seconds >= 1 && typeof brk[1].seconds === 'number'
   && brk.every(b => b.skipped === 'yes' && b.paper === 'A 卷')
   && (music[0] ? brk[0].video_clicked === 'yes' : brk[0].video_clicked === 'none')
   && (music[1] ? brk[1].video_clicked === 'no' : brk[1].video_clicked === 'none'), brk);

ok('GA：第2科的秒數不含第一次休息', secs[1].seconds < brk[0].seconds, [secs[1], brk[0]]);

// 時間到自動交卷：time_up 要是 yes；只答了一題而且答錯，answered 是 1、correct 是 0
await page.evaluate(() => { window.__ga = []; startExam('B');
  const it = PAPERS.B.sections[0].parts[0].items[0];
  document.querySelector('[data-pick="0-0-0:' + ((it.a + 1) % it.c.length) + '"]').click();
  finishSection(true); });
await page.waitForTimeout(200);
const tu = await page.evaluate(() => window.__ga.find(a => a[1] === 'exam_section')[2]);
ok('GA：時間到 time_up=yes、答 1 題、對 0 題', tu.time_up === 'yes' && tu.answered === 1 && tu.correct === 0 && tu.paper === 'B 卷', tu);
await page.evaluate(() => { clearInterval(timer); localStorage.removeItem(RUN_KEY); paper = null; state = null; renderHome(); });
await page.waitForTimeout(200);

// ───────── 考到一半重新整理 = 作廢 ─────────
await page.click('[data-start="A"]');
await page.waitForTimeout(200);
await page.goto(URL);
await page.waitForTimeout(400);
const h2 = await page.evaluate(() => JSON.parse(localStorage.getItem('mf_hist_A') || '[]'));
ok('中途離開會記成作廢', h2.length === 2 && h2[0].void === true, h2[0]);
ok('重新進來有提示', (await page.textContent('#home')).includes('作廢'));
ok('GA：作廢送出 exam_abandon', await page.evaluate(() => window.__ga.some(a => a[0] === 'event' && a[1] === 'exam_abandon' && a[2].paper === 'A 卷')));

// ───────── 其他考卷（B／C）─────────
const others = await page.evaluate(() => {
  const out = {};
  ['B', 'C'].forEach(id => {
    const p = PAPERS[id];
    out[id] = p && p.sections ? {
      n: p.sections.reduce((a, s) => a + s.n, 0),
      secs: p.sections.map(s => s.n),
      bad: p.sections.flatMap(s => s.parts.flatMap(part => part.items.filter(it =>
        !(it.c.length === 3 || it.c.length === 4) || !(it.a >= 0 && it.a < it.c.length)
        || new Set(it.c).size !== it.c.length || !it.e || it.e.length < 40
        || (s.key === 'choukai' && !(it.play && it.play.length))).map(() => part.title))),
      noClip: p.sections.filter(s => s.key === 'choukai').flatMap(s => [
        ...(s.opening ? [['N', s.opening]] : []), ...(s.closing ? [['N', s.closing]] : []),
        ...s.parts.flatMap(part => [['N', part.instr],
          ...(part.ex ? part.ex.play : []).filter(l => !l.p).map(l => [l.r, l.t]),
          ...part.items.flatMap(it => it.play.filter(l => !l.p).map(l => [l.r, l.t]))])
      ]).filter(([r, t]) => !SAY[r + '|' + t]).length,
    } : null;
  });
  return out;
});
for (const id of ['B', 'C']){
  const o = others[id];
  if (!o){ console.log('SKIP  ' + id + ' 卷還沒有內容'); continue; }
  ok(id + ' 卷 67 題、三科 21/22/24', o.n === 67 && JSON.stringify(o.secs) === '[21,22,24]', o.secs);
  ok(id + ' 卷每題結構正確', o.bad.length === 0, o.bad.slice(0, 5));
  ok(id + ' 卷聴解每一行都有 clip', o.noClip === 0, o.noClip);
  await page.evaluate(i => renderHome(), id);
  ok(id + ' 卷在選卷頁上可以開始', await page.locator('[data-start="' + id + '"]').count() === 1);
}

// ───────── 版面 ─────────
const over = [];
for (const w of [320, 390, 768, 1280]){
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(150);
  const s = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (s > 2) over.push(w + 'px 溢出 ' + s);
}
ok('320/390/768/1280 無橫向溢出', over.length === 0, over);
ok('無 console 錯誤', errs.length === 0, errs.slice(0, 3));

// 心跳：顯示中每 2 分鐘送目前狀態、切走送 page_leave 且不再送、切回立刻送；用假時鐘才不用真的等
const hb = await browser.newPage();
await hb.addInitScript(() => { window.__ga = []; window.gtag = function(){ window.__ga.push([].slice.call(arguments)); }; });
await hb.clock.install();
await hb.goto(URL);
await hb.waitForTimeout(300);
const hbEv = () => hb.evaluate(() => { const r = window.__ga.filter(a => a[0] === 'event' && /still_here|page_leave/.test(a[1])).map(a => a[1] + ':' + a[2].state + ':' + a[2].paper + ':' + a[2].section + ':' + a[2].answered); window.__ga = []; return r; });
const hbVis = v => hb.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
await hbVis('hidden');
ok('心跳：選卷頁切走送 page_leave、state=home', (await hbEv()).join() === 'page_leave:home:undefined:undefined:undefined');
await hbVis('visible'); await hbEv();
await hb.click('[data-start="B"]'); await hb.waitForTimeout(300);
await hb.evaluate(() => { const it = PAPERS.B.sections[0].parts[0].items[0]; document.querySelector('[data-pick="0-0-0:' + it.a + '"]').click(); });
await hb.clock.runFor(119000);
ok('心跳：滿 2 分鐘前不送', (await hbEv()).length === 0);
await hb.clock.runFor(1000);
ok('心跳：滿 2 分鐘送 still_here，帶考卷、科目、已答題數', (await hbEv()).join() === 'still_here:exam:B 卷:言語知識（文字・語彙）:1');
await hbVis('hidden');
ok('心跳：切走送 page_leave', (await hbEv()).join() === 'page_leave:exam:B 卷:言語知識（文字・語彙）:1');
await hb.clock.runFor(120000);
ok('心跳：切走後不再送', (await hbEv()).length === 0);
await hbVis('visible');
ok('心跳：切回來立刻送 still_here', (await hbEv()).join() === 'still_here:exam:B 卷:言語知識（文字・語彙）:1');
await hb.evaluate(() => { startBreak(1); });
await hb.clock.runFor(120000);
ok('心跳：休息中 state=break', (await hbEv()).join() === 'still_here:break:B 卷:undefined:undefined');
await hb.evaluate(() => { finishExam({paper: 'B 卷'}); });
await hb.clock.runFor(120000);
ok('心跳：交卷後 state=review', (await hbEv()).join() === 'still_here:review:B 卷:undefined:undefined');
await hb.close();

// ───────── 圖片抓失敗會自動重試（2026-11-03：iPad Safari 聽解前幾題出現「?」）─────────
{
  const pg = await browser.newPage();
  const seen = new Set();
  await pg.route(/img\/mock\/.*\.png/, r => { const u = r.request().url().split('?')[0];
    if (!seen.has(u)) { seen.add(u); return r.abort(); } return r.continue(); });   // 每張圖第一次一律失敗
  await pg.goto(URL);
  await pg.evaluate(() => { const d = document.createElement('div'); d.id = 'rt';
    d.innerHTML = '<img src="img/mock/l1-10.png"><img src="img/mock/l3-02.png">'; document.body.appendChild(d); });
  await pg.waitForTimeout(4000);
  const w = await pg.evaluate(() => [...document.querySelectorAll('#rt img')].map(i => i.naturalWidth));
  ok('圖片第一次抓失敗會自動重試成功', w.length === 2 && w.every(x => x > 200), w);
  await pg.close();
}

// ───────── 改版前就存好的紀錄（2026-11-28：使用者考完 A 卷才改版，紀錄不能壞）─────────
{
  const pg = await browser.newPage();
  await pg.goto(URL);
  await pg.evaluate(() => {
    const p = PAPERS.A, ans = {}, old = (it, want) => it.order ? it.order.indexOf(want) : want;   // ★題舊版是照正確語序排
    // 文字語彙全對、文法読解前 10 題對、聴解錯 3 題、最後一題沒答 —— 用改版前 finishExam 存的同一個格式
    allItems(p).forEach((o, i) => {
      if (o.si === 0) ans[o.key] = o.it.a;
      else if (o.si === 1) ans[o.key] = old(o.it, i < 31 ? o.it.a : (o.it.a + 1) % o.it.c.length);
      else if (o.key !== '2-3-5') {
        const want = ['2-0-0', '2-1-2', '2-2-4'].includes(o.key) ? (o.it.a + 1) % o.it.c.length : o.it.a;
        ans[o.key] = o.it.legacy ? o.it.legacy.indexOf(want) : want;   // 舊版是照「聽到的第幾個」選
      }
    });
    const g = grade(p, ans);   // 舊版存的分數（照舊的錯誤對法算的），頁面不該拿來顯示
    localStorage.setItem('mf_hist_A', JSON.stringify([{date: '2026-11-28 10:00', void: true},
      {date: '2026-11-28 09:00', ans, total: g.total, sa: g.sa, sb: g.sb, pass: g.pass}]));
  });
  await pg.reload(); await pg.waitForTimeout(400);
  const home = await pg.textContent('#home');
  ok('舊紀錄：問題3・4 照當時聽到的順序重新對答案（頁面重算，不用存的分數）',
   await pg.evaluate(() => { const r = loadHist('A')[1]; return r.v === undefined && grade(PAPERS.A, recAns(PAPERS.A, r)).b === 20 && grade(PAPERS.A, r.ans).b !== 20; }));
ok('舊紀錄：選卷頁每筆列出三科答對與兩個區分、合格標準',
     home.includes('文字・語彙 21/21・文法・読解 10/22・聴解 20/24') && home.includes('言語知識・読解 87/120（要 38）')
     && home.includes('聴解 50/60（要 19）') && home.includes('合格標準：總分 ≥ 80') && home.includes('未完成（作廢）'), home.slice(0, 400));
  await pg.click('[data-review="A:1"]'); await pg.waitForTimeout(400);
  const q = await pg.evaluate(() => {
    const m = document.querySelector('#review .qmap[id="qmap-2"]');
    return {ng: [...m.querySelectorAll('button.ng')].map(b => b.dataset.go).join(), na: [...m.querySelectorAll('button.na')].map(b => b.dataset.go).join(),
            tab: document.querySelector('[data-tab="1"]').textContent};
  });
  ok('舊紀錄：詳解題號表標出聴解錯的 3 題（紅）與沒答的 1 題（紅框）', q.ng === '2-0-0,2-1-2,2-2-4' && q.na === '2-3-5' && q.tab.includes('10 / 22'), q);
  // 2026-11-28〜12-01 存的紀錄（v: 2）：聴解已經是新順序，但★題還是照正確語序選的
  ok('v: 2 紀錄：★題照當時的語序換算、聴解不換算，全對還是全對', await pg.evaluate(() => {
    const p = PAPERS.A, ans = {};
    allItems(p).forEach(o => { ans[o.key] = o.it.order ? o.it.order.indexOf(o.it.a) : o.it.a; });
    const g = grade(p, recAns(p, {v: 2, ans}));
    return g.a === g.aN && g.b === g.bN && grade(p, ans).a < g.aN;
  }));
  await pg.close();
}

// 即時紀錄（Worker /log）：線上網址才送；同一場考試的每一筆用同一個代號，交卷那筆帶兩個區分分數
const lp = await browser.newPage();
await lp.addInitScript(() => { window.__beacons = []; navigator.sendBeacon = (u, b) => { window.__beacons.push([u, JSON.parse(b)]); return true; }; });
await lp.goto(URL); await lp.waitForTimeout(300);
await lp.evaluate(() => { startExam('C'); clearInterval(timer); });
ok('即時紀錄：本機打開（不是 github.io）不送', (await lp.evaluate(() => window.__beacons.length)) === 0);
await lp.evaluate(() => { localStorage.clear(); window.__LIVE_TEST = 1; window.__beacons = []; paper = null; state = null; renderHome();
  startExam('C'); const it = PAPERS.C.sections[0].parts[0].items[0];
  document.querySelector('[data-pick="0-0-0:' + it.a + '"]').click(); finishSection(false); clearInterval(timer);
  finishExam({paper: 'C 卷', section: '聴解'}); });
const bc = await lp.evaluate(() => window.__beacons);
ok('即時紀錄：開始、交第一科、交卷送到 Worker 的 /log', bc.map(b => b[1].ev).join() === 'exam_start,exam_section,exam_finish'
   && bc.every(b => b[0] === 'https://japanese-notes-stats.ga-stats.workers.dev/log'), bc.map(b => b[1].ev));
ok('即時紀錄：同一場用同一個代號、帶 full 與 C 卷', /^[a-z0-9]{8}$/.test(bc[0][1].run) && bc.every(b => b[1].run === bc[0][1].run && b[1].exam_type === 'full' && b[1].paper === 'C 卷'), bc.map(b => b[1]));
ok('即時紀錄：第一科答 1 題對 1 題、交卷帶兩個區分分數', bc[1][1].answered === 1 && bc[1][1].correct === 1
   && typeof bc[2][1].score_lang === 'number' && typeof bc[2][1].score_listen === 'number', bc.map(b => b[1]));
await lp.close();

await browser.close();
console.log(fail ? ('\n' + fail + ' 項 FAIL') : '\n全部 PASS');
process.exit(fail ? 1 : 0);
