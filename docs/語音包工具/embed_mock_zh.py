# -*- coding: utf-8 -*-
"""把 mock_zh.tsv（模擬考詳解用的中文翻譯：題目一句、選項一個）嵌進三個模擬考頁面的 <script id="zh-data">。
   2026-12-01：使用者看詳解時要有題目和選項的中文。
   mock_zh.tsv 一行一筆：日文<TAB>中文；# 開頭是註解。日文 key 是頁面 zk() 正規化後的樣子
   （拿掉 HTML、空格壓成一個、填空格寫成（＿＿）、★）。三個考試共用同一份，同一個日文只寫一次。
   改了題目之後跑 node mock_zh_check.mjs 看缺哪些翻譯（--todo 檔名 會把缺的列成待填清單）。
   執行：python3 embed_mock_zh.py"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, '..'))
PAGES = ['n5-mock-full.html', 'n5-mock-easy.html', 'n4-mock-easy.html']

zh, dup = {}, []
for no, ln in enumerate(open(os.path.join(HERE, 'mock_zh.tsv'), encoding='utf-8'), 1):
    ln = ln.rstrip('\n')
    if not ln.strip() or ln.startswith('#'):
        continue
    ja, sep, t = ln.partition('\t')
    assert sep and ja.strip() and t.strip(), '第 %d 行格式不對：%r' % (no, ln)
    ja, t = ja.strip(), t.strip()
    if ja in zh and zh[ja] != t:
        dup.append('%d %s：%s ／ %s' % (no, ja, zh[ja], t))
    zh.setdefault(ja, t)
if dup:
    print('同一個日文寫了兩種翻譯（用第一個）：\n  ' + '\n  '.join(dup))

blob = json.dumps(zh, ensure_ascii=False, sort_keys=True).replace('<', '\\u003c')
for f in PAGES:
    p = os.path.join(DOCS, f)
    h = open(p, encoding='utf-8').read()
    tag = '<script id="zh-data" type="application/json">'
    if tag in h:
        a = h.index(tag) + len(tag)
        h = h[:a] + blob + h[h.index('</script>', a):]
    else:   # 第一次：放在主程式（有 var ZH 的那個 <script>）前面
        i = h.rindex('<script>', 0, h.index('var ZH = {}'))
        h = h[:i] + tag + blob + '</script>\n' + h[i:]
    open(p, 'w', encoding='utf-8').write(h)
print('嵌入 %d 筆翻譯 → %s' % (len(zh), '、'.join(PAGES)))
