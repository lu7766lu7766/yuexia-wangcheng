"""配樂第 3 版：哥德古堡。盲聽結論：前兩版都「不夠像吸血鬼古堡」，差在沒有大鍵琴、管風琴、下沉半音低音與教堂殘響。

共同語彙：和聲小調、半音下行低音（拉緊）、拿坡里和弦（bII）、減和弦；大鍵琴琶音推進、管風琴撐場、弦樂唱旋律；
打擊用 perc95 的大鼓、框鼓、鐵錘、鐵鏈。「敲門」動機＝短短長＋上行，每首的主旋律都從它開始。
不用鐘琴、木琴、撥弦俏皮節奏。全部本機合成（FluidR3_GM，MIT），沒有用 AI 生成音訊。

用法：SF2=<FluidR3_GM.sf2> python compose96.py <輸出資料夾> [曲名…] → <曲名>.loop.wav（剛好一圈）＋.mp3（遊戲格式）"""
import json, os, sys
import numpy as np
import pretty_midi as pm
from scipy.signal import butter, sosfilt, fftconvolve
from compose import Song, GM, CH, tones
from compose94 import ph as phrase
import perc95

GM.update(viola=41, trombone=57, tuba=58, coranglais=69, bassoon=70, recorg=20, choir=52, ooh=53, tbell=14, dbl=43, brass=61, church=19, trem=44)
CH.update({'Em': 'E G B', 'Cm': 'C Eb G', 'B': 'B D# F#', 'Bdim': 'B D F', 'Em7b5': 'E G Bb D', 'F#o': 'F# A C E', 'Bm': 'B D F#', 'C#o7': 'C# E G Bb',
           'Fm': 'F Ab C', 'Ab': 'Ab C Eb', 'Db': 'Db F Ab', 'G7': 'G B D F', 'Dm7b5': 'D F Ab C', 'G#o': 'G# B D F', 'D#o': 'D# F# A C', 'Bbm': 'Bb Db F',
           'Go': 'G Bb Db E', 'Am7b5': 'A C Eb G', 'F#m': 'F# A C#', 'A7': 'A C# E G', 'B7': 'B D# F# A', 'E7': 'E G# B D', 'Gb': 'Gb Bb Db', 'D7': 'D F# A C', 'Eb': 'Eb G Bb', 'Bo': 'B D F Ab', 'F#oo': 'F# A C Eb'})
SR = 48000
N = pm.note_name_to_number


class P:
    def __init__(s, bpm, bpb, chords, key):
        s.song, s.bpm, s.bpb, s.key = Song(bpm), bpm, bpb, key
        s.ch = [c.split('/') for c in chords.split()]
        s.bars, s.hits, s.rng = len(s.ch), [], np.random.default_rng(96)

    def tr(s, name, vol, pan, key=None): return s.song.tr(name, vol, pan, 20, key)
    def n(s, tr, p, b, d, v, hum=.006): s.song.n(tr, p, b, d, v, hum)
    def ph(s, tr, bar, v, *bars, oct=0, leg=.97): phrase(s.song, tr, bar, s.bpb, v, *bars, oct=oct, leg=leg)
    def hit(s, b, k, v): s.hits.append((b + s.rng.normal(0, .008), k, max(20, min(127, v + s.rng.normal(0, 6)))))
    def roll(s, b, beats, a, z, k='great'):
        m = int(beats * 4)
        for i in range(m): s.hit(b + i / 4, k, a + (z - a) * i / m)
    def c(s, i, lo): return tones(s.ch[i][0], lo)

    def low(s, i, lo=36):
        c = s.ch[i]
        p = N((c[1] if len(c) > 1 else CH[c[0]].split()[0]) + '0')
        while p < lo: p += 12
        return p

    def pad(s, tr, a, b, v, lo, k=3, grow=0):
        i = a
        while i < b:
            j = i + 1
            while j < b and s.ch[j][0] == s.ch[i][0]: j += 1
            for q in s.c(i, lo)[:k]: s.n(tr, q, i * s.bpb, (j - i) * s.bpb * .985, int(v + grow * (i - a) / max(1, b - a)), .012)
            i = j

    def fig(s, tr, a, b, v, lo, cell, step=.25, dur=.9, grow=0):
        """cell＝和弦音序號（可加八度：4 音和弦照樣循環），每步 step 拍。"""
        for i in range(a, b):
            t = s.c(i, lo); t = t + [q + 12 for q in t] + [q + 24 for q in t]
            for k in range(int(round(s.bpb / step))):
                x = cell[k % len(cell)]
                if x is None: continue
                acc = 14 if k * step % 1 == 0 else 0
                wave = 9 * np.sin((i - a + k * step / s.bpb) * np.pi / 2) + s.rng.normal(0, 4)    # 兩小節一口氣
                s.n(tr, t[x], i * s.bpb + k * step, step * dur * s.rng.uniform(.8, 1.1), int(v + acc + wave + (8 if k == 0 else 0) + grow * (i - a) / max(1, b - a)), .011)

    def basso(s, tr, a, b, v, pat, lo=33):
        """pat＝[(拍, 長, 加幾個半音)]"""
        for i in range(a, b):
            for o, d, up in pat: s.n(tr, s.low(i, lo) + up, i * s.bpb + o, d, v + (10 if o == 0 else 0), .004)

    def beat(s, a, b, pat):
        """pat＝[(拍, 種類, 力度)]"""
        for i in range(a, b):
            for o, k, v in pat: s.hit(i * s.bpb + o, k, v)

    @property
    def loop(s): return s.bars * s.bpb * 60 / s.bpm


SPARSE = [0, None, 2, 3, None, 2, 1, None, 0, 2, 3, 4, 3, None, 2, 1]   # 留縫的琶音，讓旋律和提示音過得去
UP = [0, 1, 2, 3, 2, 1, 2, 1]            # 大鍵琴基本琶音（上下）
SPIN = [0, 2, 1, 2, 3, 2, 1, 2]          # 旋轉
RUN = [0, 1, 2, 3, 4, 3, 2, 1]


def gears():
    """雨夜城門（盲聽整組第一名、推進感最強，放第一區；原稿是機房曲）：D 小調 118。大鍵琴獨自跑 → 小提琴唱主題 → 弦樂加大提琴對句 → 管風琴與合唱（全停）→ 五度圈往上捲。"""
    lam = 'Dm A/C# Dm/C G/B Bb Gm Em7b5 A '
    p = P(118, 4, lam * 3 + 'Dm Dm/C Bb A Gm Eb/G A A ' + 'Dm Gm C F Bb Em7b5 A Dm ' + 'Dm Gm C F Bb Em7b5 A A', 'D minor')
    hc = p.tr('harpsi', 72, 40); h2 = p.tr('harpsi', 46, 90, 'h2'); vn = p.tr('strings', 104, 74, 'vn'); tm = p.tr('timp', 84, 64); dr = p.tr('cello', 92, 56, 'drone'); so = p.tr('violin', 88, 60)
    ce = p.tr('cello', 104, 80); bs = p.tr('dbl', 100, 64); lo = p.tr('strings', 84, 50, 'low'); og = p.tr('church', 78, 64); ch = p.tr('choir', 78, 64)
    p.fig(hc, 0, 8, 66, 50, UP); p.fig(hc, 8, 16, 56, 50, SPARSE); p.fig(hc, 16, 24, 60, 50, UP); p.fig(hc, 32, 40, 60, 50, SPARSE); p.fig(hc, 40, 48, 64, 50, RUN); p.pad(dr, 0, 48, 58, 38, 2); p.fig(h2, 40, 48, 46, 62, SPIN, .5)
    for a, b, v in ((0, 8, 62), (8, 24, 80), (32, 48, 88)):
        p.basso(bs, a, b, v, [(0, 1.4, 0), (1.5, .45, 0), (2, 1.4, 0), (3.5, .45, 0)])
        if a: p.basso(lo, a, b, v - 14, [(k * .5, .36, 12) for k in range(8)])
    A = ("D5:.5 D5:.5 A5:2 G5:.5 F5:.5", "E5:1.5 F5:.5 E5:1 C#5:1", "F5:.5 F5:.5 D5:2 E5:.5 F5:.5", "D5:1.5 E5:.5 D5:1 B4:1",
         "Bb4:.5 Bb4:.5 F5:2 E5:.5 D5:.5", "G5:1.5 F5:.5 E5:1 D5:1", "E5:.5 F5:.5 G5:1 Bb5:1 G5:1", "E5:1 C#5:1 A4:2")
    p.ph(so, 8, 84, *A); p.ph(vn, 8, 58, *A, oct=-1); p.ph(vn, 16, 84, *A); p.ph(so, 16, 78, *A)
    p.ph(ce, 16, 78, "D3:2 F3:2", "A3:2 G3:2", "F3:2 A3:2", "G3:2 F3:2", "D3:2 F3:2", "Bb3:2 G3:2", "G3:1 Bb3:1 D4:2", "C#4:1 E4:1 A3:2", leg=.95)
    p.pad(og, 24, 32, 56, 50, 3); p.pad(ch, 24, 32, 60, 57, 3, 20); p.basso(og, 24, 32, 78, [(0, 3.95, 0)], 36)
    p.ph(og, 24, 88, "D5:3 E5:1", "F5:4", "D5:2 F5:2", "E5:4", "D5:2 Bb4:2", "G4:2 Bb4:2", "A4:2 G4:2", "E4:2 A4:2")
    p.fig(hc, 24, 32, 40, 50, [0, None, 2, None, 1, None, 2, None], .25, .8, 18)
    B = ("F5:1.5 E5:.5 D5:1 A5:1", "Bb5:1.5 A5:.5 G5:1 D5:1", "E5:1.5 D5:.5 C5:1 G5:1", "A5:1.5 G5:.5 F5:1 C5:1", "D5:1.5 C5:.5 Bb4:1 F5:1", "G5:1.5 F5:.5 E5:1 Bb4:1")
    p.ph(vn, 32, 88, *B, "C#5:1 E5:1 G5:1 E5:1", "F5:1 E5:1 D5:2"); p.ph(ce, 32, 74, *B, "C#5:1 E5:1 G5:1 E5:1", "F5:1 E5:1 D5:2", oct=-1)
    p.ph(vn, 40, 94, *B, "C#5:1 E5:1 G5:1 Bb5:1", "A5:1 G5:1 E5:1 C#5:1"); p.ph(so, 40, 84, *B, "C#5:1 E5:1 G5:1 Bb5:1", "A5:1 G5:1 E5:1 C#5:1")
    p.pad(og, 40, 48, 54, 50, 3); p.pad(ch, 40, 48, 62, 57, 3, 16)
    g = [(0, 'great', 96), (1, 'frame', 60), (1.5, 'frame', 44), (2, 'frame', 78), (2.5, 'great', 60), (3, 'frame', 60), (3.5, 'frame', 52), (3.75, 'frame', 40)]
    be = p.tr('tbell', 72, 60); [p.n(be, 62, i * 4, 6, 74) for i in (0, 4, 24, 28)]; p.beat(0, 8, [(0, 'great', 74), (2.5, 'great', 44)])
    p.basso(lo, 24, 32, 62, [(k * .5, .3, 12 if k % 2 else 0) for k in range(8)])
    p.beat(8, 16, g[:1] + g[3:4]); p.beat(16, 24, g); p.beat(32, 48, g)
    p.beat(24, 32, [(0, 'great', 84), (1.5, 'great', 46), (2.5, 'frame', 34)]); p.roll(22 * 4 + 2, 2, 40, 100); p.roll(31 * 4 + 1, 3, 30, 104)
    p.basso(tm, 24, 32, 56, [(0, .9, 0), (1.5, .4, 0), (3, .4, 0), (3.5, .4, 0)], 40)
    return p


def corridor():
    """分揀室機房（盲聽：「緊繃、工業、機械斷奏」；原稿是長廊曲）：A 小調 132。低弦十六分音＋鐵錘；大提琴與法國號的低旋律；中段只剩齒輪與管風琴。"""
    a = 'Am Am F E Am Dm Bb/D E '; lam = 'Am E/G# Am/G D/F# F Dm Bdim E '
    p = P(132, 4, a + a + lam + 'Am Am/G F Dm Bb Bb E E ' + lam + 'Dm G#o Am F Bdim G#o E E ' , 'A minor')
    lo = p.tr('strings', 104, 52, 'low'); ce = p.tr('cello', 110, 76); bs = p.tr('dbl', 104, 64); hn = p.tr('horn', 84, 46)
    vn = p.tr('strings', 100, 72, 'vn'); og = p.tr('church', 80, 64); ch = p.tr('choir', 78, 64); tb = p.tr('trombone', 58, 78)
    for x, y in ((0, 24), (32, 48)):
        for i in range(x, y):
            r = p.low(i, 40)
            for k, up in enumerate([0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 1 if p.ch[i][0] in ('E', 'Am') and i % 2 else 0, 12, 0, 7]):
                p.n(lo, r + up, i * 4 + k * .25, .2, 88 if k % 4 == 0 else 60, .003)
        p.basso(bs, x, y, 84, [(0, .9, 0), (1, .4, 0), (2, .9, 0), (3, .4, 0)])
    M = ("A3:.5 A3:.5 E4:2 F4:1", "E4:2 C4:2", "A3:.5 A3:.5 F4:2 A4:1", "G#4:2 E4:2", "C4:.5 C4:.5 A4:2 G4:1", "F4:2 D4:2", "D4:.5 D4:.5 Bb4:2 A4:1", "G#4:1 F4:1 E4:2")
    p.ph(hn, 8, 92, *M); p.ph(ce, 8, 88, *M)
    L = ("A4:.5 A4:.5 E5:2 D5:.5 C5:.5", "B4:1.5 C5:.5 B4:1 G#4:1", "C5:.5 C5:.5 A4:2 B4:.5 C5:.5", "A4:1.5 B4:.5 A4:1 F#4:1", "F4:.5 F4:.5 C5:2 B4:.5 A4:.5", "D5:1.5 C5:.5 A4:1 F4:1", "B4:.5 D5:.5 F5:1 D5:1 B4:1", "G#4:1 B4:1 E5:2")
    p.ph(vn, 16, 88, *L); p.ph(ce, 16, 80, *L, oct=-1)
    p.pad(og, 24, 32, 70, 45, 3); p.basso(og, 24, 32, 76, [(0, 3.95, 0)], 33); p.pad(ch, 0, 8, 40, 52, 3, 20); p.pad(ch, 24, 32, 60, 52, 3, 24)
    p.ph(ce, 24, 104, "A3:3 B3:1", "C4:4", "A3:3 C4:1", "D4:4", "F4:3 D4:1", "Bb3:4", "B3:2 D4:2", "G#3:4")
    p.ph(vn, 32, 94, *L); p.ph(hn, 32, 84, *L, oct=-1); p.pad(ch, 32, 48, 58, 52, 3, 18)
    p.ph(vn, 40, 96, "D5:.5 D5:.5 A5:2 F5:1", "B4:.5 B4:.5 F5:2 D5:1", "C5:.5 C5:.5 E5:2 A5:1", "F5:1 E5:1 D5:1 C5:1", "D5:.5 D5:.5 F5:2 B4:1", "G#4:.5 B4:.5 D5:1 F5:2", "E5:3 D5:1", "C5:1 B4:1 G#4:2")
    p.ph(tb, 40, 82, "D3:4", "D3:4", "E3:4", "F3:4", "F3:4", "F3:4", "E3:4", "E3:4")
    g = [(0, 'great', 104), (1, 'frame', 62), (1.5, 'frame', 44), (2, 'great', 74), (2.5, 'frame', 52), (3, 'frame', 68), (3.5, 'frame', 50)]
    cog = [(0, 'hammer', 92), (1, 'chain', 60), (1.5, 'hammer', 44), (2, 'hammer', 70), (3, 'chain', 66), (3.5, 'hammer', 40)]; p.beat(0, 48, cog); g = [(0, 'great', 104), (2, 'great', 74), (3, 'frame', 62)]
    p.beat(0, 24, g); p.beat(24, 32, [(0, 'great', 84), (1, 'frame', 44), (2, 'great', 54), (2.5, 'frame', 38), (3, 'frame', 40), (3.5, 'frame', 46)]); p.roll(31 * 4 + 2, 2, 40, 96)
    p.basso(lo, 24, 32, 74, [(k * .5, .3, 0 if k % 2 == 0 else 12) for k in range(8)], 40); p.beat(32, 48, g + [(3.75, 'frame', 56)])
    return p


def battle2():
    """守衛戰：E 小調 160。管風琴觸技開場 → 弦樂急奏主題 → 下沉半音 → 合唱與定音鼓喘一口氣 → 五度圈總攻。"""
    t = 'Em Em C B Em Am F/A B '; lam = 'Em B/D# Em/D A/C# C Am F#o B '; q = 'Em Am D G C F#o B Em '
    p = P(160, 4, t + t + lam + lam + 'Em Em F F Am Am B B ' + q + 'Em Am D G C F#o B B ', 'E minor')
    og = p.tr('harpsi', 100, 60, 'og'); du = p.tr('violin', 108, 70); tr = p.tr('trem', 78, 70); lo = p.tr('strings', 108, 50, 'low'); vn = p.tr('strings', 108, 76, 'vn'); bs = p.tr('dbl', 106, 64); hc = p.tr('harpsi', 66, 34)
    br = p.tr('horn', 84, 80); ch = p.tr('choir', 86, 64); tm = p.tr('timp', 104, 64); ce = p.tr('cello', 104, 84)
    for x, y in ((0, 32), (40, 56)):
        for i in range(x, y):
            r = p.low(i, 40)
            for k in range(4):
                for o, d, v in ((0, .42, 92), (.5, .2, 62), (.75, .2, 68)): p.n(lo, r + (12 if k == 3 and o else 0), i * 4 + k + o, d, v, .003)
        p.basso(bs, x, y, 90, [(0, 1.4, 0), (1.5, .4, 0), (2, 1.4, 0), (3.5, .4, 0)])
    T = ("E5:.25 D#5:.25 E5:.5 B4:1 E5:.25 F#5:.25 G5:.5 E5:1", "G5:.25 F#5:.25 G5:.5 E5:1 B5:1 G5:1", "E5:.25 D#5:.25 E5:.5 C5:1 G5:.25 F#5:.25 E5:.5 C5:1", "D#5:.5 F#5:.5 A5:1 F#5:1 D#5:1",
         "E5:.25 D#5:.25 E5:.5 B4:1 G5:.25 F#5:.25 E5:.5 B4:1", "C5:.25 B4:.25 C5:.5 E5:1 A5:1 E5:1", "F5:.25 E5:.25 F5:.5 A5:1 F5:1 C5:1", "B4:1 D#5:1 F#5:1 A5:1")
    p.ph(og, 0, 90, *T, leg=.9); p.ph(og, 0, 86, *T, oct=-1, leg=.9); p.ph(du, 0, 92, *T, leg=.9); p.ph(du, 8, 84, *T, leg=.9)
    H = ("E4:.5 E4:.5 B4:3", "G4:.5 G4:.5 E5:3", "C5:2 G4:2", "F#4:2 D#4:2", "E4:.5 E4:.5 B4:3", "A4:.5 A4:.5 E5:3", "F5:2 C5:2", "B4:4")
    p.ph(br, 8, 92, *H); p.ph(ch, 8, 84, *H)
    L = ("E5:.5 E5:.5 B5:2 A5:.5 G5:.5", "F#5:1.5 G5:.5 F#5:1 D#5:1", "G5:.5 G5:.5 E5:2 F#5:.5 G5:.5", "E5:1.5 F#5:.5 E5:1 C#5:1", "C5:.5 C5:.5 G5:2 F#5:.5 E5:.5", "A5:1.5 G5:.5 E5:1 C5:1", "F#5:.5 A5:.5 C6:1 A5:1 F#5:1", "D#5:1 F#5:1 B4:2")
    p.ph(vn, 16, 94, *L); p.ph(ce, 16, 84, *L, oct=-1); p.fig(hc, 16, 24, 62, 52, UP); p.fig(hc, 24, 32, 56, 52, SPARSE)
    p.ph(vn, 24, 98, *L); p.ph(br, 24, 84, *L, oct=-1); p.pad(tr, 24, 32, 50, 52, 3)
    p.pad(ch, 32, 40, 80, 52, 3, 24); p.basso(tm, 32, 40, 88, [(0, .9, 0), (1.5, .4, 0), (2, .4, 0), (3, .4, 0), (3.5, .4, 0)], 40)
    p.ph(ce, 32, 108, "B3:.5 B3:.5 E4:3", "G4:4", "A3:.5 A3:.5 F4:3", "A4:4", "C4:.5 C4:.5 A4:3", "E4:4", "F#4:2 A4:2", "D#4:2 F#4:2")
    Q = ("G5:1.5 F#5:.5 E5:1 B5:1", "C5:1.5 B4:.5 A4:1 E5:1", "F#5:1.5 E5:.5 D5:1 A5:1", "B4:1.5 A4:.5 G4:1 D5:1", "E5:1.5 D5:.5 C5:1 G5:1", "A5:1.5 G5:.5 F#5:1 C5:1")
    p.ph(vn, 40, 98, *Q, "D#5:1 F#5:1 A5:1 F#5:1", "G5:1 F#5:1 E5:2"); p.ph(vn, 48, 104, *Q, "D#5:1 F#5:1 A5:1 F#5:1", "B5:1 A5:1 F#5:1 D#5:1")
    p.ph(br, 48, 92, *Q, "D#5:1 F#5:1 A5:1 F#5:1", "B5:1 A5:1 F#5:1 D#5:1", oct=-1); p.fig(hc, 40, 56, 66, 52, RUN); p.pad(tr, 40, 56, 52, 52, 3, 16); p.pad(ch, 48, 56, 82, 52, 3, 14)
    g = [(0, 'great', 112), (.5, 'frame', 50), (1, 'frame', 92), (1.5, 'great', 72), (2, 'great', 92), (2.5, 'frame', 52), (3, 'frame', 96), (3.5, 'frame', 60), (3.75, 'frame', 52)]
    p.beat(0, 32, g); p.beat(40, 56, g); p.beat(32, 40, [(0, 'great', 100), (1, 'great', 58), (1.5, 'frame', 44), (2, 'great', 84), (3, 'great', 58), (3.5, 'frame', 52)]); p.pad(tr, 32, 40, 54, 57, 3, 40)
    for i in range(32, 40):
        for k in range(8): p.n(lo, p.low(i, 40), i * 4 + k * .5, .3, 76 + i - 32 + (12 if k % 4 == 0 else 0), .004)
    for i in (7, 15, 23, 31, 39, 47, 55):
        for k in range(8): p.hit(i * 4 + 2 + k * .25, 'frame', 60 + k * 6)
    return p



def gate():
    """信使大廳石造長廊（盲聽：「冷冽、陰鬱、威嚴」；原稿是城門曲）：C 小調 112。低鐘、顫弓像雨、法國號問、小提琴答；中段只剩大鼓與大提琴；不放大鍵琴與管風琴。"""
    a = 'Cm Ab/C Db G '; lam = 'Cm G/B Cm/Bb F/A Ab Fm Dm7b5 G '
    p = P(112, 4, a + lam + lam + 'Cm Cm/Bb Ab Ab Fm Fm/Ab Db G ' + lam, 'C minor')
    bs = p.tr('dbl', 104, 64); ce = p.tr('cello', 104, 78); lo = p.tr('strings', 92, 50, 'low'); hn = p.tr('horn', 98, 48); vn = p.tr('strings', 104, 76, 'vn'); so = p.tr('violin', 88, 60)
    ob = p.tr('oboe', 84, 88); ch = p.tr('choir', 76, 64); be = p.tr('tbell', 70, 60); tr = p.tr('trem', 66, 72); tm = p.tr('timp', 84, 64)
    for i in range(p.bars):
        if i % 4 == 0: p.n(be, 48, i * 4, 6, 66 if i < 4 or 20 <= i < 28 else 46)
    for x, y, v in ((0, 4, 70), (4, 20, 80), (28, 36, 92)):
        p.basso(bs, x, y, v, [(0, .8, 0), (1, .4, 0), (1.5, .4, 0), (2, .8, 0), (3, .4, 0), (3.5, .4, 0)])
        p.basso(lo, x, y, v - 14, [(0, .5, 12), (1, .3, 12), (1.5, .3, 12), (2, .5, 12), (3, .3, 12), (3.5, .3, 13)])
    p.pad(tr, 0, 4, 40, 60, 3, 34); p.pad(tr, 4, 20, 36, 60, 3); p.pad(tr, 20, 28, 40, 60, 3, 40)
    p.ph(hn, 0, 88, "C4:.5 C4:.5 G4:3", "C4:.5 C4:.5 Ab4:3", "Db4:.5 Db4:.5 Ab4:3", "G4:2 B3:2")
    M = ("C5:.5 C5:.5 G5:2 F5:.5 Eb5:.5", "D5:1.5 Eb5:.5 D5:1 B4:1", "Eb5:.5 Eb5:.5 C5:2 D5:.5 Eb5:.5", "C5:1.5 D5:.5 C5:1 A4:1", "Ab4:.5 Ab4:.5 Eb5:2 D5:.5 C5:.5", "F5:1.5 Eb5:.5 C5:1 Ab4:1", "D5:.5 F5:.5 Ab5:1 F5:1 D5:1", "B4:1 D5:1 G5:2")
    p.ph(so, 4, 90, *M); p.ph(ob, 4, 62, *M); p.ph(ce, 12, 94, *M, oct=-1); p.ph(vn, 12, 66, *M)
    p.ph(hn, 12, 58, "G4:4", "G4:4", "G4:4", "F4:4", "Eb4:4", "F4:4", "F4:4", "D4:4")
    p.basso(bs, 20, 28, 66, [(0, 3.9, 0)]); p.pad(ch, 24, 28, 50, 55, 3, 30)
    p.ph(ce, 20, 100, "G4:.5 G4:.5 C5:3", "Bb4:4", "Ab4:.5 Ab4:.5 Eb5:3", "C5:4", "F4:.5 F4:.5 C5:3", "Ab4:4", "Ab4:2 F4:2", "G4:2 B4:2", oct=-1)
    p.ph(vn, 28, 102, *M); p.ph(hn, 28, 92, *M, oct=-1); p.pad(ch, 28, 36, 74, 55, 3, 16)
    p.basso(tm, 20, 36, 66, [(0, .8, 0), (1.5, .4, 0), (3, .4, 0), (3.5, .4, 0)], 40)
    p.beat(0, 4, [(0, 'great', 92), (2, 'chain', 40)]); g = [(0, 'great', 98), (1, 'frame', 52), (1.5, 'frame', 44), (2, 'frame', 76), (3, 'frame', 54), (3.5, 'great', 56)]
    p.beat(4, 20, g); p.beat(20, 28, [(0, 'great', 92), (1, 'frame', 40), (1.5, 'great', 60), (2, 'frame', 58), (3, 'frame', 46), (3.5, 'great', 50)]); p.beat(28, 36, g + [(2.5, 'frame', 52)]); p.roll(27 * 4 + 1, 3, 34, 108); p.roll(3 * 4 + 2, 2, 34, 88)
    return p


def library():
    """第 1 章畫廊（盲聽：「優雅知性」），室內樂，不放管風琴與大鼓：G 小調三拍 156，死者的圓舞曲。大鍵琴踩三拍、獨奏小提琴轉圈，中段只剩管風琴與低弦，最後合唱加入。"""
    a = 'Gm Gm D/F# D/F# Gm/F Gm/F C/E C/E Eb Eb Cm Cm Am7b5 Am7b5 D7 D7 '; b = 'Cm Cm F F Bb Bb Eb Eb Am7b5 Am7b5 D7 D7 Gm Gm D7 D7 '
    p = P(150, 3, a + a + b + 'Gm Gm Ab Ab Gm Gm D7 D7 Eb Eb Cm Cm Ab Ab D7 D7 ' + a, 'G minor')
    hc = p.tr('harpsi', 60, 40); bs = p.tr('dbl', 104, 64); so = p.tr('violin', 100, 72); vn = p.tr('strings', 98, 76, 'vn'); ce = p.tr('cello', 104, 54); va = p.tr('strings', 76, 50, 'low')
    pz = p.tr('pizz', 98, 58); fl = p.tr('oboe', 82, 88); p.drumlevel = .4
    for x, y in ((0, 48), (64, 80)):
        for i in range(x, y):
            t = p.c(i, 55)
            p.n(bs, p.low(i, 33), i * 3, .9, 86 if i % 2 == 0 else 72, .006)
            for k in (1, 2):
                for q in t[:3]: p.n(va, q, i * 3 + k, .4, 50 if k == 1 else 42, .01)
            u = t + [q + 12 for q in t]
            for k, q in enumerate([u[0], u[1], u[2], u[3], u[2], u[1]] if i % 2 == 0 else [u[3], u[2], u[1], None, u[1], u[2]]):
                if q: p.n(hc, q, i * 3 + k * .5, .5, 62 + (10 if k == 0 else 0) + int(p.rng.normal(0, 5)), .01)
    A = ("D5:.5 D5:.5 G5:2", "Bb5:1 A5:1 G5:1", "F#5:2 G5:1", "A5:2 D5:1", "D5:.5 D5:.5 G5:2", "F5:1 G5:1 A5:1", "G5:2 E5:1", "C5:3", "Eb5:.5 Eb5:.5 G5:2", "Bb5:1 A5:1 G5:1", "Eb5:2 F5:1", "G5:2 C5:1", "C5:.5 Eb5:.5 A5:2", "G5:1 F#5:1 Eb5:1", "D5:2 F#5:1", "A5:1 F#5:1 D5:1")
    p.ph(so, 0, 88, *A); p.ph(vn, 16, 82, *A); p.ph(so, 16, 78, *A)
    p.ph(ce, 16, 76, *["G3:3", "Bb3:3", "A3:3", "F#3:3", "G3:3", "D4:3", "C4:3", "G3:3", "G3:3", "Bb3:3", "C4:3", "Eb4:3", "C4:3", "A3:3", "D4:3", "C4:3"])
    B = ("G5:2 F5:.5 Eb5:.5", "D5:1 C5:2", "F5:2 Eb5:.5 D5:.5", "C5:1 A4:2", "D5:2 C5:.5 Bb4:.5", "F5:1 D5:2", "G5:2 F5:.5 Eb5:.5", "Bb4:3", "C5:2 D5:.5 Eb5:.5", "G5:1 Eb5:1 C5:1", "D5:2 Eb5:.5 D5:.5", "C5:1 A4:1 F#4:1", "G4:.5 G4:.5 D5:2", "Bb4:3", "A4:1 C5:1 Eb5:1", "D5:1 C5:1 A4:1")
    p.ph(vn, 32, 90, *B); p.ph(ce, 32, 82, *B, oct=-1)
    for i in range(48, 64):
        u = p.c(i, 50); u = u + [q + 12 for q in u]
        for k, x in enumerate([0, 2, 3, 4, 3, 2] if i % 2 == 0 else [1, 3, None, 2, None, 3]):
            if x is not None: p.n(pz, u[x], i * 3 + k * .5, .4, 74 + (12 if k == 0 else 0) + int(p.rng.normal(0, 6)), .01)
    p.ph(ce, 48, 90, *[x.replace("5:", "4:") for x in ("D5:3", "G4:3", "C5:3", "Ab4:3", "Bb4:2 A4:1", "G4:3", "F#4:3", "A4:3", "Bb4:3", "Eb5:3", "G5:3", "Eb5:3", "C5:3", "Ab4:3", "A4:3", "F#4:3")])
    p.basso(bs, 48, 64, 60, [(0, .8, 0), (2, .5, 0)])
    p.ph(vn, 64, 98, *A); p.ph(so, 64, 90, *A); p.ph(ce, 64, 84, *A, oct=-1); p.ph(fl, 16, 60, *A)
    p.beat(32, 48, [(0, 'frame', 46)]); p.beat(64, 80, [(0, 'frame', 58), (2, 'frame', 34)])
    return p


def stars():
    """回信室圖書館（盲聽：「優雅、幽暗、哀愁」；原稿是星盤塔曲）：F 小調 96。女聲與豎琴、大提琴長歌，不放大鍵琴與管風琴；低弦心跳一直不停。"""
    voices = .13
    a = 'Fm C/E Fm/Eb Bb/D Db Bbm Gb C '; b = 'Bbm Eb Ab Db Gm7b5 C Fm C '
    CH['Gm7b5'] = 'G Bb Db F'
    p = P(96, 4, a + a + b + 'Fm Fm Gb Gb Db Bbm C C ' + a, 'F minor'); p.voices = voices
    ch = p.tr('choir', 82, 64); oo = p.tr('ooh', 76, 84); hn = p.tr('horn', 76, 52); ce = p.tr('cello', 110, 74); hc = p.tr('harp', 104, 38); bs = p.tr('dbl', 98, 64); lo = p.tr('strings', 82, 50, 'low'); vn = p.tr('strings', 98, 78, 'vn'); tr = p.tr('trem', 60, 56)
    p.basso(lo, 0, 40, 54, [(k * .5, .32, 12 if k % 4 == 3 else 0) for k in range(8)], 41); p.basso(bs, 0, 40, 70, [(0, 1.8, 0), (2, .9, 0), (3, .4, 0)])
    p.fig(hc, 0, 8, 60, 53, [0, None, 2, None, 3, None, 4, None, 5, None, 4, None, 3, None, 2, None], .25, 3); p.fig(hc, 8, 24, 56, 48, [0, 2, 3, 4, 5, 4, 3, 2], .5, 2); p.fig(hc, 24, 32, 50, 53, [0, None, 3, None, 5, None, None, None], .5, 3); p.fig(hc, 32, 40, 62, 48, [0, 2, 3, 4, 5, 4, 3, 2], .5, 2)
    p.pad(ch, 0, 8, 50, 53, 3); p.pad(tr, 8, 24, 40, 60, 3, 20)
    M = ("F4:.5 F4:.5 C5:2 Bb4:.5 Ab4:.5", "G4:1.5 Ab4:.5 G4:1 E4:1", "Ab4:.5 Ab4:.5 F4:2 G4:.5 Ab4:.5", "F4:1.5 G4:.5 F4:1 D4:1", "Db4:.5 Db4:.5 Ab4:2 G4:.5 F4:.5", "Bb4:1.5 Ab4:.5 F4:1 Db4:1", "Gb4:.5 Bb4:.5 Db5:1 Bb4:1 Gb4:1", "E4:1 G4:1 C5:2")
    p.ph(ce, 8, 96, *M); p.ph(oo, 8, 54, *M, oct=1)
    p.ph(vn, 16, 88, "F5:1.5 Eb5:.5 Db5:1 Bb4:1", "G5:1.5 F5:.5 Eb5:1 Bb4:1", "Eb5:1.5 Db5:.5 C5:1 Ab4:1", "F5:1.5 Eb5:.5 Db5:1 Ab4:1", "Db5:.5 Db5:.5 F5:2 Bb4:1", "E5:1 G5:1 Bb5:1 G5:1", "Ab5:1 G5:1 F5:2", "E5:1 Db5:1 C5:2")
    p.ph(ce, 16, 78, "Bb3:4", "Eb4:4", "Ab3:4", "Db4:4", "Bb3:4", "C4:4", "F3:2 Ab3:2", "G3:4")
    p.pad(tr, 24, 40, 46, 53, 3, 14); p.basso(hn, 24, 32, 60, [(0, 3.95, 0)], 41); p.pad(ch, 24, 40, 60, 53, 3, 26)
    p.ph(oo, 24, 84, "C5:.5 C5:.5 F5:3", "Ab5:2 G5:2", "Gb5:.5 Gb5:.5 Db5:3", "Bb4:4", "F5:.5 F5:.5 Ab5:3", "F5:2 Db5:2", "E5:4", "G5:2 E5:2")
    p.ph(vn, 32, 94, *M, oct=1); p.ph(ce, 32, 92, *M)
    p.beat(0, 8, [(0, 'great', 66), (.5, 'great', 40)]); p.beat(8, 24, [(0, 'great', 84), (.5, 'great', 48), (2, 'frame', 58), (3.5, 'frame', 40)]); p.beat(24, 32, [(0, 'great', 74), (.5, 'great', 44)]); p.beat(32, 40, [(0, 'great', 96), (.5, 'great', 54), (1.5, 'frame', 48), (2, 'frame', 74), (3, 'frame', 46), (3.5, 'frame', 56)]); p.roll(31 * 4 + 2, 2, 34, 96)
    return p


def orbit():
    """地圖室星盤塔：B 小調三拍 138，星軌一圈圈轉。豎琴八分音符不停、低弦每一拍半一下（三對二的齒輪感）；中段用遠關係和弦（Bm－Gm－Eb）像星象換位。"""
    CH.update({'F#': 'F# A# C#', 'F#7': 'F# A# C# E', 'C#m7b5': 'C# E G B'})
    a = 'Bm Bm G/B G/B Em/B Em/B F#/A# F# Bm Bm/A G G C C F#7 F#7 '
    p = P(138, 3, a + a + 'Bm Bm Gm Gm Bm Bm Gm Gm Eb Eb Eb Eb F# F# F#7 F#7 ' + 'Em Em A A D D G G C C C#m7b5 C#m7b5 F# F# F#7 F#7 ' + a, 'B minor'); p.voices = .16; p.drumlevel = .5
    hp = p.tr('harp', 112, 40); h2 = p.tr('harp', 80, 92, 'h2'); so = p.tr('violin', 104, 72); vn = p.tr('strings', 100, 76, 'vn'); ce = p.tr('cello', 106, 78); bs = p.tr('dbl', 102, 64); pz = p.tr('pizz', 104, 52); tr = p.tr('trem', 62, 60); be = p.tr('tbell', 66, 88); fl = p.tr('flute', 84, 86); oo = p.tr('ooh', 74, 64); lo = p.tr('strings', 84, 50, 'low')
    for x, y, cell in ((0, 32, [0, 2, 3, 4, 3, 2]), (32, 48, [0, None, 3, None, 5, None]), (48, 80, [0, 2, 3, 5, 3, 2])): p.fig(hp, x, y, 66, 47, cell, .5, 2)
    p.fig(h2, 16, 32, 52, 71, [2, None, None, 1, None, None], .5, 2); p.fig(h2, 32, 48, 60, 71, [2, 1, 0, 2, 1, 0], .5, 2); p.fig(h2, 64, 80, 54, 71, [2, None, 1, 0, None, 1], .5, 2)
    for i in range(80):
        r = p.low(i, 35); p.n(bs, r, i * 3, 2.8, 74)
        for o, u, v in ((0, 0, 92), (1.5, 7, 74)): p.n(pz, r + u, i * 3 + o, .5, v)
        if i >= 48:
            for k in range(6): p.n(lo, r + (12 if k % 3 else 0), i * 3 + k * .5, .3, 74 if k % 3 == 0 else 54, .004)
        if i % 8 == 0: p.n(be, 71 if p.ch[i][0] in ('Bm', 'Em') else 67, i * 3, 6, 62)
    p.pad(tr, 8, 80, 40, 57, 3, 16)
    A = ("B4:.5 B4:.5 F#5:2", "E5:1 D5:1 C#5:1", "D5:2 B4:1", "G5:3", "E5:.5 E5:.5 B5:2", "A5:1 G5:1 E5:1", "F#5:3", "A#4:2 C#5:1", "B4:.5 B4:.5 F#5:2", "A5:1 F#5:1 D5:1", "G5:2 B5:1", "A5:1 G5:1 D5:1", "E5:.5 E5:.5 G5:2", "C6:2 G5:1", "A#5:1 F#5:1 E5:1", "C#5:3")
    p.ph(so, 0, 92, *A); p.ph(ce, 16, 100, *A, oct=-1); p.ph(fl, 16, 72, *A)
    p.ph(ce, 32, 104, "F#4:3", "B4:3", "Bb4:2 G4:1", "D4:3", "F#4:.5 F#4:.5 D5:2", "C#5:1 B4:2", "Bb4:2 D5:1", "G4:3", "G4:2 Bb4:1", "Eb5:3", "D5:2 Bb4:1", "G4:3", "F#4:2 A#4:1", "C#5:3", "E5:2 C#5:1", "A#4:3", oct=-1); p.pad(oo, 32, 48, 50, 62, 2, 20)
    p.ph(vn, 48, 94, "G5:2 F#5:.5 E5:.5", "B5:2 G5:1", "E5:2 C#5:1", "A5:3", "F#5:2 E5:.5 D5:.5", "A5:2 F#5:1", "D5:2 B4:1", "G5:3", "E5:2 D5:.5 C5:.5", "G5:2 E5:1", "G5:1 E5:1 C#5:1", "B4:3", "C#5:1 F#5:1 A#5:1", "C#6:3", "A#5:1 G5:1 E5:1", "C#5:1 A#4:1 F#4:1")
    p.ph(ce, 48, 80, "E3:3", "G3:3", "A3:3", "C#4:3", "D4:3", "F#3:3", "G3:3", "B3:3", "C4:3", "E4:3", "C#4:3", "G3:3", "F#3:3", "A#3:3", "C#4:3", "E4:3")
    p.ph(vn, 64, 102, *A); p.ph(so, 64, 90, *A); p.ph(ce, 64, 92, *A, oct=-1)
    p.beat(0, 80, [(0, 'frame', 42), (1.5, 'frame', 30)]); p.beat(16, 32, [(0, 'great', 70)]); p.beat(32, 48, [(0, 'great', 54)]); p.beat(48, 80, [(0, 'great', 88), (1.5, 'frame', 58), (2.5, 'frame', 40)]); p.roll(47 * 3, 3, 30, 92)
    return p


def title():
    """標題：D 小調 80。鐘聲、管風琴序奏 → 獨奏小提琴唱「敲門」主題 → 合唱與全弦樂把城門推開。"""
    lam = 'Dm A/C# Dm/C G/B Bb Gm Em7b5 A '
    p = P(80, 4, 'Dm Bb/D Em7b5/D A/C# ' + lam + 'Bb F Gm Dm Eb Eb/G A A ' + lam + 'Dm Gm/D Em7b5/D A/C# ', 'D minor'); p.voices = .15
    og = p.tr('church', 84, 64); be = p.tr('tbell', 76, 60); so = p.tr('violin', 104, 70); vn = p.tr('strings', 106, 76, 'vn'); lo = p.tr('strings', 88, 50, 'low'); ce = p.tr('cello', 104, 80); bs = p.tr('dbl', 100, 64)
    ch = p.tr('choir', 86, 64); hc = p.tr('harpsi', 66, 38); tm = p.tr('timp', 86, 64); hn = p.tr('horn', 92, 48)
    for i in (0, 2, 4, 12, 20, 28, 30): p.n(be, 50, i * 4, 6, 72)
    p.pad(og, 0, 4, 70, 50, 3); p.basso(og, 0, 4, 76, [(0, 3.95, 0)], 36)
    p.ph(og, 0, 88, "D5:.5 D5:.5 A5:3", "F5:2 D5:2", "Bb5:1 A5:1 G5:1 E5:1", "C#5:1 E5:1 A5:2")
    p.ph(so, 2, 92, "D5:.5 D5:.5 Bb5:3", "A5:2 G5:1 E5:1"); p.basso(bs, 0, 4, 70, [(0, 3.9, 0)]); p.pad(lo, 2, 4, 40, 50, 3, 20)   # 小提琴提早進來，前奏不拖
    A = ("D5:.5 D5:.5 A5:2 G5:.5 F5:.5", "E5:1.5 F5:.5 E5:1 C#5:1", "F5:.5 F5:.5 D5:2 E5:.5 F5:.5", "D5:1.5 E5:.5 D5:1 B4:1", "Bb4:.5 Bb4:.5 F5:2 E5:.5 D5:.5", "G5:1.5 F5:.5 E5:1 D5:1", "E5:.5 F5:.5 G5:1 Bb5:1 G5:1", "E5:1 C#5:1 A4:2")
    p.ph(ce, 4, 98, *A, oct=-1); p.ph(vn, 8, 54, *A[4:]); p.fig(hc, 4, 12, 50, 50, UP); p.pad(lo, 4, 12, 46, 50, 3); p.basso(bs, 4, 28, 66, [(0, 3.9, 0)])
    p.ph(ce, 12, 96, "D4:.5 D4:.5 Bb4:2 A4:1", "C5:2 A4:2", "G4:.5 G4:.5 D5:2 Bb4:1", "A4:2 F4:2", "G4:.5 G4:.5 Bb4:2 Eb5:1", "D5:1 Bb4:1 G4:2", "A4:2 C#5:2", "E5:4"); p.pad(ch, 12, 20, 48, 57, 3, 36); p.pad(lo, 12, 20, 44, 50, 3, 24)
    p.fig(hc, 12, 20, 52, 50, [0, None, 2, None, 3, None, 2, None])
    p.ph(vn, 20, 104, *A); p.ph(so, 20, 84, *A); p.ph(hn, 20, 82, *A, oct=-1); p.pad(ch, 20, 28, 82, 57, 3, 10); p.pad(og, 20, 28, 60, 50, 3); p.fig(hc, 20, 28, 58, 50, RUN)
    p.basso(tm, 20, 28, 74, [(0, .8, 0), (2.5, .4, 0), (3, .4, 0), (3.5, .4, 0)], 40)
    p.pad(og, 28, 32, 62, 50, 3); p.basso(og, 28, 32, 70, [(0, 3.95, 0)], 36); p.ph(vn, 28, 92, "A5:4", "G5:2 D5:2", "E5:4", "C#5:4"); p.fig(hc, 28, 32, 44, 50, [0, None, 2, None, 3, None, 2, None])
    p.basso(tm, 4, 20, 58, [(0, .8, 0), (.5, .4, 0)], 40); p.basso(lo, 20, 28, 72, [(k * .5, .32, 12 if k % 2 else 0) for k in range(8)]); p.beat(4, 20, [(0, 'great', 60)]); p.beat(20, 28, [(0, 'great', 96), (2.5, 'great', 50), (3, 'frame', 56)]); p.roll(19 * 4, 4, 30, 110); p.hit(0, 'great', 90); p.hit(28 * 4, 'great', 80)
    return p


def search():
    """解謎：C 小調 92，安靜但不放鬆。大鍵琴慢慢踱步、低音單簧管般的低音管、大提琴長嘆；拿坡里和弦像影子換位置。"""
    a = 'Cm Cm Db/F G/B Cm Ab Dm7b5/F G '; b = 'Fm Cm/Eb Db Ab Fm Dm7b5 G G '
    p = P(92, 4, a + a + b + a, 'C minor')
    hc = p.tr('harpsi', 58, 44); ce = p.tr('cello', 104, 78); bs = p.tr('dbl', 96, 64); tr = p.tr('trem', 56, 64); og = p.tr('church', 52, 64); ch = p.tr('choir', 62, 64); cl = p.tr('coranglais', 98, 60); bn = p.tr('bassoon', 84, 52); be = p.tr('tbell', 40, 90)
    p.fig(hc, 0, 16, 60, 48, [0, None, 2, 3, None, 4, 3, None], .5, 1.2); p.fig(hc, 16, 24, 52, 48, [0, 2, 3, 4], .5, 1.2); p.fig(hc, 24, 32, 62, 48, [0, None, 2, 3, None, 4, 3, 2], .5, 1.2)
    p.basso(bs, 0, 32, 68, [(0, .9, 0), (2.5, .4, 0), (3, .8, 0)]); p.pad(tr, 0, 32, 36, 55, 3, 14)
    M = ("G4:.5 G4:.5 C5:2 Eb5:1", "D5:2 C5:2", "F4:.5 F4:.5 Ab4:2 Db5:1", "B4:2 G4:2", "Eb4:.5 Eb4:.5 G4:2 C5:1", "Bb4:1 Ab4:1 Eb4:2", "F4:1 Ab4:1 D5:1 C5:1", "B4:4")
    p.ph(ce, 8, 96, *M, oct=-1); p.ph(cl, 24, 92, *M); p.ph(ce, 24, 80, *M, oct=-1)
    p.ph(cl, 4, 80, *M[4:], oct=-1); p.ph(bn, 0, 78, "r:4", "C3:.5 C3:.5 G3:3", "r:4", "D3:.5 D3:.5 B2:3", "r:4", "Eb3:.5 Eb3:.5 C3:3", "r:4", "G2:4")
    p.ph(ce, 16, 88, "C4:3 Ab3:1", "G3:4", "Ab3:3 F3:1", "Eb3:4", "C4:2 Ab3:2", "D4:2 F4:2", "G3:4", "B3:4"); p.pad(og, 16, 24, 50, 48, 3); p.pad(ch, 16, 32, 44, 55, 3, 16)
    for i in (0, 16, 24): p.n(be, 48, i * 4, 7, 50)
    p.beat(0, 32, [(0, 'great', 54), (.5, 'great', 32)]); p.beat(8, 32, [(3, 'frame', 34)])
    return p


def battle():
    """一般戰鬥：D 小調 152，追與逃。大鍵琴和低弦一起奔跑，短促有力的主題；沒有慢段，喘息處也留著心跳。"""
    a = 'Dm Dm Bb A Dm Gm Eb/G A '; lam = 'Dm A/C# Dm/C G/B Bb Gm Em7b5 A '; q = 'Dm Gm C F Bb Em7b5 A A '
    p = P(152, 4, a + lam + lam + 'Gm Gm Dm Dm Eb Eb A A ' + q + q, 'D minor')
    lo = p.tr('strings', 108, 50, 'low'); bs = p.tr('dbl', 106, 64); hc = p.tr('harpsi', 74, 36); vn = p.tr('strings', 108, 78, 'vn'); so = p.tr('violin', 84, 66); hn = p.tr('horn', 96, 46); pz = p.tr('pizz', 100, 90); ce = p.tr('cello', 106, 84); tm = p.tr('timp', 92, 64)
    for i in range(48):
        r = p.low(i, 38); quiet = 24 <= i < 32
        for k, up in enumerate(([0, 0, 12, 0, 0, 12, 0, 7] if i % 2 == 0 else [0, None, 0, 12, None, 0, 7, 12])): up is not None and p.n(lo, r + up, i * 4 + k * .5, .3, (60 if quiet else 88) + (10 if k in (0, 3, 6) else 0), .004)
        p.n(bs, r - 12 if r > 45 else r, i * 4, 1.4, 88); p.n(bs, r - 12 if r > 45 else r, i * 4 + 1.5, 1, 78); p.n(bs, r - 12 if r > 45 else r, i * 4 + 3, .8, 80)
    p.fig(hc, 0, 8, 66, 50, UP); p.fig(hc, 8, 24, 54, 50, SPARSE); p.fig(hc, 24, 32, 50, 50, SPIN, .5); p.fig(hc, 32, 48, 60, 50, RUN)
    A = ("D5:.5 D5:.5 A5:1 F5:.5 E5:.5 D5:1", "C#5:.5 E5:.5 A4:2 r:1", "D5:.5 D5:.5 F5:1 E5:.5 D5:.5 C5:1", "B4:.5 D5:.5 G4:2 r:1", "Bb4:.5 Bb4:.5 F5:1 D5:.5 C5:.5 Bb4:1", "G5:.5 F5:.5 D5:2 r:1", "E5:.5 G5:.5 Bb5:1 G5:.5 E5:.5 D5:1", "C#5:.5 D5:.5 E5:1 A5:2")
    p.ph(vn, 8, 96, *A); p.ph(so, 16, 84, *A); p.ph(vn, 16, 100, *A); p.ph(hn, 16, 86, *A, oct=-1)
    p.ph(hn, 0, 88, "D4:.5 D4:.5 A4:3", "F4:4", "D4:.5 D4:.5 Bb4:3", "A4:2 E4:2", "D4:.5 D4:.5 A4:3", "Bb4:2 G4:2", "Eb4:.5 Eb4:.5 Bb4:3", "A4:4")
    p.pad(p.tr('trem', 88, 80), 24, 32, 56, 57, 3, 40); p.ph(ce, 24, 96, "D4:.5 D4:.5 G4:3", "Bb4:4", "A3:.5 A3:.5 F4:3", "A4:4", "Bb3:.5 Bb3:.5 Eb4:3", "G4:4", "C#4:2 E4:2", "G4:2 A4:2"); p.basso(tm, 24, 32, 76, [(0, .8, 0), (1.5, .4, 0), (3, .4, 0)], 40)
    Q = ("F5:1 E5:.5 D5:.5 A5:2", "Bb5:1 A5:.5 G5:.5 D5:2", "E5:1 D5:.5 C5:.5 G5:2", "A5:1 G5:.5 F5:.5 C5:2", "D5:1 C5:.5 Bb4:.5 F5:2", "G5:1 F5:.5 E5:.5 Bb4:2", "C#5:.5 E5:.5 G5:1 E5:1 C#5:1", "A5:1 G5:1 E5:1 C#5:1")
    p.ph(vn, 32, 98, *Q); p.ph(ce, 32, 86, *Q, oct=-1); p.ph(vn, 40, 104, *Q); p.ph(hn, 40, 90, *Q, oct=-1)
    g = [(0, 'great', 110), (1, 'frame', 88), (1.5, 'great', 70), (2.5, 'great', 78), (3, 'frame', 94), (3.5, 'frame', 52)]
    p.beat(0, 24, g); p.beat(24, 32, [(0, 'great', 96), (1.5, 'great', 60), (3, 'frame', 60), (2, 'great', 80)]); p.beat(32, 48, g + [(.5, 'frame', 44), (2, 'frame', 50), (3.75, 'frame', 50)])
    for i in (7, 15, 23, 31, 39, 47):
        for k in range(6): p.hit(i * 4 + 2.5 + k * .25, 'frame', 58 + k * 8)
    return p


def boss():
    """最終戰：C 小調 144。管風琴宣判、合唱唸咒，主題是標題曲那句「敲門」的倒影；一段比一段高。"""
    a = 'Cm Cm Ab G Cm Fm Db G '; lam = 'Cm G/B Cm/Bb F/A Ab Fm Dm7b5 G '; q = 'Cm Fm Bb Eb Ab Dm7b5 G G '
    p = P(144, 4, a + lam + lam + 'Ab Ab Db Db Fm Dm7b5 G G ' + q + q, 'C minor')
    p.voices = .36; og = p.tr('church', 116, 64); ch = p.tr('choir', 104, 64); lo = p.tr('strings', 108, 50, 'low'); bs = p.tr('dbl', 106, 64); vn = p.tr('strings', 108, 78, 'vn'); br = p.tr('brass', 72, 82); tb = p.tr('trombone', 78, 46); hc = p.tr('harpsi', 62, 36); tm = p.tr('timp', 104, 64); ce = p.tr('cello', 104, 84); be = p.tr('tbell', 76, 60); tr = p.tr('trem', 72, 72)
    for i in range(48):
        r = p.low(i, 38); br8 = 24 <= i < 32
        for k in range(4):
            for o, d, v in ((0, .42, 92), (.5, .2, 60), (.75, .2, 66)): p.n(lo, r, i * 4 + k + o, d, v - (26 if br8 else 0), .003)
        p.basso(bs, i, i + 1, 90, [(0, 1.8, 0), (2, .9, 0), (3, .9, 0)])
        if i % 8 == 0: p.n(be, 48, i * 4, 6, 84)
    p.ph(og, 0, 96, "C5:.5 C5:.5 G5:3", "Eb5:2 C5:2", "Ab4:.5 Ab4:.5 Eb5:2 C5:1", "B4:4", "C5:.5 C5:.5 G5:2 C6:1", "Ab5:2 F5:2", "Db5:.5 Db5:.5 Ab5:2 F5:1", "D5:2 B4:2"); p.pad(og, 0, 8, 66, 48, 3); p.pad(ch, 0, 8, 80, 55, 3)
    M = ("C5:.5 C5:.5 G5:2 F5:.5 Eb5:.5", "D5:1.5 Eb5:.5 D5:1 B4:1", "Eb5:.5 Eb5:.5 C5:2 D5:.5 Eb5:.5", "C5:1.5 D5:.5 C5:1 A4:1", "Ab4:.5 Ab4:.5 Eb5:2 D5:.5 C5:.5", "F5:1.5 Eb5:.5 C5:1 Ab4:1", "D5:.5 F5:.5 Ab5:1 F5:1 D5:1", "B4:1 D5:1 G5:2")
    p.ph(vn, 8, 98, *M); p.fig(hc, 8, 24, 58, 48, UP); p.ph(vn, 16, 104, *M); p.ph(br, 16, 90, *M, oct=-1); p.pad(ch, 16, 24, 84, 55, 3)
    p.pad(ch, 24, 32, 74, 55, 3, 40); p.pad(og, 24, 32, 64, 48, 3, 30); p.pad(tr, 24, 32, 50, 60, 3, 40); p.ph(tb, 24, 100, "Ab3:.5 Ab3:.5 Eb4:3", "C4:4", "Db4:.5 Db4:.5 Ab4:3", "F4:4", "C4:2 F4:2", "Ab4:2 F4:2", "G4:4", "D4:2 B3:2")
    p.basso(tm, 24, 32, 88, [(0, .8, 0), (1.5, .4, 0), (2, .4, 0), (3, .4, 0), (3.5, .4, 0)], 40)
    Q = ("G5:1.5 F5:.5 Eb5:1 C5:1", "Ab5:1.5 G5:.5 F5:1 C5:1", "F5:1.5 Eb5:.5 D5:1 Bb4:1", "G5:1.5 F5:.5 Eb5:1 Bb4:1", "Eb5:1.5 D5:.5 C5:1 Ab4:1", "F5:1.5 Eb5:.5 D5:1 Ab4:1", "B4:1 D5:1 F5:1 Ab5:1", "G5:1 F5:1 D5:1 B4:1")
    p.ph(vn, 32, 100, *Q); p.ph(ce, 32, 90, *Q, oct=-1); p.fig(hc, 32, 48, 60, 48, RUN); p.ph(vn, 40, 106, *Q); p.ph(br, 40, 94, *Q, oct=-1); p.ph(og, 40, 80, *Q); p.pad(ch, 32, 48, 84, 55, 3, 14); p.pad(og, 32, 48, 56, 48, 3, 14)
    g = [(0, 'great', 116), (1, 'frame', 90), (1.5, 'great', 66), (2, 'great', 96), (2.75, 'frame', 52), (3, 'frame', 96), (3.5, 'great', 62)]
    p.beat(0, 24, g); p.beat(24, 32, [(0, 'great', 104), (1.5, 'great', 60), (2, 'great', 76), (3, 'great', 60)]); p.beat(32, 48, g + [(.5, 'frame', 50), (3.75, 'frame', 56)])
    for i in (7, 15, 23, 31, 39, 47): p.roll(i * 4 + 2, 2, 60, 118, 'great')
    return p


def gallery():
    """底層大廳與碼頭（玩家最常經過，要有留白；原稿是畫廊曲）：B 小調 66，薩拉邦德舞步（三拍、第二拍重）。中提琴與英國管像畫裡的人輪流開口。"""
    CH.update({'F#': 'F# A# C#', 'A#o': 'A# C# E G', 'C#m7b5': 'C# E G B', 'F#7': 'F# A# C# E'})
    a = 'Bm F#/A# Bm/A E/G# G Em C#m7b5 F# '; b = 'Em Em/D C C/B Am Am/G F# F#7 '
    p = P(84, 3, a + a + b + 'Bm C/E F#/A# F#7 ' + a + 'Bm Bm/A G G Em Em/D F# F#7 ', 'B minor')
    CH['E'] = 'E G# B'
    vl = p.tr('viola', 104, 56); ca = p.tr('bassoon', 112, 78); pz = p.tr('pizz', 104, 58); hc = p.tr('harpsi', 54, 88); tr = p.tr('trem', 58, 64); hp = p.tr('harp', 100, 40); st = p.tr('slow', 76, 64); bs = p.tr('dbl', 96, 64); oo = p.tr('ooh', 74, 84); ce = p.tr('cello', 104, 70)
    n = p.bars
    for i in range(n):
        t = p.c(i, 47); p.n(bs, p.low(i, 35), i * 3, 2.8, 64); p.n(hp, t[0], i * 3, 2, 62); p.n(hp, t[1] + 12, i * 3 + .5, 2, 44); p.n(hp, t[2] + 12, i * 3 + 1, 2, 66); p.n(hp, t[0] + 24, i * 3 + 2, 1, 46); p.n(hp, t[2] + 12, i * 3 + 2.5, 1, 40)
    p.pad(st, 0, n, 44, 54, 3)
    M = ("B4:.5 B4:.5 F#5:2", "E5:1.5 D5:.5 C#5:1", "D5:.5 D5:.5 B4:2", "G#4:2 B4:1", "G4:.5 G4:.5 D5:2", "E5:1.5 D5:.5 B4:1", "C#5:1 E5:1 G5:1", "F#5:1 C#5:2")
    p.ph(vl, 0, 88, *M, oct=-1); p.ph(ca, 8, 92, *M, oct=-1); p.ph(ce, 8, 70, "B3:3", "A#3:3", "A3:3", "G#3:3", "G3:3", "E3:3", "G3:3", "F#3:3")
    p.ph(vl, 16, 94, "G4:1.5 F#4:.5 E4:1", "B4:2 G4:1", "C5:1.5 B4:.5 G4:1", "E4:2 G4:1", "A4:1.5 G4:.5 E4:1", "C5:2 A4:1", "A#4:2 C#5:1", "E5:2 C#5:1"); p.pad(tr, 8, 36, 32, 54, 3, 6); p.fig(hc, 16, 28, 42, 47, [0, 2, 3, 4, 3, 2], .5, .8)
    p.ph(ce, 24, 96, "F#4:3", "G4:3", "F#4:2 E4:1", "C#4:3")
    p.ph(ca, 28, 96, *M, oct=-1); p.ph(p.tr('violin', 92, 70), 28, 66, *M); [p.n(pz, p.low(i, 35) + u, i * 3 + o, .5, v) for i in range(n) for o, u, v in ((0, 0, 92), (1, 12, 66), (2, 7, 58))]
    p.ph(ce, 36, 78, "F#4:3", "D4:2 C#4:1", "B3:3", "D4:3", "E4:2 G4:1", "B4:3", "A#3:3", "C#4:3"); p.beat(8, 36, [(1, 'frame', 34)]); p.beat(0, n, [(0, 'great', 40)])   # 最後八小節只剩豎琴與大提琴，喘口氣再接回開頭
    return p


def giant():
    """第 1 章石巨人之廳：E 小調 88，每一步都讓地板震一下。長號、低音號、男聲低吟，石頭敲石頭。"""
    a = 'Em Em F Em Em C B/F# B '; b = 'Am Am Em Em F F B B '
    p = P(88, 4, a + a + b + a, 'E minor')
    tb = p.tr('trombone', 104, 46); tu = p.tr('tuba', 100, 64); lo = p.tr('strings', 104, 54, 'low'); ch = p.tr('choir', 74, 64); hn = p.tr('horn', 102, 82); tm = p.tr('timp', 104, 64); bs = p.tr('dbl', 100, 64); vn = p.tr('trem', 74, 74)
    for i in range(p.bars):
        r = p.low(i, 28)
        p.n(tu, r, i * 4, 1.5, 78); p.n(tu, r, i * 4 + 2, 1.2, 62); p.n(bs, r + 12, i * 4, 3.8, 70)
        if not 16 <= i < 24:
            for o, u in ((0, 0), (.5, 0), (.75, 0), (1.5, 1 if i % 4 == 1 else 0), (2, 0), (2.5, 0), (2.75, 0), (3.5, 7)): p.n(lo, r + 12 + u, i * 4 + o, .3, 84 if o in (0, 2) else 64, .004)
    p.pad(ch, 0, 32, 58, 45, 3, 26); p.pad(vn, 16, 24, 40, 59, 3, 44)
    M = ("E3:.5 E3:.5 B3:2 A3:.5 G3:.5", "F#3:1.5 G3:.5 E3:2", "F3:.5 F3:.5 C4:2 B3:.5 A3:.5", "G3:1 F#3:1 E3:2", "E3:.5 E3:.5 B3:2 D4:1", "C4:1.5 B3:.5 G3:2", "F#3:1 A3:1 B3:1 D#4:1", "B3:4")
    p.ph(tb, 0, 108, *M); p.ph(p.tr('cello', 104, 70), 0, 100, *M); p.ph(hn, 8, 114, *M, oct=1); p.ph(tb, 8, 84, *M); p.ph(hn, 24, 104, *M, oct=1); p.ph(tb, 24, 96, *M); p.ph(p.tr('strings', 100, 76, 'vn'), 24, 88, *M, oct=1)
    p.ph(hn, 16, 108, "C4:.5 C4:.5 E4:3", "A4:2 G4:2", "B3:.5 B3:.5 E4:3", "G4:4", "C4:.5 C4:.5 F4:3", "A4:2 C5:2", "B4:4", "F#4:2 D#4:2")
    p.basso(tm, 0, 32, 76, [(0, .9, 0), (2, .5, 0), (3.5, .4, 0)], 40)
    p.beat(0, 32, [(0, 'great', 118), (0, 'hammer', 58), (1.5, 'great', 52), (2, 'great', 94), (3, 'frame', 66), (3.5, 'frame', 50)]); p.roll(23 * 4 + 1, 3, 40, 116); p.roll(15 * 4 + 2, 2, 40, 100)
    return p


def rest():
    """歇腳間：D 小調 60，外面還是古堡，但爐火是熱的。豎琴、低音域大提琴、遠遠的女聲；沒有鼓。"""
    a = 'Dm Bb F C Gm Dm Em7b5 A '; p = P(66, 4, a + a + 'Bb C Dm Dm/C Gm Bb Em7b5 A ', 'D minor')
    hp = p.tr('harp', 108, 46); ce = p.tr('cello', 102, 76); st = p.tr('slow', 74, 64); bs = p.tr('dbl', 84, 64); oo = p.tr('ooh', 70, 84); cl = p.tr('clar', 84, 56)
    p.fig(hp, 0, 24, 58, 50, [0, 1, 2, 3, 4, 3, 2, 1], .5, 2.4); p.pad(st, 0, 24, 40, 50, 3, 6); p.basso(bs, 0, 24, 54, [(0, 3.9, 0)])
    M = ("D4:.5 D4:.5 A4:2 G4:.5 F4:.5", "F4:1.5 G4:.5 D4:2", "C4:.5 C4:.5 A4:2 G4:1", "G4:1.5 F4:.5 E4:2", "Bb3:.5 Bb3:.5 G4:2 F4:1", "F4:1 E4:1 D4:2", "E4:1 G4:1 Bb4:2", "A4:4")
    p.ph(ce, 0, 90, *M); p.ph(cl, 8, 78, *M); p.ph(ce, 8, 62, "D3:4", "Bb2:4", "F3:4", "E3:4", "G3:4", "F3:4", "G3:4", "E3:4")
    p.ph(p.tr('violin', 84, 74), 16, 72, "D5:3 C5:1", "E5:2 C5:2", "F5:3 E5:1", "D5:4", "Bb4:2 D5:2", "D5:2 F5:2", "E5:3 D5:1", "C#5:4"); p.ph(oo, 16, 60, "D5:4", "E5:4", "F5:4", "D5:4", "Bb4:4", "D5:4", "E5:4", "C#5:4"); p.ph(ce, 16, 84, "F4:2 D4:2", "G4:2 E4:2", "A4:4", "F4:2 D4:2", "G4:2 Bb4:2", "F4:2 D4:2", "E4:4", "A3:4")
    return p


PIECES = dict(title=title, gate=gears, hall=gate, atlas=orbit, sort=corridor, reply=stars, search=search, battle=battle, battle2=battle2, boss=boss, gallery=library, hub=gallery, giant=giant, rest=rest)
WET = dict(title=.42, gate=.34, hall=.36, atlas=.46, sort=.26, reply=.24, search=.46, battle=.24, battle2=.18, hub=.42, boss=.28, gallery=.42, giant=.4, rest=.38)


def cathedral(sec=3.2, seed=3):
    """石造大教堂的殘響：高頻先衰減、低頻留長，前 25 毫秒留空讓音頭清楚。"""
    r = np.random.default_rng(seed); t = np.arange(int(sec * SR)) / SR; out = np.zeros((len(t), 2))
    for lo, hi, d in ((120, 500, 2.2), (500, 1600, 2.7), (1600, 4200, 4.2), (4200, 9000, 7.5)):
        for c in (0, 1): out[:, c] += sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), r.standard_normal(len(t))) * np.exp(-t * d)
    out = np.concatenate([np.zeros((int(.025 * SR), 2)), out])
    return out / np.sqrt((out ** 2).sum(0)).mean()


def make(name, out):
    from render94 import render
    from master94 import chain, level
    p = PIECES[name](); beats = p.bars * p.bpb; n = int(round(p.loop * SR))
    for t in p.song.m.instruments:                                        # 連放兩圈，取第二圈：殘響與尾音自然接回開頭
        t.notes += [pm.Note(k.velocity, k.pitch, k.start + p.loop, k.end + p.loop) for k in list(t.notes)]
    os.makedirs(out, exist_ok=True); mid = f'{out}/{name}.mid'; p.song.m.write(mid)
    hits = [(b + beats * r, k, v) for r in (0, 1) for b, k, v in p.hits]; T = 2 * p.loop + .5
    if os.environ.get('SMP'):                                             # 真實錄音的樂器；只有合唱還用 GM
        import sampler96
        x, rest = sampler96.play(p.song.m, T); x = x / np.sqrt((x ** 2).mean()) * .11
        rest = [i for i in rest if i.notes]
        if rest:
            p.song.m.instruments = rest; p.song.m.write(mid + '.rest'); g = render(mid + '.rest', T); os.remove(mid + '.rest')
            g = g / np.abs(g).max() * p.__dict__.get('voices', .22); m = min(len(x), len(g)); x = x[:m] + g[:m]
        perc = sampler96.drums(hits, len(x) / SR + .1, 60 / p.bpm)[:len(x)]
    else:
        x = render(mid, T); x = x / np.abs(x).max() * .8
        perc = perc95.render(hits, len(x) / SR + .1, 60 / p.bpm)[:len(x)]
    y = x + perc * p.__dict__.get('drumlevel', .62); ir = cathedral()
    wet = np.stack([fftconvolve(y[:, c], ir[:, c])[:len(y)] for c in (0, 1)], 1)
    y = y + wet * WET.get(name, .3) * np.sqrt((y ** 2).mean() / (wet ** 2).mean())
    from master import peakeq
    loop = peakeq(chain(y[n:2 * n], .95, 45, -3.0), 2900, -2.0, .9)
    import soundfile as sf
    sf.write(f'{out}/{name}.loop.wav', loop / np.abs(loop).max() * .9, SR)
    info = level(loop, f'{out}/{name}.mp3'); info.update(loop=round(p.loop, 4), bpm=p.bpm, bpb=p.bpb, bars=p.bars, key=p.key)
    json.dump(info, open(f'{out}/{name}.json', 'w'), indent=1); print(name, info, flush=True)


if __name__ == '__main__':
    for x in sys.argv[2:] or PIECES: make(x, sys.argv[1])
