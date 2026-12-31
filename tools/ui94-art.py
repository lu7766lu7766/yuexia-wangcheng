#!/usr/bin/env python3
"""v94 介面圖：哥德石雕＋金屬的九宮格框、按鈕、標題牌、分隔線、徽章、選單圖示、無接縫石牆。
   全部自己畫的 SVG，打包成 assets/hd94/ui/art.css 一個檔（CSS 變數 --art-名字）。重跑結果相同（亂數固定）。
   為什麼不是一張圖一個檔：離線預抓多幾十個請求，弱網時會把進房要用的圖卡在後面。
   上線後要改圖，請換新路徑（例如 assets/hd95/），不要覆蓋。"""
import math, os, random
from urllib.parse import quote

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'hd94', 'ui')
os.makedirs(OUT, exist_ok=True)
ART = {}


def write(name, w, h, body, defs=''):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
           + (f'<defs>{defs}</defs>' if defs else '') + body + '</svg>')
    ART[name] = 'data:image/svg+xml,' + quote(svg.replace('"', "'"), safe=" =:/'-._,;()")


def grad(gid, stops, x1=0, y1=0, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{gid}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def pts(p):
    return ' '.join(f'{x:g},{y:g}' for x, y in p)


def poly(p, fill, extra=''):
    return f'<polygon points="{pts(p)}" fill="{fill}" {extra}/>'


def mirror4(body, size):
    """左上角的圖樣複製到四個角。"""
    return (f'<g>{body}</g>'
            f'<g transform="translate({size} 0) scale(-1 1)">{body}</g>'
            f'<g transform="translate(0 {size}) scale(1 -1)">{body}</g>'
            f'<g transform="translate({size} {size}) scale(-1 -1)">{body}</g>')


# ---------- 面板框 ----------
def frame(name, size, sl, band, corner, ticks):
    """band＝金屬邊寬；corner＝角花邊長；中間挖空（背景由 CSS 畫）。"""
    s, b = size, band
    defs = (grad('t', [(0, '#f6e3a6'), (.35, '#b8933f'), (1, '#5b4318')])
            + grad('bt', [(0, '#4a3612'), (.55, '#8b6c2a'), (1, '#c9a857')])
            + grad('l', [(0, '#e6cd86'), (.4, '#a8843a'), (1, '#57401a')], 0, 0, 1, 0)
            + grad('r', [(0, '#4a3612'), (.6, '#8b6c2a'), (1, '#c2a150')], 0, 0, 1, 0)
            + grad('boss', [(0, '#f8e7b0'), (.45, '#a6813a'), (1, '#3f2e10')], 0, 0, 1, 1)
            + grad('gem', [(0, '#ffffff'), (.5, '#9fb4e8'), (1, '#24305e')], 0, 0, 1, 1))
    o = 2  # 最外圈黑邊
    body = (poly([(o, o), (s - o, o), (s - o - b, o + b), (o + b, o + b)], 'url(#t)')
            + poly([(o, s - o), (s - o, s - o), (s - o - b, s - o - b), (o + b, s - o - b)], 'url(#bt)')
            + poly([(o, o), (o + b, o + b), (o + b, s - o - b), (o, s - o)], 'url(#l)')
            + poly([(s - o, o), (s - o - b, o + b), (s - o - b, s - o - b), (s - o, s - o)], 'url(#r)')
            + f'<rect x="1" y="1" width="{s-2}" height="{s-2}" fill="none" stroke="#05060d" stroke-width="2"/>')
    # 金屬邊裡的刻紋（會跟著 round 重複）
    mid = o + b / 2
    for x in ticks:
        d = b * .3
        for cx, cy in ((x, mid), (x, s - mid), (mid, x), (s - mid, x)):
            body += poly([(cx - d * 1.3, cy), (cx, cy - d), (cx + d * 1.3, cy), (cx, cy + d)], '#2b1f08', 'opacity=".75"')
            body += poly([(cx - d * .6, cy), (cx, cy - d * .5), (cx + d * .6, cy), (cx, cy + d * .5)], '#f6e3a6', 'opacity=".7"')
    # 內側：深溝、細金線、漸弱的內陰影
    i = o + b
    body += f'<rect x="{i+1.5}" y="{i+1.5}" width="{s-2*i-3}" height="{s-2*i-3}" fill="none" stroke="#070916" stroke-width="3"/>'
    body += f'<rect x="{i+4}" y="{i+4}" width="{s-2*i-8}" height="{s-2*i-8}" fill="none" stroke="#c6a65a" stroke-width="1.6" opacity=".8"/>'
    for k, a in enumerate((.42, .24, .11)):
        g = i + 7 + k * 3
        if g < sl - 1:
            body += f'<rect x="{g}" y="{g}" width="{s-2*g}" height="{s-2*g}" fill="none" stroke="#000" stroke-width="3" opacity="{a}"/>'
    # 角花：方形石雕座＋尖拱花窗線＋鉚釘
    c = corner
    plate = [(1, 1), (c, 1), (c, c * .42), (c * .74, c * .5), (c * .5, c * .74), (c * .42, c), (1, c)]
    cor = poly(plate, 'url(#boss)', 'stroke="#100a02" stroke-width="1.6"')
    cor += poly([(x * .78 + 2.4, y * .78 + 2.4) for x, y in plate], '#141a3c', 'stroke="#e9d08a" stroke-width="1.2"')
    q = c * .62
    cor += (f'<path d="M{c*.14} {q} Q{c*.14} {c*.14} {q} {c*.14} M{c*.26} {q*.92} Q{c*.28} {c*.28} {q*.92} {c*.26}" '
            f'fill="none" stroke="#e9d08a" stroke-width="1.3" opacity=".85"/>')
    g = c * .34
    cor += poly([(g, g - c * .13), (g + c * .13, g), (g, g + c * .13), (g - c * .13, g)], 'url(#gem)', 'stroke="#0a0d22" stroke-width="1"')
    for rx, ry in ((c * .84, c * .17), (c * .17, c * .84)):
        cor += f'<circle cx="{rx}" cy="{ry}" r="{c*.065}" fill="#f6e3a6" stroke="#2b1f08" stroke-width="1"/>'
    # 角花外再伸出一小段細尖飾
    cor += poly([(c, 2 + b * .2), (c + c * .3, 2 + b * .5), (c, 2 + b * .8)], '#e9d08a', 'opacity=".9"')
    cor += poly([(2 + b * .2, c), (2 + b * .5, c + c * .3), (2 + b * .8, c)], '#e9d08a', 'opacity=".9"')
    write(name, s, s, body + mirror4(cor, s), defs)


frame('frame-panel', 144, 48, 11, 36, [60, 72, 84])
frame('frame-card', 96, 32, 7, 22, [48])


# ---------- 按鈕（九宮格，中間有填色） ----------
def button(name, rim, face, line, shade, glint, nick, pressed=False):
    s, c = 64, 9
    out = [(c, 1), (s - c, 1), (s - 1, c), (s - 1, s - c), (s - c, s - 1), (c, s - 1), (1, s - c), (1, c)]

    def inset(d):
        k = c - d * .45
        return [(d + k, d), (s - d - k, d), (s - d, d + k), (s - d, s - d - k), (s - d - k, s - d), (d + k, s - d), (d, s - d - k), (d, d + k)]

    defs = grad('rim', rim) + grad('face', face)
    body = poly(out, '#05060d')
    body += poly(inset(2), 'url(#rim)')
    body += poly(inset(5), '#0a0c1e')
    body += poly(inset(6.4), 'url(#face)')
    body += f'<polygon points="{pts(inset(8.6))}" fill="none" stroke="{line}" stroke-width="1" opacity=".75"/>'
    if pressed:  # 凹下去：上緣有陰影
        body += f'<rect x="12" y="7" width="40" height="6" fill="#000" opacity=".45"/>'
    else:
        body += f'<rect x="12" y="7" width="40" height="2" fill="{glint}" opacity=".55"/>'
        body += f'<rect x="12" y="{s-12}" width="40" height="5" fill="{shade}" opacity=".45"/>'
    n = f'<path d="M5 15 L5 10 L10 5 L15 5 L9 9 Z" fill="{nick}"/><circle cx="12" cy="12" r="1.7" fill="{nick}"/>'
    write(name, s, s, body + mirror4(n, s), defs)


button('btn', [(0, '#c9ab62'), (.5, '#7d6230'), (1, '#3d2e12')], [(0, '#2d3a78'), (.5, '#1d2654'), (1, '#10163a')], '#5a6ab0', '#000', '#b9c6ff', '#cdb26a')
button('btn-hover', [(0, '#fff0b8'), (.5, '#d3ac4c'), (1, '#7a5c20')], [(0, '#40529c'), (.5, '#2a3774'), (1, '#171f4e')], '#8fa4ee', '#000', '#e2e9ff', '#ffe8a4')
button('btn-down', [(0, '#5a451a'), (.5, '#8b6c2a'), (1, '#c9a857')], [(0, '#0c1130'), (.6, '#161e46'), (1, '#202a5e')], '#46559a', '#000', '#8592d0', '#a8914f', pressed=True)
button('btn-off', [(0, '#6a6e86'), (.5, '#4a4d62'), (1, '#2b2d3c')], [(0, '#1e2236'), (1, '#141728')], '#3b405a', '#000', '#8a8fa8', '#6a6e86')
button('btn-gold', [(0, '#fff4c4'), (.45, '#b88a22'), (1, '#4e3606')], [(0, '#ffe596'), (.45, '#f0c552'), (1, '#c8961f')], '#8a6108', '#6b4a05', '#fffdf0', '#6a4a08')
button('btn-gold-hover', [(0, '#ffffff'), (.45, '#e3b846'), (1, '#6b4c0c')], [(0, '#fff2b8'), (.45, '#ffd968'), (1, '#dcaa2c')], '#8a6108', '#6b4a05', '#ffffff', '#6a4a08')
button('btn-gold-down', [(0, '#4e3606'), (.5, '#9a7218'), (1, '#f2d980')], [(0, '#b4861a'), (.6, '#d6a936'), (1, '#ebc25a')], '#7a5406', '#000', '#fff0b8', '#5a3e06', pressed=True)


# ---------- 標題牌：兩端尖拱，左右九宮格 ----------
def title_plate():
    w, h = 200, 48
    defs = grad('m', [(0, '#f3dc9a'), (.5, '#a3813a'), (1, '#4a3612')]) + grad('f', [(0, '#232d66'), (.5, '#161d48'), (1, '#0d1232')])
    shape = [(40, 3), (w - 40, 3), (w - 24, 10), (w - 6, 24), (w - 24, 38), (w - 40, 45), (40, 45), (24, 38), (6, 24), (24, 10)]
    body = poly(shape, 'url(#f)', 'stroke="url(#m)" stroke-width="3" stroke-linejoin="miter"')
    body += f'<path d="M40 7.5 H{w-40} M40 40.5 H{w-40}" stroke="#c6a65a" stroke-width="1" opacity=".75"/>'
    for sx, d in ((0, 1), (w, -1)):
        body += poly([(sx + d * 2, 24), (sx + d * 11, 18), (sx + d * 20, 24), (sx + d * 11, 30)], 'url(#m)', 'stroke="#100a02" stroke-width="1"')
        body += f'<circle cx="{sx+d*11}" cy="24" r="2.4" fill="#dfe8ff"/>'
        body += f'<path d="M{sx+d*24} 15 Q{sx+d*34} 24 {sx+d*24} 33" fill="none" stroke="#e9d08a" stroke-width="1.2"/>'
    write('title-plate', w, h, body, defs)


title_plate()

# ---------- 分隔線 ----------
dv = (grad('a', [(0, 'rgba(201,168,87,0)'), (1, '#e9d08a')], 0, 0, 1, 0)
      + grad('b', [(0, '#e9d08a'), (1, 'rgba(201,168,87,0)')], 0, 0, 1, 0))
d = ('<rect x="6" y="8" width="94" height="1.6" fill="url(#a)"/><rect x="140" y="8" width="94" height="1.6" fill="url(#b)"/>'
     '<path d="M120 1 L127 9 L120 17 L113 9 Z" fill="#c9a857" stroke="#2b1f08"/>'
     '<path d="M120 5 L123.5 9 L120 13 L116.5 9 Z" fill="#dfe8ff"/>'
     '<path d="M100 9 q6 -7 12 0 q-6 7 -12 0 Z M128 9 q6 -7 12 0 q-6 7 -12 0 Z" fill="none" stroke="#e9d08a" stroke-width="1.3"/>')
write('divider', 240, 18, d, dv)

# ---------- 血條旁的頭像框 ----------
md = (grad('m', [(0, '#fbeab2'), (.45, '#a8833a'), (1, '#3f2e10')], 0, 0, 1, 1))
ring = ('<path fill="url(#m)" fill-rule="evenodd" stroke="#0a0802" stroke-width="1" '
        'd="M40 3a37 37 0 1 1 0 74a37 37 0 1 1 0-74zM40 10a30 30 0 1 0 0 60a30 30 0 1 0 0-60z"/>'
        '<circle cx="40" cy="40" r="31.4" fill="none" stroke="#080a18" stroke-width="2.4"/>'
        '<circle cx="40" cy="40" r="35" fill="none" stroke="#2b1f08" stroke-width="1" stroke-dasharray="3 4"/>')
for a in range(4):
    ang = a * 90
    ring += f'<g transform="rotate({ang} 40 40)"><path d="M40 0 L45 6.5 L40 13 L35 6.5 Z" fill="url(#m)" stroke="#0a0802"/><circle cx="40" cy="6.5" r="1.8" fill="#dfe8ff"/></g>'
    ring += f'<g transform="rotate({ang+45} 40 40)"><circle cx="40" cy="5.5" r="2.4" fill="#f6e3a6" stroke="#2b1f08"/></g>'
write('medallion', 80, 80, ring, md)

# ---------- 結算的印章 ----------
sd = grad('w', [(0, '#e0576a'), (.5, '#a81f38'), (1, '#5c0d1c')], 0, 0, 1, 1)
edge = []
for k in range(48):
    r = 46 if k % 2 == 0 else 42.5
    a = k / 48 * math.tau
    edge.append((round(48 + r * math.cos(a), 2), round(48 + r * math.sin(a), 2)))
seal = (poly(edge, 'url(#w)', 'stroke="#3a0610" stroke-width="1.5" stroke-linejoin="round"')
        + '<circle cx="48" cy="48" r="33" fill="none" stroke="#ffd98a" stroke-width="2.4"/>'
        + '<circle cx="48" cy="48" r="28.5" fill="none" stroke="#ffd98a" stroke-width="1" stroke-dasharray="2 3"/>'
        # 城塔與彎月
        + '<path fill="#ffe2a0" d="M34 68V46h4v-6h4v4h4v-9l2-4 2 4v9h4v-4h4v6h4v22h-9v-8a5 5 0 0 0-10 0v8z"/>'
        + '<path fill="#ffe2a0" d="M62 24a9 9 0 1 0 8 13a7 7 0 1 1-8-13z"/>')
write('seal', 96, 96, seal, sd)


# ---------- 選單與分區圖示（24×24 線條，白色；CSS 用 mask 上色） ----------
def ico(name, body):
    write('ico-' + name, 24, 24, f'<g fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{body}</g>')


F = 'fill="#fff" stroke="none"'
ico('resume', f'<path d="M5 21V10a7 7 0 0 1 14 0v11"/><path {F} d="M10 10.5 16 14.5 10 18.5z"/>')
ico('save', '<path d="M4 4h10l4 4v12H4z"/><path d="M8 4v5h6V4"/><path d="M8 20v-6h7v6"/><path d="M21 3l-6 8"/>')
ico('load', '<path d="M12 6C9.5 4 6 4 3 5v14c3-1 6.500-1 9 1 2.500-2 6-2 9-1V5c-3-1-6.500-1-9 1z"/><path d="M12 6v14"/><path d="M6 9h3M6 12h3M15 9h3"/>')
ico('map', '<path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20z"/><path d="M9 4v13.500M15 6.500V20"/>')
ico('equip', '<path d="M12 2.500 20 5.500v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6z"/><path d="M12 7v10M8 10.500h8"/>')
ico('clue', '<path d="M9 3h6M12 3v3"/><path d="M7 8l5-2 5 2v10H7z"/><path d="M5 21h14M7 18v3M17 18v3"/><path d="M12 11c1.800 2 1.800 4 0 4s-1.800-2 0-4z"/>')
gear = ''
for k in range(8):
    gear += f'<path transform="rotate({k*45} 12 12)" d="M12 2.800v3.200"/>'
ico('settings', gear + '<circle cx="12" cy="12" r="6.200"/><circle cx="12" cy="12" r="2.200"/>')
ico('help', '<circle cx="12" cy="12" r="9.500"/><path d="M9 9.500a3 3 0 1 1 4.500 2.600c-1 .600-1.500 1.100-1.500 2.400"/><path d="M12 17.600v.200"/>')
ico('job', '<path d="M4 5c3 1.500 7 1.500 10 0v7c0 3.500-2.500 6-5 6s-5-2.500-5-6z"/><path d="M7 10h1.500M10.500 10H12M7.500 14c1 .800 2.500.800 3.500 0"/><path d="M15 9c2 .600 3.500.500 5-.500v6c0 3-2 5-4 5-1 0-2-.400-2.800-1.100"/>')
ico('sound-on', f'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>')
ico('sound-off', '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m16.500 9.500 5 5m0-5-5 5"/>')
ico('fullscreen', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>')
ico('home', '<path d="M4 21V9l2-1V5h2v2.500l1.500-.800V4l2.500-2 2.500 2v2.700l1.500.800V5h2v3l2 1v12z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>')
ico('dice', f'<path d="M12 2.500 20.500 7v10L12 21.500 3.500 17V7z"/><path d="M3.500 7 12 11.500 20.500 7M12 11.500v10"/><circle {F} cx="12" cy="6.800" r="1.300"/>')
ico('exp', '<path d="m12 3 2.600 5.800 6.400.600-4.800 4.300 1.400 6.300L12 16.700 6.400 20l1.400-6.300L3 9.400l6.400-.600z"/>')
ico('relic', '<path d="M7 3h10l4 6-9 12L3 9z"/><path d="M3 9h18M9 3 7.500 9 12 21l4.500-12L15 3"/>')
ico('key', '<circle cx="7.500" cy="12" r="4"/><path d="M11.500 12H21M17 12v4M20 12v3"/>')
ico('battle', '<path d="M14 4h6v6L9 21l-2-4-4-2z"/><path d="m7 17 7-7"/>')
ico('leave', '<path d="M14 4H5v16h9"/><path d="M10 12h10m-3.500-4 4 4-4 4"/>')
ico('board', '<path d="M3 4h18v12H3zM12 16v3M7 21l5-2 5 2"/><path d="M7 8h10M7 12h6"/>')
ico('sound', '<path d="M9 17.500V5l11-2v12.500"/><circle cx="6.500" cy="17.500" r="2.600"/><circle cx="17.500" cy="15.500" r="2.600"/>')
ico('control', '<path d="M7 7h10a5 5 0 0 1 5 5v2a3.500 3.500 0 0 1-6.300 2.100L14.500 15h-5l-1.200 1.100A3.500 3.500 0 0 1 2 14v-2a5 5 0 0 1 5-5z"/><path d="M7 9.500v4M5 11.500h4M15.500 10.500h.1M18 12.500h.1"/>')
ico('screen', '<path d="M3 4h18v13H3zM9 21h6M12 17v4"/>')
ico('weapon', '<path d="M13 3h8v8l-4-1-9 9-4 2 2-4 9-9z"/><path d="m5 14 5 5"/>')
ico('outfit', '<path d="M9 3 4 6l2 5 2-1v11h8V10l2 1 2-5-5-3c-1 3-5 3-6 0z"/>')
ico('boots', '<path d="M8 3h7v9l5 3.500V20H5v-6z"/><path d="M5 17.500h15M8 7h7"/>')
ico('charm', '<path d="M12 3c4 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2.500-5 .200 2 1 3 2 3.500C10 9 10.500 6 12 3z"/>')
ico('aura', '<ellipse cx="12" cy="13" rx="9.500" ry="5"/><path d="M12 3v3M5 5l2 2.500M19 5l-2 2.500"/>')
ico('form', f'<path d="M12 12c3 0 5.500 3 5.500 5.500 0 2-1.500 2.500-3 2.500s-1.700-.800-2.500-.800-1 .800-2.500.800-3-.500-3-2.500C6.500 15 9 12 12 12z"/><circle cx="5.500" cy="11" r="1.800"/><circle cx="9" cy="6" r="1.800"/><circle cx="15" cy="6" r="1.800"/><circle cx="18.500" cy="11" r="1.800"/>')
ico('level', '<path d="M7 20c-4-3-5-9-2-14M17 20c4-3 5-9 2-14M4.500 15l3.500-.500M3.500 10l3.500 1M19.500 15 16 14.500M20.500 10 17 11M7 20h10"/><path d="m9 12 3-4 3 4-3 4z"/>')
ico('play', f'<path {F} d="M7 4.500 20 12 7 19.500z"/>')
ico('back', f'<path {F} d="M17 4.500 4 12l13 7.500z"/>')
ico('chevron', '<path d="m9 5 7 7-7 7"/>')
ico('check', '<path d="m4 13 5 5L20 6"/>')
ico('pin', '<path d="M12 21s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>')
ico('clock', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>')
ico('card', '<path d="M5 3h14v18H5z"/><path d="M8.500 8h7M8.500 11.500h7M8.500 15h4"/>')
ico('chest', '<path d="M4 10a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v10H4z"/><path d="M4 11h16M12 9.500v4"/>')
ico('empty', '<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z"/><path d="M5 19a2 2 0 0 1 2-2h12M12 7v6M9 10h6"/>')
# 分區徽記
ico('zone-gate', '<path d="M4 21V10a8 8 0 0 1 16 0v11M8 21v-9M12 21V8M16 21v-9M4 15h16"/>')
ico('zone-hall', '<path d="M3 6h18v12H3z"/><path d="m3 7 9 7 9-7"/>')
ico('zone-map', '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2.300 4.700-4.700 2.300 2.300-4.700z"/>')
ico('zone-sort', '<path d="M3 13h8v8H3zM13 13h8v8h-8zM8 3h8v8H8z"/>')
ico('zone-reply', '<path d="M20 3c-7 1-11 5-12 12l-1 5 5-3c6-2 8-8 8-14z"/><path d="M8 20 17 7"/>')
ico('zone-trunk', '<path d="M15 3a9 9 0 1 0 6 13 7.500 7.500 0 0 1-6-13z"/>')
ico('zone-ch1', '<path d="M7.500 4.500a2.500 2.500 0 0 1 3.500 3.500l5 5a2.500 2.500 0 1 1 3 3.500 2.500 2.500 0 1 1-3.500 3 2.500 2.500 0 0 1 0-3.500l-5-5a2.500 2.500 0 1 1-3.500-3 2.500 2.500 0 0 1 .5-3.500z"/>')


# ---------- 無接縫石牆（上下左右都接得起來） ----------
def stone_wall():
    w, h = 480, 360
    rng = random.Random(94)
    heights = [78, 62, 84, 66, 70]  # 加起來剛好 360
    assert sum(heights) == h
    body = f'<rect width="{w}" height="{h}" fill="#070912"/>'
    y = 0
    bases = ['#1b2133', '#1e2438', '#181e30', '#202639', '#1a2034']
    for row, rh in enumerate(heights):
        widths = []
        left = w
        while left > 0:
            bw = rng.choice([72, 92, 108, 126, 144])
            if left - bw < 66:
                bw = left
            widths.append(bw)
            left -= bw
        x = rng.randrange(0, 90) + row * 37
        for bw in widths:
            col = rng.choice(bases)
            j = lambda: rng.uniform(-2.2, 2.2)
            g = 3
            shape = [(g + j() + 3, g + j()), (bw * .5, g + j() * .6), (bw - g - 3 + j(), g + j()), (bw - g + j() * .6, g + 4),
                     (bw - g + j() * .6, rh - g - 4), (bw - g - 3 + j(), rh - g + j() * .5), (bw * .45, rh - g + j() * .5),
                     (g + 3 + j(), rh - g + j() * .5), (g + j() * .6, rh - g - 4), (g + j() * .6, g + 4)]
            blk = poly(shape, col)
            blk += f'<path d="M{g+4} {g+2.5} H{bw-g-5}" stroke="#3a4464" stroke-width="2" opacity=".55" stroke-linecap="round"/>'
            blk += f'<path d="M{g+2.5} {g+6} V{rh-g-6}" stroke="#2d3654" stroke-width="2" opacity=".5" stroke-linecap="round"/>'
            blk += f'<path d="M{g+4} {rh-g-2.5} H{bw-g-4}" stroke="#05060d" stroke-width="3" opacity=".6" stroke-linecap="round"/>'
            for _ in range(rng.randrange(5, 11)):
                sx, sy, r = rng.uniform(9, bw - 9), rng.uniform(9, rh - 9), rng.uniform(.6, 2.1)
                blk += f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="{r:.1f}" fill="{rng.choice(["#0b0e1a", "#2b3352", "#10131f"])}" opacity=".7"/>'
            if rng.random() < .32:
                sx, sy = rng.uniform(16, bw - 16), 5
                path = f'M{sx:.0f} {sy}'
                for _ in range(3):
                    sx += rng.uniform(-9, 9)
                    sy += rng.uniform(7, rh / 4)
                    path += f' L{sx:.0f} {sy:.0f}'
                blk += f'<path d="{path}" fill="none" stroke="#080a13" stroke-width="1.3" opacity=".85"/>'
            x0 = x % w
            body += f'<g transform="translate({x0} {y})">{blk}</g>'
            if x0 + bw > w:
                body += f'<g transform="translate({x0 - w} {y})">{blk}</g>'
            x += bw
        y += rh
    write('stone-wall', w, h, body)


stone_wall()
with open(os.path.join(OUT, 'art.css'), 'w') as f:
    f.write('/* 由 tools/ui94-art.py 產生，不要手改 */\n:root{\n'
            + ''.join(f'--art-{n}:url("{u}");\n' for n, u in sorted(ART.items())) + '}\n')
print('ok', len(ART), '張圖')
