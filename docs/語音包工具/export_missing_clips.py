# export_missing_clips.py —— 【在雲端容器跑】只把「缺的音檔」匯出成一個小 JSON
#
# 為什麼要拆成 export / merge 兩段：
#   device_commit_files（雲端 → 使用者電腦）每個檔案上限 20MB，
#   而 minna-notes.html 已經 17.9MB，遲早過不去。
#   反方向的 device_stage_files（使用者電腦 → 雲端）上限是 400MB。
#   所以：大檔只往上走，往下走的只有這個幾百 KB 的 clip 包。
#   合併由 merge_clips.py 在使用者電腦上做，HTML 從頭到尾不離開他的硬碟。
#
# 文本來源涵蓋兩種（這支是 add_missing_clips.py + add_datasay_clips.py 的聯集）：
#   A. vocab-data：各課單字的 sayText（漢字優先／sayForceKana 強制假名）＋ kana ＋ 動詞活用形
#   B. HTML 原始碼裡所有 data-say：文法例句的 🔊 按鈕等
#   只跑 A 會漏掉文法例句的音檔（2026-08-22 踩過）。
#
# 前置：VOICEVOX engine 已在 127.0.0.1:50021 跑起來；ffmpeg 可用。
# 執行：python3 export_missing_clips.py minna-notes.html new-clips.json
#
import json, re, os, sys, hashlib, base64, subprocess, tempfile, urllib.parse, urllib.request

HTML = sys.argv[1] if len(sys.argv) > 1 else 'minna-notes.html'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'new-clips.json'
VOICES = [2, 11, 13]          # 2=四国めたん(聲音A) / 11=玄野武宏(聲音B) / 13=青山龍星
VERB_SUFS = ['ます', 'ません', 'ました', 'ませんでした']
BASE = 'http://127.0.0.1:50021'
TMP = os.path.join(tempfile.gettempdir(), '_exportclip')   # Windows 上 /tmp 不存在

# 主程式裡有 data-say="'+esc(x)+'"、data-say="${q.say}" 這種還沒求值的 JS 樣板字串，
# 收進來會合成出一堆垃圾音檔（2026-08-22 實際踩到，檔案胖了 0.6MB）。不要拿掉這個過濾。
CODEY = re.compile(r"\$\{|'\+|\+'|[<>\\]|\[\^")   # [^ ：JS 裡的正規表示式 /data-say="([^"]*)"/ 會被誤抓成「(^」（2026-10-24）

STRIP = re.compile(r'[〜～~［］\[\]]')   # 跟 HTML sayText() 的 replace 一致（含波浪號 U+301C，2026-09-14）
norm = lambda t: STRIP.sub('', str(t or '')).replace('　', ' ').strip()
aid = lambda text, sp: hashlib.md5((str(sp) + '|' + text).encode()).hexdigest()[:12]

h = open(HTML, encoding='utf-8').read()

# sayForceKana 以 HTML 裡的 JS 為準 —— 以前這裡另外硬編碼一份，兩邊會漂移：
# 新加進 JS 的字（例如 1日→ついたち）這支不知道，就會拿漢字去合成，唸出來是錯的。
_m = re.search(r'sayForceKana\s*=\s*new Set\(\[(.*?)\]\)', h, re.S)
SAY_FORCE_KANA = set(re.findall(r"'([^']+)'", _m.group(1))) if _m else set()
print('sayForceKana：從 HTML 讀到 %d 個字' % len(SAY_FORCE_KANA))

_m = re.search(r'ADJ_YOKU\s*=\s*new Set\(\[(.*?)\]\)', h, re.S)
ADJ_YOKU = set(re.findall(r"'([^']+)'", _m.group(1))) if _m else {'いい', 'よい'}


def block(idv, required=True):
    m = re.search(r'<script[^>]*id="' + idv + r'"[^>]*>(.*?)</script>', h, re.S)
    if not m:
        if required:
            sys.exit('找不到 <script id="%s">' % idv)
        return None
    return json.loads(m.group(1))


# 這支同時吃兩種頁面：minna-notes（vocab-data）與 kana.html（kana-data）。
vd = block('vocab-data', required=False)
kana = block('kana-data', required=False)
gquiz = block('gquiz-data', required=False)      # 文法小考的題目（gen_grammar_quiz.py 產）
if vd is None and kana is None:
    sys.exit('這個 HTML 既沒有 vocab-data 也沒有 kana-data，不知道要合成什麼')
VV = block('vv-data')
say = VV['say']
# 音檔外置（2026-09-11）：clip 是 audio/<頁>/<id>.ogg 的獨立檔案，「有沒有」看檔案在不在。
# 資料夾名以 HTML 裡的 VV_BASE 為準，兩邊才不會漂移。
_mb = re.search(r"VV_BASE='([^']+)'", h)
if not _mb:
    sys.exit('HTML 裡找不到 VV_BASE（音檔資料夾），這頁還沒做音檔外置')
AUDIO_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(HTML)), _mb.group(1)))
audio = {f[:-4] for f in os.listdir(AUDIO_DIR) if f.endswith('.ogg')} if os.path.isdir(AUDIO_DIR) else set()
print('音檔資料夾：%s（%d 個 clip）' % (AUDIO_DIR, len(audio)))


def say_text(r):  # port 自前端 sayText()
    w = STRIP.sub('', (r.get('word') or '')).strip()
    if w and w not in SAY_FORCE_KANA:
        return w
    return re.sub(r'\s*\n\s*', '、', (r.get('kana') or '').replace('〜', '').replace('～', '').replace('~', '')).strip()


texts = set()


def add(t):
    t = norm(t)
    if t:
        texts.add(t)


# A. 單字（minna-notes）／假名與例詞（kana.html）
if vd:
    for k, rows in vd['lessons'].items():   # 第0課已於 2026-08-22 獨立成 kana.html
        for r in rows:
            add(say_text(r))
            add(r.get('kana'))
            ka = r.get('kana') or ''
            # 動詞活用形（排除長片語；pos=verb 的「りょうりをつくります」這種長動詞片語前端也有活用按鈕，要收，GOGOGO 第7課）
            if ka.endswith('ます') and 2 < len(ka) and (len(ka) <= 9 or r.get('pos') == 'verb'):
                stem = ka[:-2]
                for s in VERB_SUFS:
                    add(stem + s)
# G. 形容詞的否定形與接名詞形（第8課起）。這兩種形是前端 adjNeg()／adjAttr() 即時組出來的，
#    掃 data-say 掃不到，規則要跟 HTML 那兩支一模一樣：
#      な形容詞 → 〜じゃ ありません／〜な ＋名詞　｜　い形容詞 → 〜く ないです（いい・よい → よく ないです）
def adj_negk(ka, na):
    """跟 HTML 的 adjNeg() 一模一樣：な→じゃ ありません；い→く ないです；
       字尾是「いい（良い）」的複合詞整個變 よく（かっこいい→かっこよく ないです）。"""
    if na:
        return ka + 'じゃ ありません'
    if ka in ADJ_YOKU:
        return re.sub(r'[いよ]い$', 'よく', ka) + ' ないです'
    return ka[:-1] + 'く ないです'


ADJ_KANA = []      # [(假名, 是不是な形容詞)]，I 段也要用
if vd:
    for _k, _rows in vd['lessons'].items():
        for _r in _rows:
            _p = _r.get('pos')
            if _p not in ('adjna', 'adji'):
                continue
            _ka = (_r.get('kana') or '').strip()
            if not _ka:
                continue
            _na = _p == 'adjna'
            ADJ_KANA.append((_ka, _na))
            add(adj_negk(_ka, _na))
            if _na:
                add(_ka + 'な')

# H. 副詞分頁的程度副詞表（const ADV_ROWS）。data-say 是 '+esc(r.kana)+' 組出來的，掃 B 掃不到。
_m_adv = re.search(r'const ADV_ROWS\s*=\s*\[(.*?)\n\];', h, re.S)
if _m_adv:
    for _ka in re.findall(r"kana:'([^']+)'", _m_adv.group(1)):
        add(_ka)

# I. 形容詞小考勾選「副詞」後的組合句（前端 ajWithAdv() 即時組，掃 B 掃不到）：
#      配肯定的副詞 ＋ 形容詞 ＋ です　／　配否定的副詞 ＋ 形容詞的否定形
_m_adv = re.search(r'const ADV_ROWS\s*=\s*\[(.*?)\n\];', h, re.S)
if _m_adv and ADJ_KANA:
    _advs = [(m.group(1), m.group(2) == 'true')
             for m in re.finditer(r"kana:'([^']+)'.*?neg:(true|false)", _m_adv.group(1))]
    for _ak, _aneg in _advs:
        for _ka, _na in ADJ_KANA:
            add(_ak + ' ' + (adj_negk(_ka, _na) if _aneg else _ka + 'です'))

# E. 動詞小抽考「加入單字」的搭配句（<script id="vobj-data">，key = 動詞 word|kana，值 = [助詞, 名詞 word, 中文]）。
#    文本規則要跟 HTML 的 vbPool() 一模一樣：名詞假名（多讀音只取第一行、去〜［］）＋助詞＋空格＋動詞假名活用形。
_vobj = block('vobj-data', required=False)
if vd and _vobj:
    _nouns = {}
    for _rows in vd['lessons'].values():
        for _r in _rows:
            _nouns.setdefault(_r.get('word'), _r)
    for _key, _pairs in _vobj.items():
        _stem = _key.split('|')[1][:-2]
        for _p in _pairs:
            _nr = _nouns.get(_p[1])
            if not _nr:
                continue
            _nk = re.sub(r'[〜～~［］\[\]]', '', (_nr.get('kana') or '').split('\n')[0]).strip()
            for _s in VERB_SUFS:
                add(_nk + _p[0] + ' ' + _stem + _s)

# F. 助詞小考的整句（<script id="jquiz-data">，每題的 say 就是要唸的假名句）。
_jq = block('jquiz-data', required=False)
if _jq:
    for _q in _jq:
        if _q.get('say'):
            add(_q['say'])

# C. 朗讀套組（vv-data.reading）—— 以前這批是另一條管線（gen_full_manifest）產的，
#    這支掃不到，所以改了朗讀就會缺音檔。行首的「A:／B:」要去掉，跟前端 parseRead 一致。
for _txt in [t for v in VV.get('reading', {}).values() for t in (v if isinstance(v, list) else [v])]:
    for _ln in str(_txt).splitlines():
        _ln = _ln.strip()
        if not _ln:
            continue
        _m = re.match(r'^[ABＡＢ]\s*[:：]\s*(.*)$', _ln)
        add(_m.group(1) if _m else _ln)

# D. 執行時才產生的表格與小考（月份、日期）——「數字→時間」那頁的表格是 renderTime() 用
#    innerHTML 產的，data-say 不在靜態 HTML 裡，這支掃不到（跟朗讀當年一樣的坑）。
#    這裡的唸法必須與 HTML 裡的 monthKana()／dateKana() 一致。
_MONTH = ['いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ',
          'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ']
_D1 = ['ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか']
_TEN = ['', 'じゅう', 'にじゅう', 'さんじゅう']
_ONE = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'しち', 'はち', 'く']


def _date_kana(d):
    if d <= 10:
        return _D1[d - 1]
    if d == 14:
        return 'じゅうよっか'
    if d == 20:
        return 'はつか'
    if d == 24:
        return 'にじゅうよっか'
    return _TEN[d // 10] + (_ONE[d % 10] if d % 10 else '') + 'にち'


# 只有真的有 monthKana() 的頁面（minna-notes）才需要；kana.html／n5-vocab.html 沒有，
# 之前無條件加會讓 kana.html 多合成 45×3 個用不到的 clip（2026-09-10 Mac 首跑踩到）。
if 'monthKana(' in h:
    for _t in _MONTH + [_date_kana(d) for d in range(1, 32)] + ['なんがつ', 'なんにち']:
        add(_t)

if gquiz:
    for qs in gquiz.values():
        for q in qs:
            add(q.get('say') or q.get('jp'))
if kana:
    for r in kana:
        add(r.get('hira'))
        add(r.get('kata'))
        for f in ('hiraex', 'kataex'):     # 例詞要去掉「（中文）」
            add((r.get(f) or '').split('（')[0])

# J. 量詞頁（表格、量詞小考、年齡小練習）：都是從 COUNTER_DATA 即時組的，掃 B 掃不到（2026-11-22 查到 247 個唸法一直沒有音檔）。
#    唸法規則同 HTML 的 sayOf()：有「・」只念第一個；年齡小練習另外念「〜さいです」（ageExampleHTML）。
_m = re.search(r'const COUNTER_DATA=\[(.*?)\n\];', h, re.S)
if _m:
    for _d, _k in re.findall(r'\[\s*"([^"]+)",\s*"([^"]+)"\]', _m.group(1)):     # rows 與 q
        _k = _k.split('・')[0]
        add(_k)
        if re.fullmatch(r'\d+歳', _d):
            add(_k + 'です')
    for _lst in re.findall(r'\bk:(\[[^\]]*\])', _m.group(1)):
        for _k in json.loads(_lst):
            add(_k.split('・')[0])

# K. 時間頁的「時段（口語）」表：renderTime() 用 const PD=[[漢字,假名,中文],…] 即時組，掃 B 掃不到（2026-12-16 加 今日〜明日の朝 時查到）。
_m = re.search(r'const PD=\[(.*?)\];', h, re.S)
if _m:
    for _k in re.findall(r"\['[^']*','([^']*)','", _m.group(1)):
        add(_k)

# B. data-say
for t in re.findall(r'data-say="([^"]*)"', h):
    if not CODEY.search(t):
        add(t)

todo = [(t, v, aid(t, v)) for t in sorted(texts) for v in VOICES
        if not say.get(t, {}).get(str(v)) or say[t][str(v)] not in audio]
print('文本 %d 個；缺的 clip %d 個' % (len(texts), len(todo)))
if not todo:
    json.dump({'say': {}, 'audio': {}}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
    print('沒有缺的，已寫出空的 %s。' % OUT)
    sys.exit(0)
print('缺的文本：', sorted({t for t, _, _ in todo}))

os.makedirs(TMP, exist_ok=True)


# 引擎會把「〜は 何ですか」唸成 なにですか（正確是 なんですか）之類的。朗讀是拿顯示用的原文去合成的，
# 所以合成前先換成假名，但 clip 的 key 仍沿用原文 —— 前端是用原文去查 clip 的（2026-10-04）。
# 規則表放在 read_fix.py（mock_audio.py 也用同一份，2026-10-24）。
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from read_fix import engine_text  # noqa: E402


def synth(text, sp):
    q = urllib.parse.urlencode({'text': text, 'speaker': sp})
    query = urllib.request.urlopen(
        urllib.request.Request(f'{BASE}/audio_query?{q}', method='POST'), timeout=60).read()
    wav = urllib.request.urlopen(
        urllib.request.Request(f'{BASE}/synthesis?speaker={sp}', data=query,
                               headers={'Content-Type': 'application/json'}, method='POST'),
        timeout=180).read()
    wavf, oggf = f'{TMP}/c.wav', f'{TMP}/c.ogg'
    open(wavf, 'wb').write(wav)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wavf,
                    '-c:a', 'libopus', '-b:a', '16k', '-ac', '1', oggf], check=True)
    b = base64.b64encode(open(oggf, 'rb').read()).decode()
    if len(b) < 300 * 4 // 3:      # 完整性閾值：單一假名的 opus 可能小於 500B
        raise RuntimeError('clip too small: ' + text)
    return b


new_say, new_audio = {}, {}
for i, (t, v, cid) in enumerate(todo, 1):
    new_audio[cid] = synth(engine_text(t), v)
    new_say.setdefault(t, {})[str(v)] = cid
    if i % 10 == 0 or i == len(todo):
        print('  ...%d/%d' % (i, len(todo)))

json.dump({'say': new_say, 'audio': new_audio}, open(OUT, 'w', encoding='utf-8'),
          ensure_ascii=False)
sz = os.path.getsize(OUT) / 1e6
print('完成：%d 個 clip / %d 個文本 → %s（%.2fMB）' % (len(new_audio), len(new_say), OUT, sz))
if sz >= 19:
    print('⚠ clip 包 >=19MB，device_commit_files 會拒絕，分批匯出')
print('接下來在使用者電腦上跑：python3 merge_clips.py <minna-notes.html> %s' % OUT)
