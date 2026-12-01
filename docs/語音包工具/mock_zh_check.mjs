// 檢查三個模擬考的詳解翻譯（zh-data）有沒有缺：每題的題目一句、每個選項一個。
// 不用翻的：讀解填空的「【1】」（文章有全文翻譯）、圖片題的選項（只有號碼）、組み立て（★）整題（詳解已有整句和翻譯）。
// node mock_zh_check.mjs            → 列出缺的，有缺就 exit 1
// node mock_zh_check.mjs --todo F   → 另外把缺的寫成待填清單（日文<TAB>，附題目與正解當註解）
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import fs from 'node:fs';
const R = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const todo = process.argv.includes('--todo') ? process.argv[process.argv.indexOf('--todo') + 1] : null;
const b = await chromium.launch();
const seen = new Set(), out = [];
let miss = 0, total = 0;
for (const f of ['n5-mock-full.html', 'n5-mock-easy.html', 'n4-mock-easy.html']) {
  const p = await b.newPage();
  await p.goto(pathToFileURL(R + f).href); await p.waitForTimeout(800);
  const items = await p.evaluate(() => {
    const list = [];
    if (typeof BANK !== 'undefined') BANK.forEach(q => list.push({ tag: q.type.slice(0, 12), q: q.q, c: q.c, a: q.a, img: !!q.img }));
    else ['A', 'B', 'C'].forEach(P => JSON.parse(document.getElementById('paper-' + P).textContent).sections.forEach(s => s.parts.forEach(pt =>
      pt.items.forEach(it => list.push({ tag: P + ' ' + s.key + ' ' + pt.title.slice(0, 8), q: it.q, c: it.c, a: it.a, img: !!it.img })))));
    return list.map(o => {
      const q = zk(o.q), need = [];
      if (!/^【\d+】$/.test(q) && !q.includes('★')) need.push(q);
      if (!o.img && !(o.c.length === 4 && o.c[0] === '1') && !q.includes('★')) o.c.forEach(c => need.push(zk(c)));
      return { tag: o.tag, q, ans: o.c[o.a], need: need.map(k => [k, !!ZH[k]]) };
    });
  });
  let m = 0;
  for (const it of items) {
    const lack = it.need.filter(([k, ok]) => { total++; return !ok; }).map(([k]) => k);
    m += lack.length;
    const fresh = lack.filter(k => !seen.has(k));
    fresh.forEach(k => seen.add(k));
    if (fresh.length) out.push(`# ${f.replace('.html', '')}｜${it.tag}｜${it.q}｜答：${it.ans}`, ...fresh.map(k => k + '\t'));
  }
  miss += m;
  console.log(f, '缺', m);
  await p.close();
}
await b.close();
console.log(`需要 ${total} 筆，缺 ${miss} 筆（不重複 ${seen.size}）`);
if (todo) fs.writeFileSync(todo, out.join('\n') + '\n');
process.exit(miss ? 1 : 0);
