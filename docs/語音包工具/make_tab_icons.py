# make_tab_icons.py —— 產生頁籤貼圖與網站小圖示（原創角色「狸ちゃん」，2026-12-11）
#
# 圓滾滾、愛睡覺的小狸貓：深色眼罩、奶油色肚子、深棕色手腳。14 張，每張一個動作，
# 兩本筆記（大家的日本語、GOGOGO）照順序共用；favicon 用第 10 張（驚訝）。
#
# 輸出：docs/img/tab/tanuki/01〜14.svg（原始檔）、01〜14.png（128px）、favicon.png（64px）
# 2026-12-11 使用者決定網站先不放任何圖：這套只留在 repo 備用，頁面沒有引用。
# 用法：python3 make_tab_icons.py   （PNG 用 Playwright 轉，要先有 node_modules）
import os, subprocess, json

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'img', 'tab', 'tanuki'))
FAV = os.path.join(OUT, 'favicon.png')

FUR, LINE, MASK, CREAM, LIMB, CHEEK = '#B08A62', '#4A3524', '#5B412C', '#F3E6CF', '#5B412C', '#F2A0A0'
FONT = "font-family='Hiragino Maru Gothic ProN, Hiragino Sans, sans-serif' font-weight='900'"


def eyes(kind):
    if kind == 'sleep':   # 閉眼笑 ^^
        return (f"<path d='M35,42 q5,-4 10,0' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                f"<path d='M55,42 q5,-4 10,0' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>")
    if kind == 'calm':    # 閉眼（睡）
        return (f"<path d='M35,41 q5,4 10,0' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                f"<path d='M55,41 q5,4 10,0' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>")
    if kind == 'open':
        return ("<circle cx='40' cy='41' r='3.2' fill='#fff'/><circle cx='40.6' cy='41.4' r='1.6' fill='#1d130b'/>"
                "<circle cx='60' cy='41' r='3.2' fill='#fff'/><circle cx='60.6' cy='41.4' r='1.6' fill='#1d130b'/>")
    if kind == 'wide':
        return ("<circle cx='40' cy='41' r='4.6' fill='#fff'/><circle cx='40' cy='41' r='1.9' fill='#1d130b'/>"
                "<circle cx='60' cy='41' r='4.6' fill='#fff'/><circle cx='60' cy='41' r='1.9' fill='#1d130b'/>")
    if kind == 'flat':    # 半睜（無聊）
        return (f"<line x1='35' y1='42' x2='45' y2='42' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                f"<line x1='55' y1='42' x2='65' y2='42' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>")
    if kind == 'angry':
        return (f"<line x1='35' y1='37' x2='45' y2='40' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                f"<line x1='65' y1='37' x2='55' y2='40' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                "<circle cx='41' cy='43.5' r='1.8' fill='#fff'/><circle cx='59' cy='43.5' r='1.8' fill='#fff'/>")
    if kind == 'sad':
        return (f"<path d='M35,40 q5,4 10,2' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>"
                f"<path d='M65,40 q-5,4 -10,2' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round'/>")
    if kind == 'xx':      # >< 用力
        return (f"<path d='M36,38 l7,3.5 l-7,3.5' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/>"
                f"<path d='M64,38 l-7,3.5 l7,3.5' fill='none' stroke='{CREAM}' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/>")
    return ''


def mouth(kind):
    m = {
        'smile': f"<path d='M46,52 q4,4 8,0' fill='none' stroke='{LINE}' stroke-width='2' stroke-linecap='round'/>",
        'open': "<path d='M45.5,51.5 q4.5,7 9,0 z' fill='#8a2f2f' stroke='#4A3524' stroke-width='1.5' stroke-linejoin='round'/>",
        'o': "<ellipse cx='50' cy='53.5' rx='2.6' ry='3.2' fill='#8a2f2f' stroke='#4A3524' stroke-width='1.3'/>",
        'flat': f"<line x1='46.5' y1='53' x2='53.5' y2='53' stroke='{LINE}' stroke-width='2' stroke-linecap='round'/>",
        'frown': f"<path d='M46,55 q4,-4 8,0' fill='none' stroke='{LINE}' stroke-width='2' stroke-linecap='round'/>",
        'wavy': f"<path d='M45,53.5 q1.7,-2 3.4,0 q1.7,2 3.4,0 q1.7,-2 3.4,0' fill='none' stroke='{LINE}' stroke-width='1.8' stroke-linecap='round'/>",
        'drool': (f"<path d='M46,52 q4,4 8,0' fill='none' stroke='{LINE}' stroke-width='2' stroke-linecap='round'/>"
                  "<path d='M53,54 q1.5,4 0,6 q-1.5,-2 0,-6' fill='#9fd3f2' stroke='#4a87b0' stroke-width='0.8'/>"),
    }
    return m.get(kind, '')


def limb(cx, cy, rx, ry, rot):
    return f"<ellipse cx='{cx}' cy='{cy}' rx='{rx}' ry='{ry}' transform='rotate({rot} {cx} {cy})' fill='{LIMB}' stroke='{LINE}' stroke-width='2'/>"


def arms(kind):
    if kind == 'down':
        return limb(25, 68, 6, 10, 18) + limb(75, 68, 6, 10, -18)
    if kind == 'up_right':
        return limb(25, 68, 6, 10, 18) + limb(80, 42, 6, 11, 28)
    if kind == 'both_up':
        return limb(20, 44, 6, 11, -30) + limb(80, 44, 6, 11, 30)
    if kind == 'cheeks':
        return limb(27, 50, 6.5, 8, 10) + limb(73, 50, 6.5, 8, -10)
    if kind == 'point':
        return limb(25, 68, 6, 10, 18) + limb(80, 52, 5.5, 12, 60)
    if kind == 'hold':
        return limb(38, 66, 6.5, 7.5, 30) + limb(62, 66, 6.5, 7.5, -30)
    if kind == 'hips':
        return limb(23, 63, 6, 10, -25) + limb(77, 63, 6, 10, 25)
    if kind == 'flat':
        return limb(13, 80, 5, 11, 75) + limb(87, 80, 5, 11, -75)
    return ''


def bear(eye, mth, arm, extra_back='', extra_front='', squash=False, cheeks=True, glum=False):
    if squash:   # 攤平（べたー）
        body = (f"<ellipse cx='50' cy='80' rx='40' ry='15' fill='{FUR}' stroke='{LINE}' stroke-width='2.5'/>"
                f"<ellipse cx='50' cy='83' rx='22' ry='9' fill='{CREAM}'/>")
        dy = 18
    else:
        body = (f"<ellipse cx='32' cy='90' rx='9' ry='5.5' fill='{LIMB}' stroke='{LINE}' stroke-width='2'/>"
                f"<ellipse cx='68' cy='90' rx='9' ry='5.5' fill='{LIMB}' stroke='{LINE}' stroke-width='2'/>"
                f"<ellipse cx='50' cy='68' rx='29' ry='24' fill='{FUR}' stroke='{LINE}' stroke-width='2.5'/>"
                f"<ellipse cx='50' cy='73' rx='17' ry='14' fill='{CREAM}'/>")
        dy = 0
    head = (f"<g transform='translate(0,{dy})'>"
            f"<circle cx='31' cy='23' r='7.5' fill='{MASK}' stroke='{LINE}' stroke-width='2'/>"
            f"<circle cx='69' cy='23' r='7.5' fill='{MASK}' stroke='{LINE}' stroke-width='2'/>"
            f"<ellipse cx='50' cy='41' rx='25' ry='21' fill='{FUR}' stroke='{LINE}' stroke-width='2.5'/>"
            f"<ellipse cx='40' cy='42' rx='8.5' ry='6.5' fill='{MASK}'/>"
            f"<ellipse cx='60' cy='42' rx='8.5' ry='6.5' fill='{MASK}'/>"
            f"<ellipse cx='50' cy='50' rx='9.5' ry='7' fill='{CREAM}'/>"
            f"<ellipse cx='50' cy='46.5' rx='3.2' ry='2.3' fill='#2b1d12'/>"
            + (f"<ellipse cx='30' cy='50' rx='4' ry='2.6' fill='{CHEEK}' opacity='.75'/>"
               f"<ellipse cx='70' cy='50' rx='4' ry='2.6' fill='{CHEEK}' opacity='.75'/>" if cheeks else '')
            + (f"<g stroke='#6d6d8a' stroke-width='1.4' opacity='.8'><line x1='34' y1='24' x2='34' y2='33'/><line x1='39' y1='22' x2='39' y2='32'/><line x1='44' y1='21' x2='44' y2='31'/></g>" if glum else '')
            + eyes(eye) + mouth(mth) + "</g>")
    return extra_back + body + (arms(arm) if not squash else arms('flat')) + head + extra_front


def text(x, y, s, size, fill, rot=0, stroke='#fff'):
    return (f"<text x='{x}' y='{y}' font-size='{size}' {FONT} fill='{fill}' stroke='{stroke}' stroke-width='3' "
            f"paint-order='stroke' text-anchor='middle' transform='rotate({rot} {x} {y})'>{s}</text>")


NOTE = lambda x, y, c: f"<text x='{x}' y='{y}' font-size='16' fill='{c}' font-weight='700'>♪</text>"
SPARK = lambda x, y, r: (f"<path d='M{x},{y-r} L{x+r*0.3},{y-r*0.3} L{x+r},{y} L{x+r*0.3},{y+r*0.3} L{x},{y+r} "
                         f"L{x-r*0.3},{y+r*0.3} L{x-r},{y} L{x-r*0.3},{y-r*0.3} Z' fill='#FFC93C' stroke='#C98A00' stroke-width='0.8'/>")

ICONS = [
    # 01 OK
    bear('sleep', 'open', 'up_right', extra_front=text(19, 22, 'OK', 20, '#E8583D', -12)),
    # 02 跳舞
    f"<g transform='rotate(-8 50 60)'>" + bear('sleep', 'smile', 'both_up') + "</g>"
    + NOTE(4, 30, '#E8583D') + NOTE(82, 22, '#3C8DDE') + NOTE(86, 62, '#4CAF50'),
    # 03 がんばる（頭巾＋握拳）
    bear('xx', 'open', 'up_right',
         extra_front=("<rect x='27' y='27' width='46' height='6' rx='3' fill='#fff' stroke='#4A3524' stroke-width='1.5'/>"
                      "<circle cx='50' cy='30' r='3.2' fill='#E8583D'/>"
                      "<path d='M27,30 l-9,-4 l1,8 z' fill='#fff' stroke='#4A3524' stroke-width='1.3' stroke-linejoin='round'/>")),
    # 04 伸懶腰
    bear('calm', 'o', 'both_up', extra_front=text(85, 16, 'ふぁ', 13, '#7a6a9a', 10)),
    # 05 下雨天
    "<g transform='translate(0,6)'>" + bear('sad', 'frown', 'down', cheeks=False) + "</g>"
    + ("<g fill='#c7cfd9' stroke='#7d8899' stroke-width='1.5'><ellipse cx='33' cy='9' rx='13' ry='7'/><ellipse cx='50' cy='6' rx='14' ry='8'/>"
       "<ellipse cx='67' cy='9' rx='13' ry='7'/></g><g stroke='#4a87b0' stroke-width='2' stroke-linecap='round'>"
       "<line x1='22' y1='20' x2='20' y2='26'/><line x1='80' y1='20' x2='78' y2='26'/><line x1='12' y1='32' x2='10' y2='38'/><line x1='90' y1='32' x2='88' y2='38'/></g>"),
    # 06 想吃的
    bear('sleep', 'drool', 'down',
         extra_front=("<circle cx='80' cy='17' r='14' fill='#fff' stroke='#4A3524' stroke-width='1.5'/>"
                      "<circle cx='68' cy='33' r='2.6' fill='#fff' stroke='#4A3524' stroke-width='1.2'/>"
                      "<line x1='80' y1='6' x2='80' y2='29' stroke='#9a6b3a' stroke-width='1.8'/>"
                      "<circle cx='80' cy='10' r='4' fill='#F7A8C0'/><circle cx='80' cy='17.5' r='4' fill='#fff' stroke='#ddd'/>"
                      "<circle cx='80' cy='25' r='4' fill='#8BC34A'/>")),
    # 07 好閒（頭上一片葉子）
    bear('flat', 'flat', 'down',
         extra_front=("<path d='M50,20 q-12,-12 2,-16 q6,8 -2,16 z' fill='#6DBE45' stroke='#3c7a1e' stroke-width='1.5'/>"
                      + text(84, 30, '…', 18, '#4A3524'))),
    # 08 攤平
    bear('calm', 'smile', 'flat', squash=True, extra_front=text(72, 22, 'べたー', 14, '#3C8DDE', 0)),
    # 09 就是這個！
    bear('open', 'open', 'point', extra_front=SPARK(88, 22, 8) + SPARK(74, 10, 5)),
    # 10 驚訝 !!?（favicon）
    bear('wide', 'o', 'cheeks', extra_front=text(84, 22, '!!?', 18, '#E8583D', 8)),
    # 11 ???
    f"<g transform='rotate(10 50 60)'>" + bear('open', 'wavy', 'down') + "</g>"
    + text(14, 24, '?', 18, '#3C8DDE', -15) + text(86, 18, '?', 22, '#3C8DDE', 12) + text(50, 11, '?', 14, '#3C8DDE'),
    # 12 生氣 噗噗
    bear('angry', 'frown', 'hips',
         extra_front=("<g fill='#fff' stroke='#9aa' stroke-width='1.2'><circle cx='10' cy='40' r='5'/><circle cx='5' cy='33' r='3.5'/>"
                      "<circle cx='90' cy='40' r='5'/><circle cx='95' cy='33' r='3.5'/></g>"
                      "<path d='M74,16 l4,4 M78,16 l-4,4 M76,13 v10 M71,18 h10' stroke='#E8583D' stroke-width='2' stroke-linecap='round'/>")),
    # 13 對不起
    bear('sad', 'smile', 'hold',
         extra_front=("<path d='M73,26 q4,6 0,9 q-4,-3 0,-9 z' fill='#9fd3f2' stroke='#4a87b0' stroke-width='1'/>"
                      + text(50, 12, 'ごめん', 12, '#E8583D'))),
    # 14 聚光燈下 沮喪
    "<rect x='2' y='2' width='96' height='96' rx='14' fill='#2f3447'/>"
    "<path d='M38,2 L62,2 L94,98 L6,98 Z' fill='#FFF3B0' opacity='.55'/>"
    "<g transform='translate(15,22) scale(.7)'>" + bear('sad', 'frown', 'down', cheeks=False, glum=True) + "</g>",
]


def main():
    os.makedirs(OUT, exist_ok=True)
    files = []
    for i, body in enumerate(ICONS, 1):
        svg = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' width='128' height='128'>{body}</svg>"
        p = os.path.join(OUT, '%02d.svg' % i)
        open(p, 'w', encoding='utf-8').write(svg)
        files.append(p)
    # SVG → PNG（Playwright；文字要用系統的日文字型，所以頁面用的是 PNG）
    js = """
import { chromium } from '%s';
import fs from 'fs';
const files = %s, fav = %s;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 200, height: 200 } });
for (const f of files) {
  await p.setContent('<html><body style="margin:0;background:transparent">' + fs.readFileSync(f, 'utf8') + '</body></html>');
  await (await p.$('svg')).screenshot({ path: f.replace(/\\.svg$/, '.png'), omitBackground: true });
}
await p.setContent('<html><body style="margin:0;background:transparent">' + fs.readFileSync(files[9], 'utf8').replace("width='128' height='128'", "width='64' height='64'") + '</body></html>');
await (await p.$('svg')).screenshot({ path: fav, omitBackground: true });
await b.close();
""" % (os.path.join(HERE, 'node_modules', 'playwright', 'index.mjs'), json.dumps(files), json.dumps(FAV))
    tmp = os.path.join(HERE, '_icons_tmp.mjs')
    open(tmp, 'w', encoding='utf-8').write(js)
    try:
        subprocess.run(['node', tmp], check=True)
    finally:
        os.remove(tmp)
    print('完成：%d 張 → %s；favicon → %s' % (len(files), OUT, FAV))


if __name__ == '__main__':
    main()
