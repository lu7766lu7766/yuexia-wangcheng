"""配樂第 2 版（依 12/31 盲聽評語重編）：sort、atlas、hall、battle2、gate、reply，每首好幾種編曲。

味道標準（盲聽前三名）：crypt 的低弦下沉＋豎琴撥弦＋留白、title 的弦樂＋笛主題、battle 的短弓＋大鼓＋先抽空再堆高。
共同限制：不用鐘琴、木琴、馬林巴、鋼片琴高音、三角鐵；旋律放在 D3～D5（手機聽得到又不刺）；
打擊樂用 perc95.py 合成的鐵錘、鐵鏈、框鼓、大鼓。「敲門」＝短短長＋上行。

用法：SF2=<FluidR3_GM.sf2> python compose95.py <輸出資料夾> [編曲名…]
  → mid/<名>.mid、<輸出>/<名>.wav（兩圈多 6 秒，給 ACE 當參考）、post 模式另存 <名>.perc.wav（母帶前才疊上）。"""
import json, os, random, sys
import numpy as np
import soundfile as sf
from compose import Song, GM, CH, N, tones, bass
from compose94 import ph, repeat
import perc95

GM.update(viola=41, trombone=57, tuba=58, coranglais=69, bassoon=70, piano=0)
CH.update({'Em': 'E G B', 'Cm': 'C Eb G', 'B': 'B D# F#', 'Bdim': 'B D F', 'Am7b5': 'A C Eb G', 'F#o': 'F# A C',
           'Bm': 'B D F#', 'Bsus': 'B E F#', 'Fm': 'F Ab C', 'Ab': 'Ab C Eb', 'Db': 'Db F Ab', 'G7': 'G B D F', 'Cm7': 'C Eb G Bb'})


class Piece:
    """一首編曲：Song＋打擊事件＋中繼資料。sections＝段落的小節界線；drum＝戰鬥鼓層的小節數。"""

    def __init__(s, bpm, bpb, chords, sections, key, drum=4, perc='in'):
        s.song = Song(bpm)
        s.bpm, s.bpb, s.key, s.sections, s.drum, s.perc_mode = bpm, bpb, key, sections, drum, perc
        s.chords = chords.split()
        s.bars = len(s.chords)
        s.hits = []
        assert s.bars == sections[-1], (s.bars, sections)
        for c in s.chords:
            assert c in CH, c

    def tr(s, *a):
        return s.song.tr(*a)

    def n(s, *a):
        s.song.n(*a)

    def ph(s, tr, bar, v, *bars, oct=0, leg=.96):
        ph(s.song, tr, bar, s.bpb, v, *bars, oct=oct, leg=leg)

    def hit(s, beat, kind, vel):
        s.hits.append((beat, kind, vel))

    @property
    def loop(s):
        return s.bars * s.bpb * 60 / s.bpm


def low(c, lo=40):
    return bass(c, lo)


def fifth(c, r):
    return r + (6 if c in ('Bdim', 'Am7b5', 'F#o') else 7)


def sustain(p, tr, bar, bars, v, lo, voices=3, hum=.02):
    """和弦長音；相同和弦連在一起不重起弓。"""
    i = bar
    while i < bar + bars:
        j = i + 1
        while j < bar + bars and p.chords[j] == p.chords[i]:
            j += 1
        for q in tones(p.chords[i], lo)[:voices]:
            p.n(tr, q, i * p.bpb, (j - i) * p.bpb * .99, v, hum)
        i = j


# ------------------------------------------------------------------ 分揀室：停不下來的巨大機器
def sort_engine(perc='in'):
    """A 機器啟動（短短長藏在圓號）→ B 低音整個抽掉、只剩中提琴空轉與單簧管 → C 管風琴、合唱慢慢壓上來。"""
    p = Piece(112, 4, 'Am Am Am Am Am Am F E Am Am Bb Am Dm Am E E '
                      'Am Am Am Am F F Dm Dm Bdim Bdim E E '
                      'Am Am F F Dm Dm E E Am G F E Dm Bb E E', (0, 16, 28, 44), 'A minor', perc=perc)
    lo = p.tr('cello', 104, 56, 40, 'low'); va = p.tr('strings', 88, 78, 45, 'vla'); bn = p.tr('bassoon', 92, 46, 45)
    bs = p.tr('bass', 92, 64, 40); hn = p.tr('horn', 92, 44, 80); cl = p.tr('clar', 86, 70, 80)
    ch = p.tr('choir', 76, 64, 95); og = p.tr('organ', 70, 64, 90); vn = p.tr('slow', 66, 50, 80); tb = p.tr('trombone', 84, 76, 70)
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 43); B = 16 <= i < 28; C = i >= 28
        cell = [t[0], t[0] + 12, t[2], t[0] + 12, t[0], t[0] + 12, t[1], t[0] + 12]
        for k, q in enumerate(cell):
            acc = 100 if k == 0 else 88 if k == 4 else 70 if k % 2 == 0 else 58
            if not B:
                p.n(lo, q, o + k * .5, .3, acc, .003)
                p.n(va, q + 12, o + k * .5, .26, acc - 30, .003)
            else:
                p.n(va, q + 12, o + k * .5, .22, 34 if k % 2 == 0 else 26, .003)
        r = low(c, 33)
        if not B:
            for k in range(4):   # 低音管：每拍一下的齒輪
                p.n(bn, low(c, 45) + (0 if k % 2 == 0 else 12), o + k, .32, 74 if k % 2 == 0 else 54, .003)
            p.n(bs, r, o, 1.8, 82); p.n(bs, r, o + 2, 1.8, 70)
            p.hit(o, 'hammer', 108); p.hit(o, 'great', 92); p.hit(o + 2, 'hammer', 84)
            p.hit(o + 3, 'chain', 76)
            if i % 4 == 3:
                p.hit(o + 3.5, 'frame', 66); p.hit(o + 3, 'frame', 76)
        else:
            p.n(bs, r, o, 3.9, 34)
            if i % 2 == 0:
                p.hit(o, 'hammer', 56)
            if i % 4 == 3:
                p.hit(o + 2, 'chain', 60)
    p.ph(hn, 4, 74, "A3:.5 A3:.5 E4:3", "D4:1 C4:1 A3:2", "A3:.5 A3:.5 F4:3", "E4:2 B3:2")
    p.ph(hn, 8, 80, "A3:.5 A3:.5 E4:2 F4:1", "E4:4", "Bb3:.5 Bb3:.5 F4:3", "E4:4",
         "D4:.5 D4:.5 A4:3", "C4:.5 C4:.5 E4:3", "B3:.5 B3:.5 G#4:3", "E4:2 r:2")
    p.ph(cl, 16, 66, "E4:3 F4:1", "E4:4", "C4:3 D4:1", "C4:4", "A3:.5 A3:.5 C4:3", "F4:4", "D4:.5 D4:.5 F4:3", "A4:4",
         "F4:4", "D4:4", "B3:4", "B3:2 G#3:2")
    sustain(p, og, 16, 12, 30, 45, 2)
    # C：壓上來。長音線一路往上爬，力度跟著長
    climb = ('A4', 'Bb4', 'B4', 'C5', 'C#5', 'D5', 'C5', 'B4')
    for k, note in enumerate(climb):
        p.n(vn, note, (28 + k * 2) * 4, 7.8, 40 + k * 5, .02)
    for i in range(28, 44):
        c = p.chords[i]; g = (i - 28) / 15
        for q in tones(c, 52)[:3]:
            p.n(ch, q, i * 4, 3.95, int(30 + 44 * g), .03)
        for q in tones(c, 45)[:3]:
            p.n(og, q, i * 4, 3.95, int(32 + 36 * g), .02)
    p.ph(hn, 32, 92, "D4:.5 D4:.5 F4:2 A4:1", "D5:4", "B3:.5 B3:.5 E4:2 G#4:1", "B4:4",
         "C4:.5 C4:.5 A4:3", "B3:.5 B3:.5 G4:3", "A3:.5 A3:.5 F4:3", "G#3:.5 G#3:.5 E4:3",
         "D4:.5 D4:.5 F4:3", "D4:.5 D4:.5 Bb4:3", "B3:4", "E4:2 r:2")
    p.ph(tb, 36, 76, "A3:4", "G3:4", "F3:4", "E3:4", "F3:4", "F3:4", "E3:4", "E3:2 r:2")
    return p


def sort_clock():
    """巨大的鐘擺機芯：中提琴與大提琴的上下行固定音型，低音只踩一、三拍，合唱像念咒的長句。"""
    p = Piece(104, 4, 'Dm Dm Dm Dm Eb Eb Dm A Dm Dm Bb Bb Gm Gm A A '
                      'Dm Dm Dm Dm Bb Bb A A '
                      'Dm Dm Bb Bb Gm Gm Eb Eb Dm Bb Gm A Dm Eb A A', (0, 16, 24, 40), 'D minor', perc='in')
    va = p.tr('strings', 92, 74, 45, 'vla'); ce = p.tr('cello', 104, 54, 40); bn = p.tr('bassoon', 96, 40, 45)
    bs = p.tr('bass', 90, 64, 40); tu = p.tr('tuba', 70, 68, 50); ch = p.tr('choir', 82, 64, 95)
    og = p.tr('organ', 66, 64, 90); hn = p.tr('horn', 90, 46, 80); vl = p.tr('viola', 92, 60, 75, 'solo')
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 50); B = 16 <= i < 24
        cell = [t[0], t[1], t[2], t[1], t[0] + 12, t[2], t[1], t[2]]
        for k, q in enumerate(cell):
            if B and k % 2:
                continue
            v = 90 if k == 0 else 78 if k == 4 else 60
            p.n(va, q, o + k * .5, .3 if not B else .8, v - (34 if B else 0), .003)
            if not B:
                p.n(ce, q - 12, o + k * .5, .3, v - 6, .003)
        r = low(c, 34)
        if not B:
            p.n(bs, r, o, 1.4, 88); p.n(bs, r, o + 2, 1.4, 76)
            p.n(tu, r, o, .9, 72); p.n(tu, r, o + 2, .9, 60)
            p.n(bn, low(c, 46), o + 1, .35, 62, .003); p.n(bn, low(c, 46), o + 3, .35, 62, .003)
            p.hit(o, 'great', 100); p.hit(o, 'hammer', 80); p.hit(o + 2, 'hammer', 96)
            p.hit(o + 1, 'frame', 46); p.hit(o + 3, 'frame', 58)
            if i % 2:
                p.hit(o + 3, 'chain', 70)
        else:
            p.n(bs, r, o, 3.9, 30); p.hit(o, 'frame', 46)
            if i % 2:
                p.hit(o + 2, 'chain', 58)
    p.ph(hn, 4, 76, "D4:.5 D4:.5 A4:3", "F4:4", "Eb4:.5 Eb4:.5 G4:3", "Bb4:4", "A4:.5 A4:.5 F4:3", "E4:4")
    p.ph(hn, 10, 82, "D4:.5 D4:.5 Bb4:3", "A4:2 F4:2", "D4:.5 D4:.5 G4:3", "Bb4:2 G4:2", "A3:.5 A3:.5 E4:3", "C#4:4")
    p.ph(vl, 16, 80, "A4:3 Bb4:1", "A4:4", "F4:3 G4:1", "A4:4", "D4:.5 D4:.5 F4:3", "Bb4:4", "E4:4", "C#4:4")
    sustain(p, og, 16, 8, 28, 45, 2)
    for i in range(24, 40):
        g = (i - 24) / 15
        for q in tones(p.chords[i], 52)[:3]:
            p.n(ch, q, i * 4, 3.95, int(34 + 46 * g), .03)
        for q in tones(p.chords[i], 45)[:3]:
            p.n(og, q, i * 4, 3.95, int(30 + 34 * g), .02)
    p.ph(hn, 24, 90, "D4:.5 D4:.5 A4:3", "D5:4", "D4:.5 D4:.5 Bb4:3", "D5:4", "D4:.5 D4:.5 G4:3", "Bb4:4",
         "G4:.5 G4:.5 Bb4:3", "Eb4:4", "A4:.5 A4:.5 D5:3", "Bb4:4", "G4:.5 G4:.5 D5:3", "C#5:4",
         "D5:4", "Bb4:4", "A4:4", "E4:2 r:2")
    return p


def sort_press():
    """鐵工廠：低音鋼琴＋大提琴的八度重擊固定音型，低音管的短句；中段只剩豎琴低音與管風琴。"""
    p = Piece(120, 4, 'Cm Cm Cm Cm Db Db Cm G Cm Cm Ab Ab Fm Db G G '
                      'Cm Cm Cm Cm Ab Ab Fm Fm Db Db G G '
                      'Cm Cm Ab Ab Fm Fm G G Cm Db Cm Db Ab Fm G G Cm Db G G', (0, 16, 28, 48), 'C minor', perc='in')
    pn = p.tr('piano', 84, 60, 40); ce = p.tr('cello', 104, 52, 40); va = p.tr('strings', 82, 76, 45, 'vla')
    bn = p.tr('bassoon', 94, 44, 45); bs = p.tr('bass', 90, 64, 40); hn = p.tr('horn', 94, 48, 80); tb = p.tr('trombone', 86, 72, 70)
    og = p.tr('organ', 72, 64, 90); ch = p.tr('choir', 78, 64, 95); hp = p.tr('harp', 86, 56, 90)
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 48); B = 16 <= i < 28
        r = low(c, 36)
        if not B:
            for k in range(8):
                q = r + (12 if k in (2, 5, 7) else 0)
                p.n(pn, q, o + k * .5, .3, 92 if k == 0 else 74 if k == 4 else 54, .002)
                p.n(ce, q + 12, o + k * .5, .3, 90 if k == 0 else 74 if k == 4 else 56, .003)
                p.n(va, [t[0], t[0], t[1], t[0], t[0], t[2], t[0], t[1]][k] + 12, o + k * .5, .25, 56 if k % 4 == 0 else 40, .003)
            p.n(bs, r if r < 43 else r - 12, o, 3.6, 78)
            for k in (0, 1, 2, 3):
                p.hit(o + k, 'frame', 68 if k in (0, 2) else 44)
            p.hit(o, 'hammer', 110); p.hit(o, 'great', 84); p.hit(o + 2, 'hammer', 74)
            if i % 2:
                p.hit(o + 3, 'chain', 82)
        else:
            p.n(hp, t[0], o, 1.6, 70); p.n(hp, t[2], o + 1.5, 1.2, 46); p.n(hp, t[0] + 12, o + 3, 1, 52)
            if i % 2 == 0:
                p.hit(o, 'hammer', 50)
    p.ph(bn, 4, 84, "C3:.5 C3:.5 G3:1 r:2", "C3:.5 C3:.5 Ab3:1 r:2", "Db3:.5 Db3:.5 Ab3:1 r:2", "r:4",
         "C3:.5 C3:.5 G3:1 r:2", "B2:.5 B2:.5 D3:1 G3:2", leg=.7)
    p.ph(hn, 8, 82, "C4:.5 C4:.5 G4:3", "Eb4:4", "C4:.5 C4:.5 Ab4:3", "Eb4:4", "F4:.5 F4:.5 C5:3", "Db5:4", "B4:2 G4:2", "D4:2 r:2")
    p.ph(hn, 16, 56, "r:4", "G4:4", "r:4", "Eb4:4", "r:4", "C5:4", "r:4", "Ab4:4", "F4:.5 F4:.5 Ab4:3", "Db4:4", "D4:4", "B3:4")
    sustain(p, og, 16, 12, 32, 46, 3)
    for i in range(28, 48):
        g = (i - 28) / 19
        for q in tones(p.chords[i], 53)[:3]:
            p.n(ch, q, i * 4, 3.95, int(30 + 46 * g), .03)
        for q in tones(p.chords[i], 44)[:3]:
            p.n(og, q, i * 4, 3.95, int(30 + 36 * g), .02)
    p.ph(hn, 28, 92, "C4:.5 C4:.5 G4:3", "C5:4", "C4:.5 C4:.5 Ab4:3", "C5:4", "F4:.5 F4:.5 Ab4:3", "C5:4", "D5:4", "B4:4",
         "G4:.5 G4:.5 C5:3", "Db5:4", "G4:.5 G4:.5 Eb5:3", "Db5:4", "C5:4", "Ab4:4", "B4:4", "D5:4",
         "C5:4", "Ab4:4", "G4:4", "D4:2 r:2")
    p.ph(tb, 36, 74, "C3:4", "Db3:4", "Eb3:4", "Db3:4", "C3:4", "C3:4", "B2:4", "D3:4", "Eb3:4", "Db3:4", "D3:4", "D3:2 r:2")
    return p


# ------------------------------------------------------------------ 地圖室：星盤與未完成地圖的塔
def atlas_drone():
    """低弦持續音、稀疏的豎琴、中提琴主題；中段單簧管越飛越高；過門只剩撥弦（盲聽唯一稱讚的留白）。"""
    p = Piece(100, 3, 'Dm Dm Bb Dm Dm C Gm Am Dm Dm Bb F Gm Dm A A '
                      'F C Dm Am Bb F Gm A F C Dm Bb Gm Gm A A '
                      'Dm Dm Bb Bb Gm Gm A A '
                      'Dm Dm Bb Dm Dm C Gm Am Dm Dm Bb F Gm Dm A A', (0, 16, 32, 40, 56), 'D minor', drum=8, perc='in')
    dr = p.tr('cello', 78, 56, 80, 'drone'); db = p.tr('bass', 76, 68, 70); va = p.tr('viola', 104, 52, 80, 'solo')
    cl = p.tr('clar', 92, 72, 85); st = p.tr('slow', 52, 64, 95); hp = p.tr('harp', 92, 40, 95); hn = p.tr('horn', 58, 80, 110)
    for i, c in enumerate(p.chords):
        o = i * 3; t = tones(c, 50); C = 32 <= i < 40
        r = low(c, 36)
        p.n(db, r if r < 43 else r - 12, o, 2.98, 44 if C else 56, .03)
        p.n(dr, low(c, 45), o, 2.98, 36 if C else 50, .03)
        if not C:
            p.n(dr, fifth(c, low(c, 45)), o, 2.98, 40, .03)
        if C:
            if i % 2:
                p.n(hp, t[2], o + 1, 2, 40)
        elif i % 4 == 3:
            p.n(hp, t[0], o, 2.8, 62)
        else:
            p.n(hp, t[0], o, 2.6, 66); p.n(hp, t[2], o + 1, 1.8, 46)
            p.n(hp, t[0] + 12 if i % 2 else t[1] + 12, o + 2, 1.2, 42)
    sustain(p, st, 16, 16, 34, 53)
    sustain(p, st, 40, 16, 32, 53)
    theme = ["A3:.5 A3:.5 D4:2", "E4:2 F4:1", "F4:3", "E4:1 D4:2", "A3:.5 A3:.5 F4:2", "E4:2 C4:1", "D4:2 Bb3:1", "C4:3",
             "A3:.5 A3:.5 D4:2", "A4:3", "Bb4:2 A4:1", "A4:2 F4:1", "G4:.5 G4:.5 Bb4:2", "A4:2 F4:1", "E4:3", "C#4:3"]
    p.ph(va, 0, 72, *theme)
    p.ph(cl, 16, 76, "C4:.5 C4:.5 A4:2", "G4:3", "F4:2 A4:1", "E4:3", "D4:.5 D4:.5 Bb4:2", "A4:2 C5:1", "Bb4:2 G4:1", "C#5:3",
         "C5:.5 C5:.5 A4:2", "G4:2 E4:1", "F4:.5 F4:.5 D5:2", "D5:2 Bb4:1", "Bb4:.5 Bb4:.5 G4:2", "Bb4:2 G4:1", "A4:3", "E4:3")
    p.ph(va, 16, 50, "A3:3", "G3:3", "A3:3", "C4:3", "D4:3", "C4:3", "D4:3", "E4:3", "A3:3", "G3:3", "A3:3", "F3:3", "G3:3", "D4:3", "C#4:3", "C#4:3")
    p.ph(hp, 32, 70, "A4:.5 A4:.5 D5:2", "r:3", "F4:.5 F4:.5 Bb4:2", "r:3", "D4:.5 D4:.5 G4:2", "r:3", "E4:.5 E4:.5 A4:2", "r:3")
    p.ph(va, 40, 76, *theme)
    p.ph(cl, 40, 50, "F3:3", "A3:3", "Bb3:3", "A3:3", "F3:3", "G3:3", "Bb3:3", "A3:3", "F3:3", "F4:3", "F4:3", "C4:3", "D4:3", "D4:3", "C#4:3", "A3:3")
    sustain(p, hn, 48, 8, 34, 50, 2)
    for i in range(0, 56):   # 戰鬥以外的脈動：很遠的框鼓，只在 B 與再現
        if 16 <= i < 32 or i >= 40:
            p.hit(i * 3, 'frame', 40)
    return p


def atlas_lament():
    """G 小調慢三拍：英國管主題、豎琴往下的分解和弦、管風琴低踏板，像 crypt 的下沉低弦。"""
    p = Piece(92, 3, 'Gm Gm Eb Eb Cm Cm D D Gm F Eb D Cm Gm D D '
                     'Bb F Gm Dm Eb Bb Cm D Bb F Eb Eb Am7b5 Am7b5 D D '
                     'Gm Gm Eb Eb Cm Cm D D '
                     'Gm F Eb D Cm Gm D D', (0, 16, 32, 40, 48), 'G minor', drum=8, perc='in')
    og = p.tr('organ', 56, 64, 95, 'ped'); ce = p.tr('cello', 82, 54, 80); db = p.tr('bass', 74, 70, 70)
    hp = p.tr('harp', 94, 46, 95); ca = p.tr('coranglais', 92, 56, 85); va = p.tr('viola', 96, 74, 80, 'solo'); st = p.tr('slow', 54, 64, 95)
    for i, c in enumerate(p.chords):
        o = i * 3; t = tones(c, 50); C = 32 <= i < 40
        r = low(c, 34)
        p.n(db, r, o, 2.98, 56, .03)
        p.n(og, low(c, 43), o, 2.98, 34, .03)
        p.n(ce, low(c, 43), o, 2.95, 44, .03)
        seq = [t[2] + 12, t[1] + 12, t[0] + 12, t[2], t[1], t[0]]
        for k, q in enumerate(seq):
            if (C and k % 3) or (i < 16 and k % 2) or (i >= 40 and k % 2):
                continue
            p.n(hp, q, o + k * .5, 1.4, 58 - k * 3 + (10 if k == 0 else 0))
    sustain(p, st, 16, 16, 40, 52)
    theme = ["D4:.5 D4:.5 G4:2", "A4:2 Bb4:1", "G4:3", "Eb4:3", "C4:.5 C4:.5 Eb4:2", "G4:2 Eb4:1", "D4:3", "F#4:3",
             "D4:.5 D4:.5 Bb4:2", "A4:3", "G4:2 Bb4:1", "A4:3", "Eb4:.5 Eb4:.5 G4:2", "Bb4:2 G4:1", "F#4:3", "D4:3"]
    p.ph(ca, 0, 74, *theme)
    p.ph(va, 16, 78, "D4:.5 D4:.5 Bb4:2", "A4:3", "Bb4:2 D5:1", "D5:2 A4:1", "Bb3:.5 Bb3:.5 G4:2", "F4:3", "Eb4:2 G4:1", "F#4:3",
         "F4:.5 F4:.5 D5:2", "C5:3", "Bb4:2 G4:1", "Eb4:3", "C4:.5 C4:.5 A4:2", "C5:2 A4:1", "D5:3", "A4:3")
    p.ph(ca, 16, 50, "F4:3", "C4:3", "D4:3", "F4:3", "G4:3", "D4:3", "C4:3", "D4:3", "D4:3", "F4:3", "G4:3", "G4:3", "Eb4:3", "Eb4:3", "F#4:3", "F#4:3")
    p.ph(hp, 32, 72, "D4:.5 D4:.5 G4:2", "r:3", "G4:.5 G4:.5 Bb4:2", "r:3", "Eb4:.5 Eb4:.5 G4:2", "r:3", "A3:.5 A3:.5 D4:2", "r:3")
    p.ph(ca, 40, 68, "D4:.5 D4:.5 Bb4:2", "A4:3", "G4:3", "F#4:3", "Eb4:.5 Eb4:.5 G4:2", "D4:3", "D4:3", "A3:3")
    sustain(p, st, 40, 8, 32, 52)
    for i in range(16, 32):
        p.hit(i * 3, 'great', 36)
    return p


def atlas_setout():
    """想出發：E 小調，撥弦大提琴的三拍步伐，單簧管主題用模進一路往上，圓號在遠方回應。"""
    p = Piece(108, 3, 'Em Em C Em Am Em B B Em D C B Am C B B '
                      'G D Em Bm C G Am B G D Em C Am Am B B '
                      'Em Em C C Am Am B B '
                      'Em D C B Am C B B Em Em C C Am Am B B', (0, 16, 32, 40, 56), 'E minor', drum=8, perc='in')
    pz = p.tr('pizz', 98, 58, 60); dr = p.tr('cello', 70, 50, 80, 'drone'); db = p.tr('bass', 72, 72, 70)
    cl = p.tr('clar', 100, 62, 80); va = p.tr('viola', 88, 44, 80, 'solo'); hn = p.tr('horn', 66, 82, 110)
    hp = p.tr('harp', 80, 86, 95); st = p.tr('slow', 52, 64, 95)
    for i, c in enumerate(p.chords):
        o = i * 3; C = 32 <= i < 40; r = low(c, 40)
        p.n(db, r if r < 45 else r - 12, o, 2.9, 42 if C else 52, .03)
        p.n(dr, low(c, 47), o, 2.98, 34, .03)
        if not C:
            t = tones(c, 50)
            p.n(pz, t[0], o, .6, 76); p.n(pz, t[2], o + 1, .5, 50); p.n(pz, t[0] + 12, o + 2, .5, 56)
            if i % 2:
                p.n(hp, t[1] + 12, o + 1.5, 1.4, 40)
    sustain(p, st, 16, 16, 34, 54)
    sustain(p, st, 40, 16, 34, 54)
    theme = ["B3:.5 B3:.5 E4:2", "F#4:2 G4:1", "E4:3", "B4:3", "C4:.5 C4:.5 A4:2", "G4:2 E4:1", "F#4:3", "D#4:3",
             "E4:.5 E4:.5 B4:2", "A4:2 F#4:1", "G4:2 E4:1", "F#4:3", "C4:.5 C4:.5 E4:2", "G4:2 C5:1", "B4:3", "F#4:3"]
    p.ph(cl, 0, 74, *theme)
    p.ph(cl, 16, 80, "D4:.5 D4:.5 B4:2", "A4:3", "G4:2 B4:1", "F#4:3", "E4:.5 E4:.5 C5:2", "B4:3", "A4:2 C5:1", "B4:3",
         "G4:.5 G4:.5 D5:2", "D5:2 A4:1", "B4:.5 B4:.5 E5:2", "C5:3", "A4:.5 A4:.5 C5:2", "E5:2 C5:1", "B4:3", "D#5:3")
    sustain(p, hn, 20, 2, 46, 50, 2); sustain(p, hn, 28, 4, 46, 50, 2)
    p.ph(hn, 32, 80, "B3:.5 B3:.5 E4:2", "r:3", "C4:.5 C4:.5 G4:2", "r:3", "A3:.5 A3:.5 E4:2", "r:3", "B3:.5 B3:.5 F#4:2", "r:3")
    p.ph(va, 40, 80, "E4:.5 E4:.5 B4:2", "A4:3", "G4:3", "F#4:3", "C4:.5 C4:.5 E4:2", "G4:3", "F#4:3", "B3:3")
    p.ph(cl, 48, 72, *theme[:6], "B3:3", "D#4:3")
    for i in range(56):
        if not 32 <= i < 40:
            p.hit(i * 3, 'frame', 44 if i < 16 else 54)
            if 16 <= i < 32 or i >= 48:
                p.hit(i * 3 + 2, 'frame', 30)
    return p


# ------------------------------------------------------------------ 信使大廳：高聳、堆滿沒寄出的信
def hall_walk(perc='in'):
    """撥弦低音的中速步子、豎琴、遠處管風琴；中提琴問、大提琴與單簧管答；第三段抽薄再接回。"""
    p = Piece(92, 4, 'Dm Dm Gm Dm Bb F Gm A Dm C Bb A Gm Dm Asus A '
                     'Bb C Dm Dm Gm Bb Eb A Bb C F Dm '
                     'Gm Gm Dm Dm Bb Bb Asus A Dm Bb Asus A', (0, 16, 28, 40), 'D minor', perc=perc)
    pz = p.tr('pizz', 100, 62, 60, 'walk'); hp = p.tr('harp', 92, 42, 90); st = p.tr('slow', 52, 64, 90)
    va = p.tr('viola', 100, 56, 80, 'solo'); ce = p.tr('cello', 96, 74, 80); cl = p.tr('clar', 86, 50, 85); og = p.tr('organ', 46, 90, 115)
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 50); C = 28 <= i < 36; r = low(c, 38)
        if not C:
            walk = [r, t[1] - 12 if t[1] - 12 > r else t[1], fifth(c, r), r + 12]
            for k, q in enumerate(walk):
                p.n(pz, q, o + k, .5, 74 if k in (0, 2) else 56, .006)
            arp = [(0, t[0]), (.5, t[2]), (1.5, t[0] + 12), (2.5, t[1] + 12), (3, t[2])]
            for k, q in (arp if i % 2 == 0 else arp[::2]):
                p.n(hp, q, o + k, 1.6, 52)
            p.hit(o, 'frame', 34); p.hit(o + 2, 'frame', 26)
        else:
            for k, q in ((0, t[0]), (1, t[2]), (2, t[0] + 12)):
                p.n(hp, q, o + k, 2.5, 46)
    sustain(p, st, 0, 28, 32, 50)
    sustain(p, st, 36, 4, 32, 50)
    sustain(p, og, 8, 8, 30, 57, 3)
    sustain(p, og, 28, 8, 40, 50, 3)
    p.ph(va, 0, 74, "A3:.5 A3:.5 D4:2 E4:1", "F4:3 r:1", "G4:.5 G4:.5 Bb4:2 A4:1", "F4:3 r:1", "D4:.5 D4:.5 F4:2 D4:1", "C4:3 r:1",
         "Bb3:.5 Bb3:.5 D4:2 G4:1", "E4:4",
         "A3:.5 A3:.5 D4:2 E4:1", "G4:3 E4:1", "F4:.5 F4:.5 D4:3", "C#4:4", "D4:.5 D4:.5 G4:2 Bb4:1", "A4:3 F4:1", "D4:2 E4:2", "C#4:3 r:1")
    p.ph(ce, 16, 80, "D3:.5 D3:.5 F3:2 Bb3:1", "G3:3 E3:1", "F3:.5 F3:.5 A3:2 D4:1", "A3:4")
    p.ph(cl, 20, 74, "G4:.5 G4:.5 Bb4:2 D5:1", "D5:3 Bb4:1", "G4:.5 G4:.5 Bb4:2 Eb5:1", "C#5:4",
         "D5:.5 D5:.5 Bb4:2 F4:1", "E4:3 G4:1", "A4:.5 A4:.5 C5:2 A4:1", "D4:4")
    p.ph(ce, 20, 50, "Bb2:4", "D3:4", "Eb3:4", "E3:4", "F3:4", "G3:4", "F3:4", "D3:4")
    p.ph(hp, 28, 70, "D4:.5 D4:.5 G4:3", "r:4", "A4:.5 A4:.5 D5:3", "r:4")
    p.ph(cl, 32, 62, "r:4", "D4:.5 D4:.5 F4:3", "E4:4", "C#4:4")
    p.ph(va, 36, 70, "A3:.5 A3:.5 D4:2 E4:1", "F4:3 D4:1", "D4:4", "C#4:3 r:1")
    return p


def hall_descent():
    """crypt 的味道：低弦一路往下的嘆息低音、豎琴撥弦、大量留白；英國管的問句，遠處管風琴答。"""
    p = Piece(84, 4, 'Am Am G G F F E E Am C G D F Dm Esus E '
                     'C G Am Em F C Dm E '
                     'Am G F E Am G Dm E', (0, 16, 24, 32), 'A minor', drum=4, perc='in')
    ce = p.tr('cello', 92, 58, 80, 'line'); db = p.tr('bass', 82, 70, 70); hp = p.tr('harp', 96, 42, 95)
    ca = p.tr('coranglais', 90, 54, 90); og = p.tr('organ', 46, 90, 115); st = p.tr('slow', 54, 64, 95)
    va = p.tr('viola', 94, 72, 80, 'solo'); pz = p.tr('pizz', 84, 60, 70, 'step')
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 50); B = 16 <= i < 24; r = low(c, 40)
        p.n(ce, r, o, 3.95, 56, .03); p.n(db, r - 12 if r >= 45 else r, o, 3.95, 46, .03)
        p.n(pz, t[0], o, .5, 58); p.n(pz, t[2], o + 2, .5, 44)
        p.hit(o, 'frame', 24)
        if i % 2 == 0:
            for k, q in ((0, t[0]), (.5, t[1]), (1, t[2]), (2.5, t[0] + 12)):
                p.n(hp, q, o + k, 2.2, 60 - k * 5)
        else:
            p.n(hp, t[2], o + 1, 2.5, 44); p.n(hp, t[1], o + 3, 1, 36)
        if B:
            p.n(hp, t[0] + 12, o + 1.5, 1.5, 40); p.n(hp, t[1] + 12, o + 3.5, .8, 34)
    sustain(p, st, 8, 8, 30, 52)
    sustain(p, st, 16, 8, 46, 52)
    p.ph(ca, 0, 76, "E4:.5 E4:.5 A4:3", "r:4", "D4:.5 D4:.5 G4:3", "r:4", "C4:.5 C4:.5 F4:2 A4:1", "r:4", "B3:.5 B3:.5 E4:3", "G#4:4",
         "E4:.5 E4:.5 A4:2 B4:1", "C5:3 G4:1", "B4:.5 B4:.5 G4:3", "F#4:4", "F4:.5 F4:.5 A4:2 C5:1", "A4:3 F4:1", "E4:4", "G#4:3 r:1")
    p.ph(og, 0, 46, "r:4", "r:1 C4:1 B3:1 A3:1", "r:4", "r:1 B3:1 A3:1 G3:1", "r:4", "r:1 A3:1 G3:1 F3:1", "r:4", "B3:4")
    p.ph(va, 16, 82, "E4:.5 E4:.5 G4:2 C5:1", "B4:3 D4:1", "C4:.5 C4:.5 E4:2 A4:1", "G4:4",
         "A3:.5 A3:.5 C4:2 F4:1", "E4:3 G4:1", "F4:.5 F4:.5 A4:2 D5:1", "B4:4")
    p.ph(ca, 24, 68, "E4:.5 E4:.5 A4:3", "D4:4", "C4:.5 C4:.5 F4:3", "B3:4", "E4:.5 E4:.5 C5:3", "B4:4", "F4:.5 F4:.5 A4:3", "G#4:3 r:1")
    sustain(p, og, 24, 8, 30, 45, 2)
    return p


def hall_curious():
    """E 小調：豎琴八分音符像在高大的書架間走，低弦長音，低音域長笛（title 的配器）唱主題。"""
    p = Piece(96, 4, 'Em Em C C Am Am B B Em D C G Am C Bsus B '
                     'G D Em C Am Em F B G D C Am '
                     'Em Em C C Am F B B Em C Am B', (0, 16, 28, 40), 'E minor', perc='in')
    hp = p.tr('harp', 94, 44, 85); dr = p.tr('cello', 80, 68, 80, 'drone'); db = p.tr('bass', 76, 60, 70)
    fl = p.tr('flute', 98, 56, 90); st = p.tr('slow', 50, 64, 95); va = p.tr('viola', 88, 76, 85, 'solo')
    og = p.tr('organ', 42, 90, 115); pz = p.tr('pizz', 80, 50, 60)
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 50); C = 28 <= i < 36; r = low(c, 40)
        p.n(db, r - 12 if r >= 45 else r, o, 3.95, 50, .03); p.n(dr, r, o, 3.95, 42, .03)
        cell = [t[0], t[2], t[0] + 12, t[2], t[1], t[2], t[1] + 12, t[2]]
        for k, q in enumerate(cell):
            if C and k % 2:
                continue
            p.n(hp, q, o + k * .5, .9 if not C else 1.8, 56 if k in (0, 4) else 40)
        if not C:
            p.n(pz, t[0], o, .5, 54); p.n(pz, t[0], o + 2, .5, 46)
            p.hit(o, 'frame', 30); p.hit(o + 2, 'frame', 24)
    sustain(p, st, 8, 20, 32, 52)
    sustain(p, st, 36, 4, 34, 52)
    sustain(p, og, 28, 8, 40, 50, 3)
    theme = ["B3:.5 B3:.5 E4:2 F#4:1", "G4:3 r:1", "E4:.5 E4:.5 G4:2 C5:1", "B4:3 r:1", "A4:.5 A4:.5 C5:2 E4:1", "A4:3 r:1", "F#4:4", "D#4:3 r:1",
             "E4:.5 E4:.5 B4:2 C5:1", "A4:3 F#4:1", "G4:.5 G4:.5 E4:3", "D4:4", "C4:.5 C4:.5 E4:2 A4:1", "G4:3 E4:1", "F#4:4", "D#4:3 r:1"]
    p.ph(fl, 0, 72, *theme)
    p.ph(va, 16, 84, "D4:.5 D4:.5 G4:2 B4:1", "A4:3 F#4:1", "G4:.5 G4:.5 B4:2 E5:1", "C5:4", "C4:.5 C4:.5 E4:2 A4:1", "B4:3 G4:1",
         "A4:.5 A4:.5 C5:2 F4:1", "B4:4", "B3:.5 B3:.5 D4:2 G4:1", "F#4:3 A4:1", "E4:.5 E4:.5 G4:3", "A4:4")
    p.ph(hp, 28, 68, "B4:.5 B4:.5 E5:3", "r:4", "G4:.5 G4:.5 C5:3", "r:4")
    p.ph(fl, 32, 56, "E4:4", "A4:2 F4:2", "F#4:4", "D#4:4")
    p.ph(fl, 36, 68, "B3:.5 B3:.5 E4:2 F#4:1", "G4:3 E4:1", "A4:2 E4:2", "D#4:3 r:1")
    return p


# ------------------------------------------------------------------ 後三區守衛戰：同一個世界，從第一秒就危急
B2_B = 'Am Am F F C C B B Am Am Dm Dm Bb Bb B B Am F Bb B'


def battle2_b(p):
    """舊版 B 段（盲聽稱讚的鐘聲、低音、弦樂聚集）：音符照舊，只把踩鈸拿掉。"""
    lo = p.tr('strings', 96, 56, 45, 'low'); hn = p.tr('horn', 92, 46, 65); ch = p.tr('choir', 74, 64, 85)
    og = p.tr('organ', 40, 40, 70); bs = p.tr('bass', 92, 64, 35); tm = p.tr('timp', 104, 64, 55); vi = p.tr('strings', 96, 76, 60, 'vio')
    for i in range(20, 40):
        c = p.chords[i]; o = i * 4; r = bass(c, 40); u = tones(c, 64)
        for k in (0, 2.5):
            p.n(lo, r, o + k, 1.4 if k == 0 else 1.2, 78, .004)
        p.n(bs, r - (12 if r >= 43 else 0), o, 3.9, 74)
        for q in tones(c, 55):
            p.n(ch, q, o, 3.95, 46 if i < 32 else 56, .02)
        p.hit(o, 'great', 92); p.hit(o + 2, 'frame', 70)
        for k in range(8):
            p.n(og, u[k % 3], o + k * .5, .22, 34, .003)
        if i % 4 == 0:
            for k, l, v in ((0, .4, 84), (.5, .4, 84), (1, 1, 100)):
                p.n(tm, r, o + k, l, v, .003)
    theme = ["A3:.5 A3:.5 E4:3", "C4:2 E4:2", "F4:.5 F4:.5 C5:3", "A4:4", "G4:.5 G4:.5 C5:3", "E5:4", "D#5:3 B4:1", "F#4:4",
             "A4:.5 A4:.5 E5:3", "C5:4", "D5:.5 D5:.5 A5:3", "F5:4", "F5:.5 F5:.5 Bb5:3", "D5:4", "D#5:4", "F#5:4",
             "E5:.5 E5:.5 A5:3", "A5:2 F5:2", "D5:2 F5:2", "D#5:4"]
    p.ph(hn, 20, 90, *theme)
    p.ph(vi, 32, 58, *theme[12:])


def battle2_alarm():
    """A 警報：第一拍就是弦樂震音＋低銅管撞擊，半音階固定音型、三全音、合唱往上擠。
    C 風暴：B 段主題放大，弦樂十六分震音、大鼓每小節、低音半音往上爬，最後兩小節抽空接回。"""
    p = Piece(158, 4, 'Em Em Bb Bb Em Em F F Em Em Bb Bb C C Bdim Bdim Em F Bb B ' + B2_B +
              ' Em Em F F G G Ab Ab Am Am Bb Bb C C B B Em F B B', (0, 20, 40, 60), 'E minor', drum=4, perc='in')
    lo = p.tr('strings', 100, 54, 45, 'low'); va = p.tr('strings', 84, 80, 50, 'vla'); tr = p.tr('trem', 88, 70, 70)
    vi = p.tr('strings', 96, 76, 60, 'vio'); hn = p.tr('horn', 96, 46, 65); tb = p.tr('trombone', 96, 72, 60)
    br = p.tr('brass', 76, 56, 60); ch = p.tr('choir', 84, 64, 85); og = p.tr('organ', 70, 36, 75, 'pipes')
    bs = p.tr('bass', 94, 64, 35); tm = p.tr('timp', 108, 64, 55)
    battle2_b(p)
    for i in list(range(20)) + list(range(40, 60)):
        c = p.chords[i]; o = i * 4; r = bass(c, 40); t = tones(c, 52); C = i >= 40; end = i >= 58
        g = (i - 40) / 19 if C else i / 19
        # 低弦：3+3+2 的短弓，夾半音上鄰音（怪）
        for k in range(8):
            q = r + (1 if k in (2, 5) else 12 if k in (3, 7) else 0)
            if end and k > 3:
                continue
            p.n(lo, q, o + k * .5, .3, 100 if k in (0, 3, 6) else 62, .003)
        for k in range(16):   # 中提琴十六分：鋸齒往下
            if C or i >= 8:
                if end and k > 7:
                    break
                q = [t[2], t[1], t[0], t[2] - 1][k % 4] + (12 if C else 0)
                p.n(va, q, o + k * .25, .2, int((60 if k % 4 == 0 else 40) + 14 * g), .002)
        p.n(bs, r - (12 if r >= 43 else 0), o, 3.8 if not end else 1.8, 80)
        if i % 2 == 0:
            for q in (tones(c, 64)[0], tones(c, 64)[0] + 1 if not C else tones(c, 64)[1]):
                p.n(tr, q, o, 7.8, int(46 + 30 * g), .02)
        if C or i >= 12:
            for q in tones(c, 55)[:3]:
                p.n(ch, q, o, 3.95, int((56 if C else 40) + 30 * g), .03)
        if C:
            for q in tones(c, 45)[:3]:
                p.n(og, q, o, 3.95, int(38 + 30 * g), .02)
        # 大鼓與定音鼓「短短長」；沒有鼓組律動
        p.hit(o, 'great', 112 if i % 4 == 0 else 90)
        if C and not end:
            p.hit(o + 2, 'great', 74)
        if i % 2 == 0 or (C and i >= 52):
            for k, l, v in ((0, .4, 92), (.5, .4, 92), (1, 1, 112)):
                p.n(tm, r, o + k, l, v, .003)
                p.hit(o + k, 'frame', v - 30)
        if i % 4 == 3:
            for k in range(8):
                p.n(tm, r, o + 2 + k * .25, .24, 46 + k * 8, .003)
    # 第一拍的低銅管撞擊，之後每四小節一次
    for i in (0, 4, 8, 12, 16, 40, 44, 48, 52, 56):
        c = p.chords[i]; t = tones(c, 45)
        for q in (t[0], t[2], t[0] + 12):
            p.n(br, q, i * 4, 1.6, 108)
            p.n(tb, q, i * 4, 1.6, 100)
    p.ph(vi, 0, 92, "B4:4", "C5:4", "Bb4:.5 Bb4:.5 E5:3", "F5:4", "B4:.5 B4:.5 E5:3", "G5:4", "C5:.5 C5:.5 F5:3", "E5:2 Eb5:2")
    p.ph(hn, 8, 94, "E3:.5 E3:.5 B3:3", "C4:4", "F3:.5 F3:.5 Bb3:3", "E4:4", "G3:.5 G3:.5 C4:3", "E4:4", "F3:.5 F3:.5 B3:3", "D4:4",
         "E3:.5 E3:.5 E4:3", "F4:4", "F3:.5 F3:.5 F4:3", "D#4:4")
    p.ph(hn, 40, 100, "E4:.5 E4:.5 B4:3", "E5:4", "F4:.5 F4:.5 C5:3", "F5:4", "G4:.5 G4:.5 D5:3", "G5:4", "Ab4:.5 Ab4:.5 Eb5:3", "Ab5:4",
         "A4:.5 A4:.5 E5:3", "A5:4", "Bb4:.5 Bb4:.5 F5:3", "Bb5:4", "G5:4", "E5:4", "F#5:4", "D#5:4",
         "E5:4", "F5:4", "D#5:4", "B4:2 r:2")
    p.ph(tb, 41, 84, "B3:4", "A3:4", "C4:4", "B3:4", "D4:4", "C4:4", "Eb4:4", "C4:4", "E4:4", "D4:4", "F4:4", "E4:4", "G4:4", "F#4:4", "B3:4",
         "B3:4", "C4:4", "B3:4", "F#3:2 r:2")
    return p


def battle2_toccata():
    """A 管風琴減和弦的急促音型＋合唱尖塊＋低銅管；C 固定低音一路往上，合唱與圓號唱敲門主題。"""
    p = Piece(158, 4, 'Em Em Bdim Bdim Em Em C B Em Em F#o F#o C C Bdim Bdim Am F F B ' + B2_B +
              ' Am Am Am Am Bb Bb Bb Bb C C C C B B B B Em Bb Bdim B', (0, 20, 40, 60), 'E minor', drum=4, perc='in')
    lo = p.tr('cello', 104, 54, 45); og = p.tr('organ', 82, 40, 70, 'pipes'); vi = p.tr('strings', 92, 80, 60, 'high')
    hn = p.tr('horn', 98, 46, 65); tb = p.tr('trombone', 92, 72, 60); ch = p.tr('choir', 90, 64, 85)
    bs = p.tr('bass', 96, 64, 35); tm = p.tr('timp', 108, 64, 55); tu = p.tr('tuba', 76, 60, 50)
    battle2_b(p)
    for i in list(range(20)) + list(range(40, 60)):
        c = p.chords[i]; o = i * 4; r = bass(c, 40); t = tones(c, 52); C = i >= 40
        g = (i - 40) / 19 if C else i / 19
        if not C:
            for k in range(8):   # 管風琴八分：短短長的急促版
                q = [t[0] + 12, t[1] + 12, t[2], t[1] + 12, t[0] + 12, t[2], t[1], t[2]][k]
                p.n(og, q, o + k * .5, .3, 70 if k % 4 == 0 else 52, .003)
            for k in (0, .5, 1, 2, 2.5, 3):
                p.n(lo, r, o + k, .3 if k not in (1, 3) else .8, 104 if k in (0, 2) else 78, .003)
        else:
            step = ((i - 40) % 4)
            for k in range(8):
                p.n(lo, r + [0, 0, 3, 0, 0, 5, 3, 1][k] + (step == 3), o + k * .5, .32, 100 if k in (0, 3, 6) else 66, .003)
            for k in range(16):
                p.n(vi, [t[0], t[2], t[1], t[2]][k % 4] + 12, o + k * .25, .2, int(40 + 24 * g + (14 if k % 4 == 0 else 0)), .002)
        p.n(bs, r - (12 if r >= 43 else 0), o, 3.8, 82)
        if i % 4 in (0, 1) or C:
            for q in tones(c, 55)[:3]:
                p.n(ch, q, o, 3.9 if C else 1.4, int((50 if C else 68) + 28 * g), .02)
        p.hit(o, 'great', 112 if i % 4 == 0 else 92)
        if C:
            p.hit(o + 2, 'great', 70)
            p.n(tu, r - (12 if r >= 46 else 0), o, 1.6, 74)
        if i % 2 == 0:
            for k, l, v in ((0, .4, 94), (.5, .4, 94), (1, 1, 114)):
                p.n(tm, r, o + k, l, v, .003)
                p.hit(o + k, 'frame', v - 34)
        else:
            p.hit(o + 3, 'chain', 72)
    for i in (0, 4, 8, 12, 16, 40, 44, 48, 52, 56):
        t = tones(p.chords[i], 45)
        for q in (t[0], t[2], t[0] + 12):
            p.n(tb, q, i * 4, 2.4, 108)
    p.ph(hn, 4, 90, "B3:.5 B3:.5 E4:3", "G4:4", "E4:.5 E4:.5 G4:3", "F#4:4", "B3:.5 B3:.5 E4:3", "G4:4", "F#4:.5 F#4:.5 A4:3", "C5:4",
         "E4:.5 E4:.5 G4:3", "C5:4", "D4:.5 D4:.5 F4:3", "B4:4", "A4:.5 A4:.5 C5:3", "F4:4", "A4:4", "B4:4")
    p.ph(hn, 40, 100, "A3:.5 A3:.5 E4:3", "C4:4", "A4:.5 A4:.5 C5:3", "E5:4", "Bb3:.5 Bb3:.5 F4:3", "D4:4", "Bb4:.5 Bb4:.5 D5:3", "F5:4",
         "C4:.5 C4:.5 G4:3", "E4:4", "C5:.5 C5:.5 E5:3", "G5:4", "B3:.5 B3:.5 F#4:3", "D#4:4", "B4:.5 B4:.5 D#5:3", "F#5:4",
         "E5:4", "D5:4", "F5:4", "D#5:2 r:2")
    return p


# ------------------------------------------------------------------ 城門：拿掉高音木管，留住低弦斷奏
def gate(answer='clar'):
    """compose94.gate 的小改：雙簧管改成低音域單簧管／中提琴，高處震音改成大提琴低震音，
    弦樂主題裡超過 A5 的音降下來，管鐘拿掉。其餘（低弦斷奏、法國號、框鼓）照舊。"""
    p = Piece(96, 4, 'Dm Dm Bb C Dm Gm Asus A Dm Bb F C Gm Dm Asus A '
                     'Bb F C Dm Bb F Gm A Gm C F Bb Gm Dm Asus A '
                     'Dm Dm Bb Bb Gm Gm Asus A', (0, 8, 16, 24, 32, 40), 'D minor', drum=8, perc='post')
    lw = p.tr('pizz', 100, 60, 45, 'low'); bs = p.tr('bass', 78, 64, 55); st = p.tr('slow', 62, 64, 90)
    hn = p.tr('horn', 90, 44, 105); an = p.tr('clar' if answer == 'clar' else 'viola', 80 if answer == 'clar' else 90, 88, 110, 'answer')
    ce = p.tr('cello', 86, 72, 70); vi = p.tr('strings', 84, 52, 75, 'vio'); wind = p.tr('trem', 46, 64, 95); hp = p.tr('harp', 84, 84, 100)
    for i, c in enumerate(p.chords):
        o = i * 4; r = bass(c, 38); sec = 0 if i < 8 else 1 if i < 16 else 2 if i < 24 else 3 if i < 32 else 4
        fif = r + (6 if c == 'Bdim' else 7)
        if sec == 4:
            p.n(lw, r, o, .5, 60)
        else:
            for k, q, v in ((0, r, 82), (1, r, 60), (2, fif, 72), (2.5, r, 56), (3, fif, 62)):
                if sec == 0 and k == 2.5:
                    continue
                p.n(lw, q, o + k, .4, v)
        p.n(bs, r - (12 if r >= 43 else 0), o, 3.8, 50 if sec in (0, 4) else 62)
        for q in tones(c, 53):
            p.n(st, q, o, 3.95, 34 if sec in (0, 4) else 42 if sec == 1 else 50, .02)
        if (i < 4 or sec == 4) and i % 2 == 0:       # 風：改成大提琴音域的低震音
            for q in (tones(c, 50)[0], tones(c, 50)[-1]):
                p.n(wind, q, o, 7.8, 28 if i < 4 else 34, .03)
        if sec == 0 and i % 2 == 0:
            p.hit(o, 'frame', 60)
        if sec == 1:
            p.hit(o, 'frame', 74); p.hit(o + 2.5, 'frame', 52)
        if sec in (2, 3):
            p.hit(o, 'frame', 92 if sec == 3 else 80); p.hit(o + 2, 'frame', 70)
            if i % 4 == 0:
                p.hit(o, 'great', 70)
            if i % 4 == 3:
                for k in range(3):
                    p.hit(o + 2.5 + k * .5, 'frame', 62 + k * 10)
    p.ph(hn, 0, 66, "r:4", "A3:.5 A3:.5 D4:2 E4:1", "r:4", "r:4", "A3:.5 A3:.5 D4:1 F4:2", "r:4", "E4:3 r:1", "C#4:3 r:1")
    p.ph(an, 2, 52, "r:1 F4:.5 F4:.5 D4:2", "r:4")
    p.ph(ce, 8, 60, "D3:3 F3:1", "D3:2 F3:2", "A3:3 G3:1", "E3:4", "D3:2 G3:2", "F3:3 A3:1", "D3:4", "C#3:4")
    p.ph(hn, 8, 76, "A3:.5 A3:.5 D4:2 E4:1", "F4:3 D4:1", "r:4", "r:4", "r:4", "r:4", "A3:.5 A3:.5 D4:3", "E4:4")
    p.ph(an, 10, 70, "C4:.5 C4:.5 F4:2 E4:1", "G4:2 E4:2", "Bb3:.5 Bb3:.5 D4:2 G4:1", "F4:3 r:1")
    p.ph(vi, 16, 72, "D5:.5 D5:.5 F5:2 G5:1", "A5:3 F5:1", "G5:.5 G5:.5 E5:2 C5:1", "D5:4",
         "F4:.5 F4:.5 Bb4:2 A4:1", "A4:2 C5:2", "Bb4:.5 Bb4:.5 G4:2 D4:1", "E4:3 C#4:1", oct=-1)
    p.ph(vi, 16, 40, "D4:4", "C4:4", "E4:4", "F4:4", "D4:4", "C4:4", "D4:4", "C#4:4")
    p.ph(ce, 16, 70, "Bb2:4", "F3:4", "C3:4", "D3:4", "Bb2:4", "A2:4", "G2:4", "A2:4")
    p.ph(vi, 24, 80, "Bb3:.5 Bb3:.5 D4:2 G4:1", "E4:3 G4:1", "A3:.5 A3:.5 C4:2 F4:1", "D4:4",
         "G3:.5 G3:.5 Bb3:2 D4:1", "F4:2 A4:2", "D4:2 E4:2", "C#4:4")
    p.ph(an, 24, 74, "Bb4:.5 Bb4:.5 D5:2 G4:1", "E4:3 G4:1", "A4:.5 A4:.5 C5:2 F4:1", "D4:4",
         "G4:.5 G4:.5 Bb4:2 D5:1", "F4:2 A4:2", "D5:2 E4:2", "C#4:4")
    p.ph(hn, 24, 66, "D4:4", "E4:4", "C4:4", "D4:4", "D4:4", "D4:4", "D4:4", "E4:4")
    p.ph(ce, 24, 62, "G2:4", "C3:4", "F3:4", "Bb2:4", "G2:4", "D3:4", "A2:4", "A2:4")
    p.ph(hp, 33, 58, "A4:.5 A4:.5 D5:3", "r:4", "F4:.5 F4:.5 Bb4:3", "r:4", "D4:.5 D4:.5 G4:3", "r:4")
    p.ph(hn, 38, 54, "D4:4", "C#4:4")
    for k, v in ((2, 50), (2.5, 50), (3, 76)):
        p.hit(39 * 4 + k, 'frame', v)
    return p


# ------------------------------------------------------------------ 回信室：一問一答、大量留白，沒有尖高音
def reply(voice='harp'):
    """compose94.reply 重編：問句改豎琴／鋼琴（中音域），二重奏改單簧管＋中提琴，合唱改慢弦，
    管鐘與高音鋼片琴全拿掉；管風琴只留中低音、音量小（音準比較穩）。"""
    p = Piece(84, 4, 'Gm Gm Eb F Gm Cm Dsus D Gm Eb Cm D '
                     'Bb F Gm Eb Cm Gm Am7b5 D Eb Bb Cm D '
                     'Cm Cm Gm Gm Eb Am7b5 Dsus D', (0, 12, 24, 32), 'G minor', drum=8, perc='post')
    name = dict(harp='harp', piano='piano', cello='harp')[voice]
    ask = p.tr(name, 104 if voice != 'piano' else 86, 44, 100, 'ask'); og = p.tr('organ', 50, 84, 100)
    st = p.tr('slow', 56, 64, 95); bs = p.tr('bass', 72, 64, 60); ce = p.tr('cello', 78, 56, 90)
    cl = p.tr('clar', 90, 46, 100); va = p.tr('viola', 92, 82, 100, 'solo'); hp = p.tr('harp', 70, 60, 100, 'bed')
    for i, c in enumerate(p.chords):
        o = i * 4; t = tones(c, 50); B = 12 <= i < 24; C = i >= 24
        for q in t[:3]:
            p.n(st, q, o, 3.95, 42 if B else 32, .02)
        p.n(bs, bass(c), o, 3.8, 50)
        p.n(ce, bass(c) + 12 if bass(c) < 43 else bass(c), o, 3.9, 34, .03)
        if B:
            for k, q in enumerate((t[0], t[2], t[0] + 12, t[2])):
                p.n(hp, q, o + k, 1.6, 46 - k * 2)
        elif not C and i % 2 == 0:
            p.n(hp, t[0] - 12, o, 3, 36); p.n(hp, t[2] - 12, o + 2.5, 2, 28)
    p.ph(ask, 0, 74, "D4:.5 D4:.5 G4:3", "r:4", "Eb4:.5 Eb4:.5 G4:2 r:1", "r:4", "D4:.5 D4:.5 G4:1 Bb4:2", "r:4",
         "A3:.5 A3:.5 D4:3", "r:4", "G4:.5 G4:.5 Bb4:2 A4:1", "r:4", "Eb4:.5 Eb4:.5 C4:2 r:1", "r:4")
    p.ph(og, 0, 56, "r:4", "r:1 Bb3:1 A3:1 G3:1", "r:4", "A3:2 F3:2", "r:4", "G3:1.5 Eb3:.5 C3:2",
         "r:4", "F#3:4", "r:4", "G3:2 Eb3:2", "r:4", "D3:2 F#3:2")
    lead = cl if voice != 'cello' else ce
    down = 0 if voice != 'cello' else -1
    p.ph(lead, 12, 74, "D4:.5 D4:.5 F4:2 Bb4:1", "A4:3 r:1", "r:4", "r:4", "Eb4:.5 Eb4:.5 G4:2 C4:1", "D4:3 r:1", "r:4", "r:4",
         "G4:.5 G4:.5 Bb4:2 G4:1", "F4:2 D4:2", "Eb4:.5 Eb4:.5 G4:1 C4:2", "D4:4", oct=down)
    p.ph(va, 14, 66, "Bb3:.5 Bb3:.5 D4:2 G4:1", "G4:2 Eb4:2")
    p.ph(va, 18, 66, "C4:.5 C4:.5 Eb4:2 G4:1", "F#4:3 r:1")
    p.ph(og, 24, 46, "G3:4", "Eb3:4", "D3:4", "Bb2:4", "G3:4", "Eb3:4", "G3:4", "F#3:4")
    p.ph(ask, 24, 64, "r:4", "r:2 C4:.5 C4:.5 G4:1", "r:4", "r:2 D4:.5 D4:.5 Bb4:1", "r:4", "r:2 Eb4:.5 Eb4:.5 A4:1", "r:4", "r:2 A3:.5 A3:.5 D4:1")
    for b in (0, 12, 24):
        p.n(hp, tones(p.chords[b], 48)[0] - 12, b * 4, 4, 58)
    return p


# 編曲名 → (建構函式, ACE 說明)
COMMON = (', dark gothic castle game soundtrack, instrumental, low and middle register, warm mellow tone, soft gentle high end, '
          'deep stone hall reverb, acoustic orchestral instruments')
CAP = dict(
    sort='A huge ominous machine that never stops, relentless even eighth note ostinato on low cellos and bassoons, heavy iron hammer '
         'blows and rattling chains on the downbeats, low choir and pipe organ slowly pressing in, driving, menacing, serious, pushing forward' + COMMON,
    atlas='Moonlit tower of star charts and unfinished maps, slow minor key waltz, sustained low string drone, sparse plucked harp with long '
          'silences, solo viola and low clarinet melody, mysterious, vast, longing to set out on a journey' + COMMON,
    hall='A tall silent hall piled with unsent letters, plucked harp, low strings, a far away pipe organ, unhurried walking pulse, '
         'sparse, lonely but curious' + COMMON,
    battle2='Desperate gothic guardian battle, urgent and strange from the first second, fast short bowed strings and tremolo, great drum '
            'and timpani, low brass stabs, dark choir, french horn theme, rising into a storm' + COMMON,
    gate='Moonlit castle wall at night in the wind, low strings staccato marching steadily, distant french horn call, low clarinet and viola '
         'answer, soft frame drum, cello, lonely and brave' + COMMON,
    reply='An empty gallery of doors at night, a soft plucked question, a quiet low pipe organ answers, long silences, warm low strings, '
          'mellow clarinet and viola, uneasy, calm, hushed' + COMMON,
)
PIECES = {
    'sort-engine': sort_engine, 'sort-enginepost': lambda: sort_engine('post'), 'sort-clock': sort_clock, 'sort-press': sort_press,
    'atlas-drone': atlas_drone, 'atlas-lament': atlas_lament, 'atlas-setout': atlas_setout,
    'hall-walk': hall_walk, 'hall-descent': hall_descent, 'hall-curious': hall_curious,
    'battle2-alarm': battle2_alarm, 'battle2-toccata': battle2_toccata,
    'gate-clar': lambda: gate('clar'), 'gate-viola': lambda: gate('viola'),
    'reply-harp': lambda: reply('harp'), 'reply-piano': lambda: reply('piano'), 'reply-cello': lambda: reply('cello'),
}
SEEDS = {n: 950 + i for i, n in enumerate(PIECES)}


def build(name):
    random.seed(SEEDS[name])
    return PIECES[name]()


def meta(name):
    p = build(name)
    return dict(song=name.split('-')[0], bpm=p.bpm, bpb=p.bpb, bars=p.bars, key=p.key, sections=list(p.sections), drum=p.drum,
                perc=p.perc_mode, loop=round(p.loop, 4), caption=CAP[name.split('-')[0]])


def check(name, p):
    """音符不能超出一圈太多；回報每一軌最高音（旋律不該衝到 B5 以上）。"""
    end = max(n.end for t in p.song.m.instruments for n in t.notes)
    assert end <= p.loop + 1.0, (name, end, p.loop)
    return max(n.pitch for t in p.song.m.instruments for n in t.notes)


def main(out, names):
    from render94 import render, SR
    os.makedirs('mid', exist_ok=True)
    os.makedirs(out, exist_ok=True)
    info = {}
    for name in names or list(PIECES):
        p = build(name)
        top = check(name, p)
        beats = p.bars * p.bpb
        repeat(p.song, p.loop)
        p.song.m.write(f'mid/{name}.mid')
        seconds = 2 * p.loop + 6
        x = render(f'mid/{name}.mid', seconds)
        x = x / np.abs(x).max() * .8
        hits = [(b + beats * r, k, v) for r in range(3) for b, k, v in p.hits]
        perc = perc95.render(hits, seconds, 60 / p.bpm)[:len(x)] * .9
        if p.perc_mode == 'post':
            sf.write(f'{out}/{name}.perc.wav', perc, SR)
            sf.write(f'{out}/{name}.wav', x, SR)
        else:
            y = x + perc
            sf.write(f'{out}/{name}.wav', y / max(1, np.abs(y).max() / .9), SR)
        info[name] = meta(name)
        print(name, f'{p.bpm}bpm {p.bars}bars loop {p.loop:.1f}s top-note {top} hits {len(p.hits)} perc={p.perc_mode}')
    path = f'{out}/meta.json'
    old = json.load(open(path)) if os.path.exists(path) else {}
    old.update(info)
    json.dump(old, open(path, 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
