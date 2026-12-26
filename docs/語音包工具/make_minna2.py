# make_minna2.py —— 從 minna-notes.html（初級一，第1〜12課）複製出 minna2-notes.html（初級二，第13〜25課）的空白架構
#
# 2026-12-16 使用者要求：架構照抄初級一，內容全部清空，下週開始上初級二。
# 只在「第一次建立」時用；初級二有內容之後就直接改 minna2-notes.html，不要再跑這支（會把內容蓋掉）。
#
# 對照：頁面內部的課號 n＝1〜13 → 顯示「第(n+12)課」（LES_OFF=12）；數字＝14、總學習＝15（初級一是 13、14）。
# localStorage 的課次、分頁、訪客備註、播放課次改用 jp2_ 開頭，不跟初級一互相蓋掉；語音設定、欄寬等共用。
# 音檔資料夾沿用 audio/minna/（clip id＝內容雜湊，兩頁共用不會衝突）。
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, '..', 'minna-notes.html'))
DST = os.path.normpath(os.path.join(HERE, '..', 'minna2-notes.html'))
if os.path.exists(DST) and '--force' not in sys.argv:
    sys.exit('minna2-notes.html 已經存在；要重建請加 --force（會清掉裡面的內容）')

h = open(SRC, encoding='utf-8').read()

def rep(old, new, count=1):
    global h
    n = h.count(old)
    assert n == count, (old[:60], n, count)
    h = h.replace(old, new)

# ---------- 標題 ----------
rep('<title>【語音版】大家的日本語初級一筆記</title>', '<title>【語音版】大家的日本語初級二筆記</title>')
rep('<h1>📖 大家的日本語初級一筆記</h1>', '<h1>📖 大家的日本語初級二筆記</h1>')
rep("'大家的日本語初級一筆記.html'", "'大家的日本語初級二筆記.html'", 2)

rep("var BOOK='大家的日本語';", "var BOOK='大家的日本語 初級二';")   # GA 頁面標題的書名，和初級一分開

# ---------- 課次 ----------
rep('const LESSONS=14;', 'const LESSONS=15;const LES_OFF=12;  /* 初級二：內部課號 1〜13＝第13〜25課，14＝數字，15＝總學習 */')
rep('if((workbook.lessons[14]||[]).length===0&&(workbook.lessons[13]||[]).length>0){workbook.lessons[14]=workbook.lessons[13];workbook.lessons[13]=[];}', '')
rep("if(n!==13)t+=", "if(n!==14)t+=")
rep("return n===99?'朗讀總表':(n===13?'數字':(n===14?'總學習':'第'+n+'課'));",
    "return n===99?'朗讀總表':(n===14?'數字':(n===15?'總學習':'第'+(n+LES_OFF)+'課'));")
rep("v==='第'+n+'課'", "v==='第'+(n+LES_OFF)+'課'")
rep("if(n===13)return [['num','數字']", "if(n===14)return [['num','數字']")
rep("if(n===14)return [['all','單字總表']", "if(n===15)return [['all','單字總表']")
rep("if(n<=12)out.push(['joshi','助詞'])", "if(n<=13)out.push(['joshi','助詞'])")
rep("if(n>=CONJ_FROM&&n<=12)out.push(['conj','連接詞'])", "if(n>=CONJ_FROM&&n<=13)out.push(['conj','連接詞'])")
rep("lesson===14", "lesson===15", 2)
rep("if(n===13)continue;", "if(n===14)continue;", 3)
rep("if(n===13||n===14)continue;", "if(n===14||n===15)continue;", 2)
rep("function hasReading(n){return n>=1&&n<=12&&", "function hasReading(n){return n>=1&&n<=13&&")
rep("jumpTo(14,", "jumpTo(15,", h.count("jumpTo(14,"))
rep("if(!(pl>=1&&pl<=12))pl=(lesson>=1&&lesson<=12)?lesson:1;", "if(!(pl>=1&&pl<=13))pl=(lesson>=1&&lesson<=13)?lesson:1;")
rep("const ADV_FROM=8", "const ADV_FROM=1")          # 初級二每課都有副詞分頁
rep("const JQ_FROM=7", "const JQ_FROM=1")            # 助詞小考每課都有（有題目才出）
rep("const JQ_MAXLES=12;", "const JQ_MAXLES=13;")     # 總表小考出到第25課（內部 13）
# 課次標籤：第N課 → 第(N+12)課
for a in ["'第'+les+'課'", "'第'+v.les+'課'", "'第'+avRow.les+'課'", "'第'+r.les+'課'", "'第'+aaRow.les+'課'",
          "'第'+agRow.les+'課'", "'第'+tr.dataset.les+'課'"]:
    var = a[4:-4]
    rep(a, "'第'+(+" + var + "+LES_OFF)+'課'", h.count(a))

# 字串裡面夾著的課次標籤（'<td class="vt-les">第'+v.les+'課</td>' 這種），上面的清單抓不到（2026-12-26 補）
h = re.sub(r"第'\+([A-Za-z_][\w.]*)\+'課", lambda m: "第'+(+" + m.group(1) + "+LES_OFF)+'課", h)

# ---------- localStorage：初級二自己的 ----------
rep("const AKEY='jp_vocab_active_v2',SKEY='jp_vocab_section_v2'", "const AKEY='jp2_vocab_active_v2',SKEY='jp2_vocab_section_v2'")
rep("var NKEY = 'jp_user_notes', OKEY = 'jp_user_allorder';", "var NKEY = 'jp2_user_notes', OKEY = 'jp2_user_allorder';")
rep("'jp_playlesson'", "'jp2_playlesson'", h.count("'jp_playlesson'"))

# ---------- 內容清空 ----------
m = re.search(r'(<script id="vocab-data" type="application/json">)(.*?)(</script>)', h, re.S)
d = json.loads(m.group(2))
num = d['lessons'].get('13', [])
d = {'names': {}, 'grammar': {}, 'lessons': {str(i): [] for i in range(1, 16)}, 'reading': {}, 'allorder': []}
d['lessons']['14'] = num                       # 數字頁的資料照搬
h = h[:m.start(2)] + '\n' + json.dumps(d, ensure_ascii=False, indent=2) + '\n' + h[m.end(2):]

def empty_script(sid, val):
    global h
    m = re.search(r'(<script id="%s" type="application/json">)(.*?)(</script>)' % sid, h, re.S)
    assert m, sid
    h = h[:m.start(2)] + val + h[m.end(2):]
empty_script('jquiz-data', '[]')
empty_script('gquiz-data', '{}')
# 朗讀套組存在 vv-data.reading，初級一的要清掉，不然第14〜25課會顯示初級一的朗讀（2026-12-26 發現）
m = re.search(r'(<script id="vv-data" type="application/json">)(.*?)(</script>)', h, re.S)
_vv = json.loads(m.group(2)); _vv['reading'] = {}
h = h[:m.start(2)] + json.dumps(_vv, ensure_ascii=False) + h[m.end(2):]

def empty_obj(name):
    global h
    i = h.index(name) + len(name)
    assert h[i] == '{'
    depth, j, q = 0, i, None
    while True:                                  # 找到對應的 }（跳過字串與樣板字串）
        c = h[j]
        if q:
            if c == '\\': j += 2; continue
            if c == q: q = None
        elif c in '\'"`': q = c
        elif c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0: break
        j += 1
    h = h[:i] + '{}' + h[j + 1:]
empty_obj('const GRAMMAR_DEFAULT=')
empty_obj('const QUIZ_GRAMMAR=')

def empty_rows(name):
    global h
    i = h.index(name); e = h.index('`;', i)
    body = re.sub(r'<tr data-jo="[^"]*" data-les="\d+">[\s\S]*?</tr>', '', h[i:e])
    h = h[:i] + body + h[e:]
empty_rows('const JOSHI_ALL=`')
empty_rows('const CONJ_ALL=`')
rep('課次依《大家的日本語》目次；第 13 課以後在初級 II，第 26 課以後是 N4。', '課次依《大家的日本語》目次：初級二是第 13〜25 課。')

fd = os.open(DST, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
os.write(fd, h.encode('utf-8')); os.fsync(fd); os.close(fd)
print('完成：%s（%.2fMB）' % (DST, os.path.getsize(DST) / 1e6))
