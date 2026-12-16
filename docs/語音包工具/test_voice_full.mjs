// 語音版驗證:載入、六角色選單、發音點覆蓋、朗讀預錄套組、測驗、無錯誤
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 用法：node test_voice_full.mjs [要驗的 HTML，預設 ..\minna-notes.html]
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML = path.resolve(process.argv[2] || path.join(HERE, '..', 'minna-notes.html'));

const errors = [];
// 本機跑：用 playwright 自帶的 chromium（Cowork 時代才要指定 /opt/pw-browsers/chromium）
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('dialog', d => d.dismiss());
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
console.log('驗證：' + HTML);
await page.goto(pathToFileURL(HTML).href, { timeout: 90000 });
await page.waitForTimeout(2500);

const checks = [];
const ok = (n, c) => checks.push([n, !!c]);

ok('標題含語音版', (await page.title()).includes('語音版'));

// 資料載入
const stat = await page.evaluate(() => ({
  clips: Object.keys(VV_AUDIO).length, texts: Object.keys(VV_SAY).length,
  reading: Object.keys(VV_READING), voices: VV_VOICES.length,
})).catch(() => null);
ok('VV 資料載入', !!stat);
// 原本這行是寫死的 clip 總數，每次補完音檔都要手改，否則會出現與本次改動無關的假 FAIL。
// 改成驗「say 指到的 clip 都真的存在」，數量只印出來參考。
const dangling = await page.evaluate(() => {
  let n = 0;
  for (const t in VV_SAY) for (const v in VV_SAY[t]) if (!VV_AUDIO[VV_SAY[t][v]]) n++;
  return n;
});
ok('clip 對應無斷鏈', dangling === 0);
ok('三角色', stat && stat.voices === 3);
ok('朗讀套組 1/2/3/99', stat && ['1','2','3','99'].every(k => stat.reading.includes(k)));

// 覆蓋率:走遍每課每分頁,每個 data-say 都能找到目前聲音的 clip
const cover = await page.evaluate(() => {
  const missing = [];
  for (let n = 1; n <= LESSONS; n++) {
    for (const [s] of subsFor(n)) {
      try { switchLesson(n); switchSection(s); } catch (e) {}
      document.querySelectorAll('[data-say]').forEach(el => {
        const t = el.getAttribute('data-say');
        if (t && !vvClip(t, 'A')) missing.push(t);
      });
    }
  }
  return missing;
});
ok('DOM data-say 全覆蓋', cover.length === 0);

// 單字 sayText 覆蓋(以 workbook 全列驗證)
const vocabCover = await page.evaluate(() => {
  const miss = [];
  for (const k in workbook.lessons) {
    if (k === '0') continue;
    for (const r of workbook.lessons[k]) {
      const t = sayText(r);
      if (t && !vvClip(t, 'A')) miss.push(t);
      if (r.kana && !vvClip(r.kana, 'A')) miss.push('kana:' + r.kana);
    }
  }
  return miss;
});
ok('單字/假名全覆蓋', vocabCover.length === 0);

// 五十音已於 2026-08-22 獨立成 kana.html，覆蓋率由 test_kana.mjs 驗

// 各課文法小考
const gq = await page.evaluate(() => {
  const out = { counts: {}, miss: [], sample: null, empty: null };
  for (let n = 1; n <= 12; n++) {
    switchLesson(n); switchSection('grammar');
    out.counts[n] = gqPool().length;
    for (const q of gqPool()) if (!vvClip(q.say || q.jp, 'A')) out.miss.push(q.say || q.jp);
  }
  switchLesson(1); switchSection('grammar');
  gqPick();
  const q = document.getElementById('gq-q').textContent;
  gqReveal();
  out.sample = { zh: q, jp: document.getElementById('gq-a').textContent,
    shown: document.getElementById('gq-a').classList.contains('shown') };
  // 第12課有內容後已經沒有空課了：暫時拿掉第12課的題庫，模擬還沒有內容的課（2026-12-05）
  const keep12 = GQUIZ['12']; delete GQUIZ['12'];
  switchLesson(12); switchSection('grammar');
  out.empty = document.getElementById('gq-q').textContent;
  GQUIZ['12'] = keep12;
  return out;
});
ok('第1〜12課都有文法小考題目', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every(n => gq.counts[n] > 10));
ok('文法小考句子全有音檔', gq.miss.length === 0);
ok('掀開答案顯示日文', gq.sample.shown && /[ぁ-んァ-ン一-鿿]/.test(gq.sample.jp));
ok('題目是中文', /[一-鿿]/.test(gq.sample.zh) && !/[ぁ-んァ-ン]/.test(gq.sample.zh));
ok('沒有內容的課顯示提示', /還沒有文法小考/.test(gq.empty || ''));

// 量詞小考（2026-11-22）：只考勾選的範圍、一輪上限、全不選不出題；量詞頁會念的都要有音檔（不准退回瀏覽器語音）
const ct = await page.evaluate(() => {
  const keep = ctOff, one = COUNTER_DATA.find(c => c.unit === '枚').name, res = {};
  ctOff = new Set();
  const all = ctPool(), round = gqDraw(all, CT_ROUND);
  res.round = round.length === CT_ROUND && new Set(round.map(x => x.g)).size === COUNTER_DATA.length;
  res.miss = all.map(x => sayOf(x.a)).concat(all.filter(x => /^[0-9]+歳$/.test(x.q)).map(x => x.a + 'です'))
    .filter(t => !['2', '11', '13'].every(v => VV_SAY[vvNorm(t)] && VV_SAY[vvNorm(t)][v]));
  ctOff = new Set(COUNTER_DATA.map(c => c.name).filter(n => n !== one));
  ctRestart();
  const seen = [ctRow].concat(ctQueue);
  res.scope = seen.length === 11 && seen.every(x => x.g === one);
  ctOff = new Set(COUNTER_DATA.map(c => c.name));
  ctRestart();
  res.none = ctRow === null && document.getElementById('ct-q').textContent === '請至少勾選一項';
  ctOff = keep; ctRestart();
  return res;
});
ok('量詞小考：一輪 30 題、每個分類都抽得到', ct.round);
ok('量詞小考：只考勾選的範圍', ct.scope);
ok('量詞小考：全不選不出題', ct.none);
ok('量詞頁唸法全有三個聲音的音檔', ct.miss.length === 0);

// 助詞小考題庫：每一格的答案都要在選單裡、也都有說明（2026-11-22：どのくらい 被切成「どの［くらい］」，那格根本答不了）
const jqBad = await page.evaluate(() => jqBank().filter(q => q.slots.some(s => !s.e || s.a.some(a => a !== JQ_NONE && JQ_ORDER.indexOf(a) < 0))).map(q => q.say));
ok('助詞小考：每格答案都選得到、都有說明', jqBad.length === 0);

// 連接詞小考（2026-11-15）：只出學過的、答錯會標出正解、第3課還不夠出題
const cq = await page.evaluate(() => {
  const res = {};
  switchLesson(10); switchSection('conj');
  const box = document.getElementById('conj-cq');
  res.q = box.querySelector('.cq-q').innerHTML.includes('cq-blank');
  res.opts = box.querySelectorAll('.cq-opts button').length;
  res.learnedOnly = cqPool(false).every(x => x.les <= 10) && cqPool(true).every(x => x.les < 99);
  res.say = cqPool(true).every(x => x.say && vvClip(x.say, 'A'));
  const wrong = [...box.querySelectorAll('.cq-opts button')].find(b => b.textContent !== box.querySelector('.cq-opts .ok, .cq-opts button')?.textContent);
  box.querySelectorAll('.cq-opts button')[0].click();
  res.marked = box.querySelectorAll('.cq-opts .ok').length === 1 && !!box.querySelector('.cq-fb').textContent;
  switchLesson(3); switchSection('conj');
  res.l3 = /還不夠/.test(document.getElementById('conj-cq').textContent);
  switchLesson(14); switchSection('allconj');
  res.all = document.getElementById('allconj-cq').querySelectorAll('.cq-opts button').length;
  return res;
});
ok('連接詞小考：有挖空題、4 個選項、只出學過的', cq.q && cq.opts === 4 && cq.learnedOnly, cq);
ok('連接詞小考：作答後標出正解、例句都有音檔', cq.marked && cq.say, cq);
ok('連接詞小考：第3課學過的不夠就不出題、總表也能考', cq.l3 && cq.all === 4, cq);

// 形容詞分頁（2026-10-04）：各課一個，總學習一個；表格與小考的音檔都要查得到
const aj = await page.evaluate(() => {
  const subs8 = (switchLesson(8), [...document.querySelectorAll('#subtabs .subtab')].map(e => e.textContent));
  switchSection('adj');
  const rows8 = document.querySelectorAll('#adj-body .lvtable tbody tr').length;
  const miss = [];
  document.querySelectorAll('#adj-body .lvtable td[data-say]').forEach(td => {
    if (!vvClip(td.dataset.say, 'A')) miss.push(td.dataset.say);
  });
  switchLesson(5); switchSection('adj');
  const empty5 = document.getElementById('adj-body').textContent;
  switchLesson(14); switchSection('alladj');
  const subs14 = [...document.querySelectorAll('#subtabs .subtab')].map(e => e.textContent);
  const rowsAll = document.querySelectorAll('#alladj-tbody tr').length;
  document.querySelectorAll('#alladj-tbody td[data-say]').forEach(td => {
    if (!vvClip(td.dataset.say, 'A')) miss.push(td.dataset.say);
  });
  const pool = aaPool();
  const noAudio = pool.filter(r => !vvClip(r.kana, 'A')).map(r => r.kana);
  return { subs8, subs14, rows8, rowsAll, miss, empty5, n: pool.length, noAudio };
});
ok('各課分頁順序：動詞 → 形容詞 → 副詞 → 文法',
   aj.subs8.indexOf('形容詞') === aj.subs8.indexOf('動詞') + 1 &&
   aj.subs8.indexOf('副詞') === aj.subs8.indexOf('形容詞') + 1 &&
   aj.subs8.indexOf('文法') === aj.subs8.indexOf('副詞') + 1);

// 分頁依內容決定：沒有形容詞的課不放形容詞頁；副詞第8課才開始（2026-10-18）
const subTabs = await page.evaluate(() => {
  const o = {};
  for (let n = 1; n <= 12; n++) { switchLesson(n); o[n] = [...document.querySelectorAll('#subtabs .subtab')].map(e => e.textContent); }
  return o;
});
ok('第4〜6課沒有形容詞分頁、第7課有（文法用到 早い／小さい，2026-12-06 補進單字）', [4, 5, 6].every(n => !subTabs[n].includes('形容詞')) && subTabs[7].includes('形容詞'));
ok('有形容詞的課仍保留形容詞分頁', [1, 2, 3, 8].every(n => subTabs[n].includes('形容詞')));
// 開啟時 lesson/section 是從 localStorage 讀回來的，測試一律從第1課開始，
// 所以「第8課存著就載入失敗」這種 bug 之前整組測試都抓不到（2026-10-18 線上出包）。
// 每一課每一個分頁都存進去重載一次，確認沒有 JS 例外、畫面有出來。
const boot = await page.evaluate(async () => {
  const secs = ['vocab','verb','adj','adv','grammar','joshi','conj','read','quiz',
                'all','gram','allverb','alladj','alljoshi','allconj','allread','num','counter','time'];
  const bad = [];
  for (let n = 1; n <= LESSONS; n++) {
    for (const s of secs) {
      try {
        switchLesson(n); switchSection(s);
        // 重新跑一次開檔時那段「存的分頁在這一課不存在就退回第一個」
        const subs = subsFor(n).map(x => x[0]);
        const sec = subs.includes(s) ? s : subs[0];
        if (!document.getElementById('panel-' + sec)) bad.push(n + '/' + s + ' 沒有對應面板');
      } catch (e) { bad.push(n + '/' + s + ' → ' + e.message); }
    }
  }
  return bad;
});
ok('每一課每一個分頁都切得過去，沒有例外', boot.length === 0);

// 真正重開頁面：把每一課存進 localStorage 再 reload，確認開檔時不會丟例外。
// 2026-10-18 線上就是死在這 —— 存著第8課的人一進來整支 JS 就 TDZ 掛掉，畫面只出一半，
// 而測試永遠從第1課（沒有い形容詞）開始，所以完全沒抓到。
const bootErrs = [];
const onBootErr = e => bootErrs.push(String(e));
page.on('pageerror', onBootErr);
const bootBad = [];
for (let n = 1; n <= 14; n++) {
  bootErrs.length = 0;
  await page.evaluate(l => localStorage.setItem('jp_vocab_active_v2', l), String(n));
  await page.reload({ timeout: 90000 });
  await page.waitForTimeout(500);
  const shown = await page.evaluate(() =>
    [...document.querySelectorAll('[id^=panel-]')].filter(e => e.style.display !== 'none').length);
  if (bootErrs.length || shown !== 1) bootBad.push(n + ':' + (bootErrs[0] || ('面板 ' + shown + ' 個')));
}
page.off('pageerror', onBootErr);
await page.evaluate(() => localStorage.setItem('jp_vocab_active_v2', '1'));
await page.reload({ timeout: 90000 });
await page.waitForTimeout(1500);
ok('存著任何一課重開都不會壞（' + (bootBad[0] || 'ok') + '）', bootBad.length === 0);

ok('副詞分頁只出現在第8課以後',
   [1, 2, 3, 4, 5, 6, 7].every(n => !subTabs[n].includes('副詞')) &&
   [8, 9].every(n => subTabs[n].includes('副詞')));
const adv = await page.evaluate(() => {
  switchLesson(8); switchSection('adv');
  const miss = [];
  document.querySelectorAll('#adv-body .gspk').forEach(b => {
    if (!vvClip(b.dataset.say, 'A')) miss.push(b.dataset.say);
  });
  document.querySelectorAll('#adv-body .lvtable td[data-say]').forEach(td => {
    if (!vvClip(td.dataset.say, 'A')) miss.push(td.dataset.say);
  });
  const blocks = document.querySelectorAll('#adv-body .adv-intro').length;
  const words = [...document.querySelectorAll('#adv-body .lvtable tbody tr')].map(tr => tr.children[0].textContent);
  switchLesson(9); switchSection('adv');
  const words1 = [...document.querySelectorAll('#adv-body .lvtable tbody tr')].map(tr => tr.children[0].textContent);
  return { miss, blocks, words, words1 };
});
ok('副詞分頁有老師的程度副詞表（3 塊）', adv.blocks === 3);
ok('程度副詞表固定是指定的六個',
   adv.words.join('|') === 'とても|けっこう|ちょっと|あまり|そんなに|全然');
ok('每一課的副詞表都一樣（不跟著該課單字跑）', adv.words1.join('|') === adv.words.join('|'));
ok('副詞分頁的音檔全都在', adv.miss.length === 0);

// 副詞小考：題庫就是那六個；勾「配形容詞」改考整句，配否定的要用否定形
const adChk = await page.evaluate(() => {
  switchLesson(8); switchSection('adv');
  const base = adPool();
  const cb = document.getElementById('ad-adj');
  cb.checked = true; cb.dispatchEvent(new Event('change'));
  const comb = adPool();
  cb.checked = false; cb.dispatchEvent(new Event('change'));
  return {
    n: base.length,
    words: base.map(x => x.word),
    noAudio0: base.map(x => x.kana).filter(k => !vvClip(k, 'A')).length,
    n2: comb.length,
    negOK: comb.every(x => x.adv.neg === /く ないです$|じゃ ありません$/.test(x.word)),
    hasAdj: comb.every(x => !!x.base),
    noAudio1: comb.map(x => x.kana).filter(k => !vvClip(k, 'A')).length,
    back: adPool().every(x => !x.base),
  };
});
// 新面板的小考很容易漏掛進 CSS／applyAqMin 的「所有小抽考」清單，
// 漏掉就拿不到 sticky＋flex-column，收合鈕與欄位全跑掉（2026-10-18 副詞小考踩過）。
const quizLayout = await page.evaluate(() => {
  const ids = ['voc-quiz','all-quiz','verb-quiz','allverb-quiz','adj-quiz','adv-quiz',
               'alladj-quiz','gram-quiz','allgram-quiz','joshi-quiz','alljoshi-quiz'];
  const bad = [];
  // 每個面板都切過去一次，display:none 的元素量不到版面
  const secOf = {'voc-quiz':['vocab',8],'verb-quiz':['verb',8],'adj-quiz':['adj',8],'adv-quiz':['adv',8],
                 'gram-quiz':['grammar',8],'joshi-quiz':['joshi',8],'all-quiz':['all',14],
                 'allverb-quiz':['allverb',14],'alladj-quiz':['alladj',14],
                 'allgram-quiz':['gram',14],'alljoshi-quiz':['alljoshi',14]};
  for (const id of ids) {
    const [sec, les] = secOf[id];
    switchLesson(les); switchSection(sec);
    const el = document.getElementById(id);
    if (!el) { bad.push(id + ' 不存在'); continue; }
    const st = getComputedStyle(el);
    if (st.position !== 'sticky' || st.flexDirection !== 'column') bad.push(id + ' 版面沒掛到');
    if (!el.querySelector('.aq-collapse')) bad.push(id + ' 沒有收合鈕');
  }
  // 收合要一起生效
  applyAqMin(true);
  const notMin = ids.filter(i => { const e = document.getElementById(i); return e && !e.classList.contains('aq-min'); });
  applyAqMin(false);
  return bad.concat(notMin.map(i => i + ' 收合沒生效'));
});
ok('每個小抽考都掛到版面樣式與收合（' + (quizLayout[0] || 'ok') + '）', quizLayout.length === 0);

ok('副詞小考題庫就是那六個',
   adChk.n === 6 && adChk.words.join('|') === 'とても|けっこう|ちょっと|あまり|そんなに|全然');
ok('副詞小考的音檔全都在', adChk.noAudio0 === 0 && adChk.noAudio1 === 0);
ok('配形容詞時配否定的副詞用否定形',
   adChk.n2 === 6 && adChk.hasAdj && adChk.negOK && adChk.back);

// 形容詞小考勾「副詞」：組合句要組對，而且每一句都要有音檔
const ajAdvChk = await page.evaluate(() => {
  switchLesson(8); switchSection('adj');
  const bad = [], noAudio = [];
  adjRows().forEach(r => ADV_ROWS.forEach(a => {
    const w = a.word + ' ' + (a.neg ? r.neg : r.word + 'です');
    const k = a.kana + ' ' + (a.neg ? r.negk : r.kana + 'です');
    if (!vvClip(k, 'A')) noAudio.push(k);
    const isNeg = /く ないです$|じゃ ありません$/.test(w);   // 危ないです（危ない＋です）不算否定
    if (a.neg !== isNeg) bad.push(a.word + ' + ' + r.word + ' → ' + w);
  }));
  // 勾起來之後題庫長度不變（每個形容詞配一個副詞），而且每題都帶 adv
  const n0 = ajPool().length;
  const cb = document.getElementById('aj-adv');
  cb.checked = true; cb.dispatchEvent(new Event('change'));
  const pool = ajPool();
  const n1 = pool.length, allAdv = pool.every(x => !!x.adv);
  const negOK = pool.every(x => x.adv.neg === /く ないです$|じゃ ありません$/.test(x.word));
  const zhOK = pool.every(x => x.mean.startsWith(x.adv.qzh) && !/^(很|非常)|的$/.test(x.mean.slice(x.adv.qzh.length)));
  cb.checked = false; cb.dispatchEvent(new Event('change'));
  return { bad, noAudio, n0, n1, allAdv, negOK, zhOK, back: ajPool().every(x => !x.adv) };
});
ok('副詞題的組合句全有音檔', ajAdvChk.noAudio.length === 0);
ok('配否定的副詞一定接否定形', ajAdvChk.bad.length === 0 && ajAdvChk.negOK);
ok('勾副詞後一輪題數不變', ajAdvChk.n1 === ajAdvChk.n0 && ajAdvChk.allAdv);
ok('副詞題的中文前綴正確', ajAdvChk.zhOK);
ok('取消勾選回到單純形容詞', ajAdvChk.back);

// 形容詞總表的小考也有同一個勾選框，記憶鍵與各課分開
const aaAdvChk = await page.evaluate(() => {
  switchLesson(14); switchSection('alladj');
  const n0 = aaPool().length;
  const cb = document.getElementById('aa-adv');
  cb.checked = true; cb.dispatchEvent(new Event('change'));
  const pool = aaPool();
  const r = {
    n0, n1: pool.length,
    allAdv: pool.every(x => !!x.adv),
    lesOK: pool.every(x => typeof x.les === 'number' && x.les >= 1),
    negOK: pool.every(x => x.adv.neg === /く ないです$|じゃ ありません$/.test(x.word)),
    noAudio: pool.map(x => x.kana).filter(k => !vvClip(k, 'A')).length,
  };
  cb.checked = false; cb.dispatchEvent(new Event('change'));
  r.back = aaPool().every(x => !x.adv);
  return r;
});
ok('總表小考有副詞選項且題數不變', aaAdvChk.n1 === aaAdvChk.n0 && aaAdvChk.allAdv && aaAdvChk.back);
ok('總表副詞題：否定對、課次留著、音檔全在',
   aaAdvChk.negOK && aaAdvChk.lesOK && aaAdvChk.noAudio === 0);

// 手機寬度：分頁列有八個了，不可以凸出畫面外（2026-10-18）
const vpBefore = page.viewportSize();
await page.setViewportSize({ width: 375, height: 812 });   // iPhone 寬度
await page.waitForTimeout(250);
const mob = await page.evaluate(async () => {
  const out = {};
  for (const n of [8, 14]) {
    switchLesson(n);
    const st = document.getElementById('subtabs');
    const vw = document.documentElement.clientWidth;
    const items = [...st.children].map(e => Math.round(e.getBoundingClientRect().right));
    out[n] = { over: items.filter(r => r > vw + 1).length, docSW: document.documentElement.scrollWidth, vw };
  }
  return out;
});
await page.setViewportSize(vpBefore || { width: 1280, height: 800 });
await page.waitForTimeout(250);
ok('手機寬度下分頁列不凸出畫面',
   mob[8].over === 0 && mob[14].over === 0 &&
   mob[8].docSW <= mob[8].vw + 1 && mob[14].docSW <= mob[14].vw + 1);

ok('總學習有「形容詞總表」且排在動詞總表與助詞總表之間',
   aj.subs14.indexOf('形容詞總表') === aj.subs14.indexOf('動詞總表') + 1);
ok('第8課形容詞表有內容', aj.rows8 >= 30);
ok('沒有形容詞的課顯示提示', /還沒有形容詞/.test(aj.empty5 || ''));
ok('形容詞總表有內容', aj.rowsAll >= 30);
ok('形容詞表（含否定形）的音檔都在', aj.miss.length === 0);
ok('形容詞總表小考的題目都有音檔', aj.n >= 30 && aj.noAudio.length === 0);

// 助詞小考（2026-09-24）：第7課起才出現，每題的整句都要有音檔
const jq = await page.evaluate(() => {
  switchLesson(6); switchSection('joshi');
  const off = document.getElementById('joshi-quiz').style.display === 'none';
  switchLesson(7); switchSection('joshi');
  const on = document.getElementById('joshi-quiz').style.display !== 'none';
  const slots = document.querySelectorAll('#jq-line .jq-s').length;
  const bank = jqBank();
  const badShape = bank.filter(q => q.segs.length !== q.slots.length + 1 || !q.slots.length).length;
  const noAudio = bank.filter(q => !vvClip(q.say, 'A')).map(q => q.say);
  const round = document.getElementById('jq-count').textContent;
  switchLesson(14); switchSection('alljoshi');
  const allRound = document.getElementById('ajq-count').textContent;
  return { off, on, slots, badShape, noAudio, n: bank.length, round, allRound,
    scoped: bank.filter(q => q.les <= 7).length };
});
ok('助詞小考第6課不顯示、第7課顯示', jq.off && jq.on);
ok('助詞小考總題庫夠大（文法＋助詞表自動組成）', jq.n > 200 && jq.slots > 0);
ok('助詞小考每題的段數與空格數對得上', jq.badShape === 0);
ok('助詞小考的整句都有音檔', jq.noAudio.length === 0);
ok('各課一輪 30 題、總表一輪 50 題', /\/30\)/.test(jq.round) && /\/50\)/.test(jq.allRound));

// 文法小考的「只聽發音」模式：掀開要同時有日文與中文
const gqListen = await page.evaluate(() => {
  switchLesson(2); switchSection('grammar');
  gqMode = 'listen'; gqPick(); gqRender();
  const hasPlay = !!document.querySelector('#gq-q .aq-play');
  gqReveal();
  const a = document.getElementById('gq-a').textContent;
  gqMode = 'zh2jp';
  return { hasPlay, a, zh: gqRow.zh, jp: gqRow.jp };
});
ok('聽力模式有再聽一次按鈕', gqListen.hasPlay);
ok('聽力模式掀開同時顯示日文與中文',
  gqListen.a.includes(gqListen.jp) && gqListen.a.includes(gqListen.zh));

// 動詞總表（總學習）
const verbTable = await page.evaluate(() => {
  switchLesson(14); switchSection('allverb');
  const tds = [...document.querySelectorAll('#allverb-tbody td[data-say]')];
  return { rows: document.querySelectorAll('#allverb-tbody tr').length,
    cells: tds.length, miss: tds.filter(td => !vvClip(td.dataset.say, 'A')).map(td => td.dataset.say) };
});
// 總學習：朗讀總表 150 句、測驗 50 題
const tot = await page.evaluate(() => {
  switchLesson(14); switchSection('allread');
  const lines = parseRead(VV_READING['99'][0]);
  switchSection('quiz'); buildTotalQuiz();
  return { 朗讀: lines.length, 朗讀缺音檔: lines.filter(l => !vvClip(l.jp, l.role === 'B' ? 'B' : 'A')).length,
    測驗: quiz.length, 文法題: quiz.filter(q => q.grammar).length };
});
ok('朗讀總表約 150 句且全有音檔', tot.朗讀 >= 140 && tot.朗讀缺音檔 === 0);
ok('總測驗 50 題（含文法題）', tot.測驗 === 50 && tot.文法題 > 0);

ok('動詞總表有內容', verbTable.rows > 0 && verbTable.cells === verbTable.rows * 4);
ok('動詞總表四種變化全有音檔', verbTable.miss.length === 0);

// 語音設定選單:六個自訂名字
await page.evaluate(() => { switchLesson(1); switchSection('vocab'); });
const names = await page.evaluate(() => { populateVoices(); return [...document.getElementById('voicesel').options].map(o => o.text); });
ok('選單含 Chloe', names.some(t => t.includes('Chloe')));ok('選單無 Emily/Vanessa/Kevin', !names.some(t => /Emily|Vanessa|Kevin/.test(t)));
ok('選單含 Darren(無 Keanu)', names.some(t => t.includes('Darren')) && !names.some(t => t.includes('Keanu')));
ok('選單 3 項', names.length === 3);
ok('分頁不含第0課', await page.evaluate(() => ![...document.querySelectorAll('#tabs .tab')].some(t => /五十音|第0課/.test(t.textContent))));

// 朗讀:預錄套組載入且每行有 clip
const readOK = await page.evaluate(() => {
  const t = genReadingText(1);
  const lines = parseRead(t);
  return lines.length > 10 && lines.every(ln => !!vvClip(ln.jp, ln.role === 'B' ? 'B' : 'A'));
});
ok('朗讀套組每行有音檔', readOK);

// 實際播放一個單字(speakWith 走音檔路徑)
const played = await page.evaluate(() => new Promise(res => {
  const id = vvClip(sayText(workbook.lessons['1'][0]), 'A');
  if (!id) return res(false);
  const a = new Audio(VV_BASE + id + '.ogg');
  a.addEventListener('loadedmetadata', () => res(a.duration > 0.2));
  a.addEventListener('error', () => res(false));
}));
ok('單字音檔可解碼', played);

// 測驗建置
const quizOK = await page.evaluate(() => { try { switchLesson(1); switchSection('quiz'); return document.querySelectorAll('#quizbody .qitem,#quizbody .q,#quizbody [class*=q]').length > 0 || document.getElementById('quizbody').innerHTML.length > 200; } catch (e) { return false; } });
ok('測驗有出題', quizOK);

// 編輯功能仍在(母版特性):新增單字按鈕存在
ok('編輯功能保留', await page.evaluate(() => !!document.querySelector('#addrow,#addbtn,[id*=add]')));


// 時間小考:segs 每個拼讀單位都有 clip;按 tq-say 不噴錯
const tqOK = await page.evaluate(() => {
  switchLesson(13); switchSection('time');
  let allCovered = true;
  for (let t = 0; t < 30; t++) {
    tqPick();
    for (const seg of (tqItem.segs || [])) {
      for (const p of String(seg).split(' ')) {
        if (p && !vvClip(p, 'A')) { allCovered = false; }
      }
    }
  }
  return allCovered;
});
ok('時間小考拼讀單位全覆蓋(30抽)', tqOK);
// 月份與日期表（renderTime 執行時才產生，export 掃不到，特別驗）
const md = await page.evaluate(() => {
  switchLesson(13); switchSection('time');
  const miss = [];
  for (let m = 1; m <= 12; m++) if (!vvClip(monthKana(m), 'A')) miss.push(m + '月');
  for (let d = 1; d <= 31; d++) if (!vvClip(dateKana(d), 'A')) miss.push(d + '日');
  return { miss, 月表: document.querySelectorAll('#time-body .timecol')[0].querySelectorAll('tbody tr').length,
    日表: document.querySelectorAll('#time-body .timecol')[1].querySelectorAll('tbody tr').length,
    月標色: document.querySelectorAll('#time-body .timecol')[0].querySelectorAll('tr.tok-hl').length,
    日標色: document.querySelectorAll('#time-body .timecol')[1].querySelectorAll('tr.tok-hl').length };
});
ok('月份與日期全有音檔', md.miss.length === 0);
ok('月表 13 列／日表 32 列', md.月表 === 13 && md.日表 === 32);
ok('特殊唸法標色（月3／日13）', md.月標色 === 3 && md.日標色 === 13);

await page.click('#tq-say');
await page.waitForTimeout(600);
ok('時間小考按發音不噴錯', errors.length === 0);

// 數字小考:numReadingParts 各單位有 clip
const nqOK = await page.evaluate(() => {
  switchLesson(13); switchSection('num');
  for (const n of [0, 7, 34, 500, 8100, 45678, 99999]) {
    for (const p of numReadingParts(n)) { if (!vvClip(p, 'A')) return 'miss:' + p; }
  }
  return true;
});
ok('數字小考拼讀單位全覆蓋', nqOK === true);
await page.click('#nq-say');
await page.waitForTimeout(600);
ok('數字小考按發音不噴錯', errors.length === 0);


// 試聽A/B 有預錄音檔
ok('試聽A有音檔', await page.evaluate(() => !!vvClip('あめ、はし、かぎ、にほんご。はつおんテストです。','A')));
ok('試聽B有音檔', await page.evaluate(() => !!vvClip('こんにちは。べつの こえで はなします。','B')));

// Google Analytics：切換課次／分頁送虛擬 page_view（頁面標題＝書名｜課名｜分頁），同一頁不重送（2026-10-26）
const gav = await page.evaluate(() => { window.__ga = []; window.gtag = function(){ window.__ga.push([].slice.call(arguments)); };
  switchLesson(2); switchSection(subsFor(2)[0][0]); switchLesson(3); switchLesson(3);
  return window.__ga.map(a => a[1] + '｜' + a[2].page_title); });
ok('GA：切換課次送出 page_view（標題含書名與課名）、同一頁不重送', gav.length === 2 && gav.every(x => x.indexOf('page_view｜大家的日本語｜') === 0) && /第2課/.test(gav[0]) && /第3課/.test(gav[1]), gav);
// 心跳：滿 2 分鐘送目前看的頁、切走送 page_leave 且不再送（假時鐘要在切回來重設計時器之後才接得到）
await page.clock.install();
const hbVis = v => page.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
const hbEv = () => page.evaluate(() => { const r = window.__ga.filter(a => /still_here|page_leave/.test(a[1])).map(a => a[1] + '｜' + a[2].state + '｜' + a[2].page_title); window.__ga = []; return r; });
await hbVis('hidden');
ok('心跳：切走送 page_leave，帶目前看的頁', /^page_leave｜notes｜大家的日本語｜第3課/.test((await hbEv()).join()));
await hbVis('visible'); await hbEv();
await page.clock.runFor(120000);
ok('心跳：滿 2 分鐘送 still_here', /^still_here｜notes｜大家的日本語｜第3課/.test((await hbEv()).join()));
await hbVis('hidden'); await hbEv();
await page.clock.runFor(120000);
ok('心跳：切走後不再送', (await hbEv()).length === 0);
await hbVis('visible');
ok('無 console 錯誤', errors.length === 0);

let fail = 0;
// 音檔外置（2026-09-11）：say 指到的每個 id 都要有 audio/<頁>/<id>.ogg
const _fsMissing = await page.evaluate(() => { const out = []; for (const t in VV_SAY) for (const v in VV_SAY[t]) out.push(VV_SAY[t][v]); return { base: VV_BASE, ids: out }; }).then(r => r.ids.filter(id => !fs.existsSync(path.join(path.dirname(HTML), r.base, id + '.ogg'))));
ok('say 指到的音檔檔案都存在', _fsMissing.length === 0);
for (const [n, c] of checks) { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fail++; }
if (cover.length) console.log('data-say missing sample:', cover.slice(0, 5));
if (vocabCover.length) console.log('vocab missing sample:', vocabCover.slice(0, 5));
console.log('clips ' + (stat && stat.clips) + ' / texts ' + (stat && stat.texts));
if (errors.length) console.log('errors:', errors.slice(0, 6));
await browser.close();
process.exit(fail ? 1 : 0);
