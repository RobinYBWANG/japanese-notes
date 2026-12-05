# mock_audio.py —— 補齊 n5-mock-easy.html 聽解題缺的 VOICEVOX 音檔（本機一步跑完）
#
# 用法：python3 mock_audio.py [html] [--prune]   # 預設 n5-mock-easy.html；引擎沒開會自動叫 本機補音檔.py --engine-only
#
# 這頁的音檔跟 minna-notes / kana 的管線分開：
#   - key 是「角色|文本」，角色 F/M/N 對應 speaker 2/11/13（從既有 clip id 反推，2026-09-11）
#   - readChoices 的題目：號碼「N|1ばん。」與選項「N|選項」分開兩段（選項會洗牌，整句合成會對不上；2026-09-12 修）
#   - --prune：把 say/audio 裡不再需要的 clip 刪掉（改文本或改規則後用）
#   - clip id = md5("speaker|文本") 前 12 碼、opus 16k mono，與 export_missing_clips.py 相同
# 冪等：缺 0 個就原地結束，HTML 一個字元都不動。只動 `var VV = {...};` 那一行。
import base64, hashlib, json, os, re, subprocess, sys, tempfile, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
_args = [a for a in sys.argv[1:] if not a.startswith('--')]   # 可以指定別頁（N4 簡易版：../n4-mock-easy.html）
HTML = os.path.abspath(_args[0]) if _args else os.path.normpath(os.path.join(HERE, '..', 'n5-mock-easy.html'))
BASE = 'http://127.0.0.1:50021'
SPEAKER = {'F': 8, 'M': 11, 'N': 13}   # 春日部つむぎ／玄野武宏／青山龍星（F 2026-12-05 由四国めたん(2) 改：めたん唸句首「ええ」像氣音）

os.environ['PYTHONIOENCODING'] = 'utf-8'
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

h = open(HTML, encoding='utf-8').read()

# BANK 是 JS 物件字面值（題目裡有 HTML），交給 node 求值再轉 JSON
m = re.search(r'\nvar BANK = (\[[\s\S]*?\n\]);', h)
assert m, '找不到 var BANK'
# stdin 一定要先 setEncoding：分塊讀 Buffer 再拼字串，多位元組的日文字切在塊邊界會變亂碼（2026-09-11 踩到）
NODE_EVAL = ('const vm=require("vm");let s="";process.stdin.setEncoding("utf8");'
             'process.stdin.on("data",d=>s+=d)'
             '.on("end",()=>{console.log(JSON.stringify(vm.runInNewContext(s)))})')
bank = json.loads(subprocess.run(['node', '-e', NODE_EVAL], input=m.group(1),
                                 capture_output=True, text=True, check=True).stdout)

# 與前端 audioLines() 同步：課題理解／ポイント理解（問題1・2）由旁白在對話前後各唸一次題目；
# readChoices 的題目：號碼一段、選項一段
need = []
for q in bank:
    if not q.get('audio'):
        continue
    if re.match(r'問題[12]　', q['type']):
        need.append(('N', q['q']))
    for line in q['audio']:
        need.append((line['r'], line['t']))
    if q.get('readChoices'):
        for j, c in enumerate(q['c']):
            need.append(('N', '%dばん。' % (j + 1)))
            need.append(('N', c))
need = list(dict.fromkeys(need))
need_set = set(need)

mvv = re.search(r'^var VV = (\{.*\});$', h, re.M)
assert mvv, '找不到 var VV'
VV = json.loads(mvv.group(1))
def CID(r, t):
    return hashlib.md5(('%d|%s' % (SPEAKER[r], t)).encode('utf-8')).hexdigest()[:12]


# 換了 SPEAKER（例：女生聲音）時 id 會變：存的 id 和現在算出來的不一樣也算缺，才會重產（2026-12-05）
missing = [(r, t) for r, t in need if VV['say'].get(r + '|' + t) != CID(r, t)]
orphan = [k for k in VV['say'] if tuple(k.split('|', 1)) not in need_set]
PRUNE = '--prune' in sys.argv
print('文本 %d 個；缺 %d 個；多餘 %d 個%s' % (len(need), len(missing), len(orphan), '（--prune 刪掉）' if PRUNE else '（不動，要刪加 --prune）'))
if PRUNE and orphan:
    for k in orphan:
        del VV['say'][k]
    _used = set(VV['say'].values())
    VV['audio'] = {i: a for i, a in VV['audio'].items() if i in _used}
if not missing and not (PRUNE and orphan):
    print('沒有缺的，HTML 一個字元都沒動。')
    sys.exit(0)


def engine_alive():
    try:
        urllib.request.urlopen(BASE + '/version', timeout=2)
        return True
    except Exception:
        return False


if missing and not engine_alive():
    subprocess.run([sys.executable, os.path.join(HERE, '本機補音檔.py'), '--engine-only'], check=True)

TMP = tempfile.mkdtemp()
sys.path.insert(0, HERE)
from read_fix import engine_text  # noqa: E402  讀音修正（跟 export_missing_clips.py 共用，2026-10-24）


def synth(text, sp):
    q = urllib.parse.urlencode({'text': text, 'speaker': sp})
    query = urllib.request.urlopen(
        urllib.request.Request('%s/audio_query?%s' % (BASE, q), method='POST'), timeout=60).read()
    wav = urllib.request.urlopen(
        urllib.request.Request('%s/synthesis?speaker=%d' % (BASE, sp), data=query,
                               headers={'Content-Type': 'application/json'}, method='POST'),
        timeout=180).read()
    wavf, oggf = os.path.join(TMP, 'c.wav'), os.path.join(TMP, 'c.ogg')
    open(wavf, 'wb').write(wav)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wavf,
                    '-c:a', 'libopus', '-b:a', '16k', '-ac', '1', oggf], check=True)
    b = base64.b64encode(open(oggf, 'rb').read()).decode()
    if len(b) < 300 * 4 // 3:
        raise RuntimeError('clip too small: ' + text)
    return b


for i, (r, t) in enumerate(missing, 1):
    sp = SPEAKER[r]
    cid = hashlib.md5(('%d|%s' % (sp, t)).encode('utf-8')).hexdigest()[:12]
    VV['audio'][cid] = synth(engine_text(t), sp)
    VV['say'][r + '|' + t] = cid
    if i % 10 == 0 or i == len(missing):
        print('  ...%d/%d' % (i, len(missing)))
if PRUNE:   # 換聲音後舊的 clip 沒人指到了
    _used = set(VV['say'].values())
    VV['audio'] = {i: a for i, a in VV['audio'].items() if i in _used}

out = h[:mvv.start(1)] + json.dumps(VV, ensure_ascii=False) + h[mvv.end(1):]
fd = os.open(HTML, os.O_WRONLY | os.O_TRUNC)
os.write(fd, out.encode('utf-8'))
os.fsync(fd)
os.close(fd)

# 重讀驗證：每個需要的 key 都有、指到的 clip 都在、檔案結尾沒壞
h2 = open(HTML, encoding='utf-8').read()
VV2 = json.loads(re.search(r'^var VV = (\{.*\});$', h2, re.M).group(1))
still = [(r, t) for r, t in need
         if (r + '|' + t) not in VV2['say'] or VV2['say'][r + '|' + t] not in VV2['audio']]
assert not still, '合併後仍缺 %d 個' % len(still)
assert h2.rstrip().endswith('</html>'), '檔案結尾不對'
print('完成：新增 %d 個 clip；say %d / audio %d；%s 現在 %.2fMB' % (
    len(missing), len(VV2['say']), len(VV2['audio']), os.path.basename(HTML), os.path.getsize(HTML) / 1e6))
print('驗證：node test_mock.mjs')
