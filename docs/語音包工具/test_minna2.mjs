// test_minna2.mjs —— 初級二筆記（minna2-notes.html）的檢查
// 執行：node test_minna2.mjs [../minna2-notes.html]
// test_voice_full.mjs 寫死了初級一的課次，初級二另外用這支（2026-12-26 第13課上線時建立）。
// 檢查：每一課有內容的分頁都畫得出來、看得到的 🔊／可點的格子都有三個聲音的音檔、
//       沒有初級一的內容混進來、各種小考出得了題、沒有 JS 錯誤。
import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML = path.resolve(process.argv[2] || path.join(HERE, '..', 'minna2-notes.html'));
let fail = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra).slice(0, 400))); if (!cond) fail++; };

const browser = await chromium.launch();
for (const vp of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
  const page = await browser.newPage({ viewport: vp });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + HTML);
  await page.waitForTimeout(500);
  const tag = vp.width < 500 ? '［手機］' : '';

  const r = await page.evaluate(() => {
    const res = { tabs: [...document.querySelectorAll('#tabs .tab')].map(t => t.textContent.trim().split('\n')[0]) };
    // 有內容的課（內部課號）
    const lessons = [];
    for (let n = 1; n <= 13; n++) if ((workbook.lessons[n] || []).length) lessons.push(n);
    res.lessons = lessons;
    res.per = {};
    const miss = new Set(), empty = [];
    for (const n of lessons) {
      switchLesson(n);
      const subs = subsFor(n).map(s => s[0]);
      res.per[n] = subs;
      for (const s of subs) {
        switchSection(s);
        const vis = [...document.querySelectorAll('[data-say]')].filter(e => e.offsetParent !== null);
        vis.forEach(e => { const t = e.dataset.say; if (t && !/['"$]/.test(t) && !['A', 'B'].every(v => vvClip(t, v))) miss.add(t); });
        const main = document.querySelector('.wrap') || document.body;
        if (main.innerText.trim().length < 20) empty.push(n + ':' + s);
      }
      // 單字表的每一列都要有音檔
      (workbook.lessons[n] || []).forEach(row => { const t = sayText(row); if (t && !vvClip(t, 'A')) miss.add('單字:' + t); });
    }
    res.miss = [...miss];
    res.empty = empty;
    // 朗讀：只有有內容的課有，沒有初級一的套組
    res.readKeys = Object.keys((JSON.parse(document.getElementById('vv-data').textContent).reading) || {});
    res.noRead = [];
    for (let n = 1; n <= 13; n++) if (!lessons.includes(n) && hasReading(n)) res.noRead.push(n);
    // 小考題庫
    res.gq = lessons.map(n => (JSON.parse(document.getElementById('gquiz-data').textContent)[n] || []).length);
    res.qg = lessons.map(n => (QUIZ_GRAMMAR[n] || []).length);
    res.jqBad = jqBank().filter(q => q.slots.some(s => !s.e || s.a.some(a => a !== JQ_NONE && JQ_ORDER.indexOf(a) < 0))).map(q => q.say);
    res.jqN = jqBank().length;
    // 總學習各頁畫得出來
    switchLesson(15);
    res.allSubs = subsFor(15).map(s => s[0]);
    res.allEmpty = [];
    for (const s of res.allSubs) { switchSection(s); if ((document.querySelector('.wrap') || document.body).innerText.trim().length < 20) res.allEmpty.push(s); }
    res.allWords = allWords().length;
    // 課次標籤一定要是第13〜25課（內部課號要加 LES_OFF；2026-12-26 總表、助詞表曾顯示「第1課」）
    const bad = new Set();
    const scan = () => document.querySelectorAll('.vt-les, .jo-les').forEach(e => {
      const m = e.textContent.match(/第(\d+)課/); if (m && !(+m[1] >= 13 && +m[1] <= 25)) bad.add(e.textContent.trim());
    });
    for (const s of res.allSubs) { switchSection(s); scan(); }
    for (const n of lessons) { switchLesson(n); switchSection('joshi'); scan(); }
    res.badLes = [...bad];
    res.lesTags = document.querySelectorAll('.jo-les').length;
    return res;
  });

  ok(tag + '頁籤：第13課〜第25課、數字、總學習', r.tabs[0].startsWith('第13課') && r.tabs.length === 15, r.tabs);
  ok(tag + '第13課有內容', r.lessons.includes(1), r.lessons);
  ok(tag + '第13課有 單字／動詞／形容詞／文法／助詞／朗讀／測驗',
     ['vocab', 'verb', 'adj', 'grammar', 'joshi', 'read', 'quiz'].every(s => (r.per[1] || []).includes(s)), r.per);
  ok(tag + '每個分頁都有畫出內容', r.empty.length === 0, r.empty);
  ok(tag + '看得到的發音都有音檔（聲音A、B）', r.miss.length === 0, r.miss);
  ok(tag + '朗讀只有初級二自己的套組', r.readKeys.every(k => k === '99' || r.lessons.includes(+k)), r.readKeys);
  ok(tag + '沒內容的課不會冒出朗讀', r.noRead.length === 0, r.noRead);
  ok(tag + '文法小考、文法測驗每課都有題', r.gq.every(x => x > 0) && r.qg.every(x => x > 0), { gq: r.gq, qg: r.qg });
  ok(tag + '助詞小考：有題、每格答案都選得到', r.jqN > 0 && r.jqBad.length === 0, { n: r.jqN, bad: r.jqBad });
  ok(tag + '總學習各分頁都畫得出來', r.allEmpty.length === 0, r.allEmpty);
  ok(tag + '單字總表有第13課的字', r.allWords >= 20, r.allWords);
  ok(tag + '總表與助詞表的課次標籤都是第13〜25課', r.badLes.length === 0 && r.lesTags > 0, { bad: r.badLes, tags: r.lesTags });
  if (vp.width < 500) {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(tag + '手機版沒有整頁橫向捲動', over <= 1, over);
  }
  ok(tag + '沒有 JS 錯誤', errs.length === 0, errs);
  await page.close();
}
await browser.close();
console.log(fail ? `\n${fail} 項失敗` : '\n全部通過');
process.exit(fail ? 1 : 0);
