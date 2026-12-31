"""v94 分區曲、第二守衛曲、戰鬥鼓層、三個短句（沿用 compose.py 的寫法與「敲門」動機）。

用法：python compose94.py                    → mid/<名>.mid（分區曲連放三遍，供參考音檔與 ACE）
      python compose94.py drums <名> <bpm>   → mid/drum-<名>.mid（照主曲實際速度，連放三遍取中段）
敲門＝短短長＋上行（問，停在懸著的音）。每首換樂器與和聲。"""
import os, random, sys
from compose import Song, GM, CH, N, tones, bass, pad

GM.update(bassoon=70, xylo=13)
CH.update({'Em': 'E G B', 'Cm': 'C Eb G', 'B': 'B D# F#', 'Bdim': 'B D F', 'Am7b5': 'A C Eb G'})

# 名稱 → (拍/分, 每小節拍數, 小節數, ACE 調性)
META = dict(gate=(96, 4, 40, 'D minor'), atlas=(108, 3, 56, 'D minor'), sort=(116, 4, 44, 'A minor'),
            reply=(84, 4, 32, 'G minor'), battle2=(158, 4, 60, 'E minor'))
# 鼓層：(每小節拍數, 鼓層小節數, 主曲小節數)；主曲小節數一定是鼓層小節數的整數倍
DRUMS = dict(gate=(4, 8, 40), search=(4, 8, 32), atlas=(3, 8, 56), sort=(4, 4, 44), reply=(4, 8, 32),
             explore=(4, 8, 40), crypt=(4, 8, 40))


def ph(s, tr, bar, bpb, v, *bars, oct=0, leg=.96):
    """每個字串剛好一小節；拍數不對就停下來，免得整首錯位。"""
    for i, text in enumerate(bars):
        start = (bar + i) * bpb
        end = s.mel(tr, text, start, v, oct, leg)
        assert abs(end - start - bpb) < 1e-6, (bar + i, text, end - start)


def gate():
    """月下城牆、風大：低弦撥奏行進，法國號遠遠地問，雙簧管在更遠處答。"""
    s = Song(96)
    low = s.tr('pizz', 100, 60, 45, 'low'); bs = s.tr('bass', 78, 64, 55); st = s.tr('slow', 62, 64, 90)
    hn = s.tr('horn', 90, 44, 105); ob = s.tr('oboe', 62, 88, 115); ce = s.tr('cello', 86, 72, 70)
    vi = s.tr('strings', 84, 52, 75, 'vio'); wind = s.tr('trem', 46, 64, 95); hp = s.tr('harp', 84, 84, 100)
    bell = s.tr('tbell', 56, 92, 110); dr = s.tr('drum', 62, 64, 70)
    chs = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Gm', 'Asus', 'A', 'Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'Asus', 'A',
           'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'Gm', 'A', 'Gm', 'C', 'F', 'Bb', 'Gm', 'Dm', 'Asus', 'A',
           'Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'Asus', 'A']
    assert len(chs) == 40
    s.chords = chs
    for i, c in enumerate(chs):
        o = i * 4; r = bass(c, 38); sec = 0 if i < 8 else 1 if i < 16 else 2 if i < 24 else 3 if i < 32 else 4
        fifth = tones(c, r + 5)[1] if tones(c, r + 5) else r + 7
        fifth = r + (6 if c == 'Bdim' else 7)
        if sec == 4:
            s.n(low, r, o, .5, 60)
        else:
            for k, p, v in ((0, r, 82), (1, r, 60), (2, fifth, 72), (2.5, r, 56), (3, fifth, 62)):
                if sec == 0 and k in (2.5,):
                    continue
                s.n(low, p, o + k, .4, v)
        s.n(bs, r - (12 if r >= 43 else 0), o, 3.8, 50 if sec in (0, 4) else 62)
        for p in tones(c, 53):
            s.n(st, p, o, 3.95, 34 if sec in (0, 4) else 42 if sec == 1 else 50, .02)
        # 風：開頭與過門的高處震音，兩小節一口氣
        if (i < 4 or sec == 4) and i % 2 == 0:
            for p in (tones(c, 69)[0], tones(c, 69)[-1]):
                s.n(wind, p, o, 7.8, 30 if i < 4 else 36, .03)
        # 框鼓：少量，只在段落需要推一下的地方
        if sec == 0 and i % 2 == 0:
            s.n(dr, 41, o, .3, 48)
        if sec == 1:
            s.n(dr, 41, o, .3, 58); s.n(dr, 41, o + 2.5, .3, 40)
        if sec in (2, 3):
            s.n(dr, 41, o, .3, 72 if sec == 3 else 62); s.n(dr, 43, o + 2, .3, 56); s.n(dr, 37, o + 3, .2, 34)
            if i % 4 == 3:
                for k, p in enumerate((45, 43, 41)):
                    s.n(dr, p, o + 2.5 + k * .5, .3, 50 + k * 8)
    # A1 號角遠遠地問
    ph(s, hn, 0, 4, 66, "r:4", "A3:.5 A3:.5 D4:2 E4:1", "r:4", "r:4", "A3:.5 A3:.5 D4:1 F4:2", "r:4", "E4:3 r:1", "C#4:3 r:1")
    ph(s, ob, 2, 4, 40, "r:1 F5:.5 F5:.5 D5:2", "r:4")
    # A2 大提琴接上，號角問全句、雙簧管答
    ph(s, ce, 8, 4, 60, "D3:3 F3:1", "D3:2 F3:2", "A3:3 G3:1", "E3:4", "D3:2 G3:2", "F3:3 A3:1", "D3:4", "C#3:4")
    ph(s, hn, 8, 4, 76, "A3:.5 A3:.5 D4:2 E4:1", "F4:3 D4:1", "r:4", "r:4", "r:4", "r:4", "A3:.5 A3:.5 D4:3", "E4:4")
    ph(s, ob, 10, 4, 56, "C5:.5 C5:.5 F5:2 E5:1", "G5:2 E5:2", "Bb4:.5 Bb4:.5 D5:2 G5:1", "F5:3 r:1")
    # B1 弦樂唱主題（敲門節奏）
    ph(s, vi, 16, 4, 72, "D5:.5 D5:.5 F5:2 G5:1", "A5:3 F5:1", "G5:.5 G5:.5 E5:2 C5:1", "D5:4",
       "F5:.5 F5:.5 Bb5:2 A5:1", "A5:2 C6:2", "Bb5:.5 Bb5:.5 G5:2 D5:1", "E5:3 C#5:1")
    ph(s, ce, 16, 4, 66, "Bb2:4", "F3:4", "C3:4", "D3:4", "Bb2:4", "A2:4", "G2:4", "A2:4")
    # B2 號角托底、弦樂再高一點
    ph(s, vi, 24, 4, 80, "Bb4:.5 Bb4:.5 D5:2 G5:1", "E5:3 G5:1", "A4:.5 A4:.5 C5:2 F5:1", "D5:4",
       "G4:.5 G4:.5 Bb4:2 D5:1", "F5:2 A5:2", "D5:2 E5:2", "C#5:4")
    ph(s, hn, 24, 4, 66, "D4:4", "E4:4", "C4:4", "D4:4", "D4:4", "D4:4", "D4:4", "E4:4")
    ph(s, ce, 24, 4, 62, "G2:4", "C3:4", "F3:4", "Bb2:4", "G2:4", "D3:4", "A2:4", "A2:4")
    s.n(bell, 'D4', 24 * 4, 4, 60); s.n(bell, 'D4', 16 * 4, 4, 48)
    # 過門：豎琴單音敲門，號角收在屬和弦上回到開頭
    ph(s, hp, 33, 4, 58, "A4:.5 A4:.5 D5:3", "r:4", "F4:.5 F4:.5 Bb4:3", "r:4", "D4:.5 D4:.5 G4:3", "r:4")
    ph(s, hn, 38, 4, 54, "D4:4", "C#4:4")
    for k, v in ((2, 46), (2.5, 46), (3, 66)):
        s.n(dr, 41, 39 * 4 + k, .3, v)
    return s


def atlas():
    """想出發去旅行：D 多利亞、三拍子；豎琴與揚琴分解和弦，單簧管旋律。"""
    s = Song(108)
    hp = s.tr('harp', 88, 40, 75); du = s.tr('dulcimer', 80, 88, 65); cl = s.tr('clar', 90, 60, 70)
    fl = s.tr('flute', 82, 52, 85); st = s.tr('slow', 46, 64, 80); pz = s.tr('pizz', 90, 64, 50, 'pbass')
    ce = s.tr('cello', 70, 74, 65); gl = s.tr('glock', 56, 96, 100); dr = s.tr('drum', 40, 64, 55)
    A = ['Dm', 'G', 'Dm', 'G', 'C', 'G', 'Am', 'Dm', 'Dm', 'G', 'F', 'C', 'Am', 'Em', 'G', 'Dm']
    B = ['F', 'C', 'G', 'Am', 'F', 'C', 'G', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'Em', 'G', 'G']
    Cc = ['Dm', 'Am', 'Dm', 'Am', 'C', 'G', 'Em', 'G']
    A2 = A[:-2] + ['G', 'G']
    chs = A + B + Cc + A2
    assert len(chs) == 56
    s.chords = chs
    for i, c in enumerate(chs):
        o = i * 3; t = tones(c, 50); thin = 32 <= i < 40
        arp = [t[0], t[1], t[2], t[0] + 12, t[2], t[1]]
        for k, p in enumerate(arp):
            if thin and k % 2:
                continue
            s.n(hp, p, o + k * .5, 1.2, 54 + (10 if k == 0 else 0) - (8 if thin else 0))
        if not thin:
            u = tones(c, 62)
            for k in (1, 2):
                s.n(du, u[1], o + k, .5, 46 if i < 40 else 54); s.n(du, u[2], o + k + .02, .5, 40 if i < 40 else 48)
        s.n(pz, bass(c), o, .9, 72)
        if i % 4 == 3 and not thin:
            s.n(pz, bass(c) + 7, o + 2, .7, 50)
        if 16 <= i < 32 or i >= 40:
            s.n(dr, 81, o, .3, 30); s.n(dr, 70, o + 1, .2, 28); s.n(dr, 70, o + 2, .2, 24)
        if i % 8 == 0:
            s.n(gl, t[0] + 24, o, 2, 46)
    pad(s, st, chs[:32], 0, 34, d=3)
    pad(s, st, chs[32:40], 96, 24, d=3)
    pad(s, st, chs[40:], 120, 40, d=3)
    mel_a = ["A4:.5 A4:.5 D5:2", "B4:1 D5:1 E5:1", "F5:2 E5:1", "D5:3", "G4:.5 G4:.5 C5:2", "D5:1 B4:1 G4:1", "C5:2 B4:1", "A4:3",
             "A4:.5 A4:.5 D5:2", "G5:2 F5:1", "A5:2 G5:1", "E5:3", "C5:.5 C5:.5 E5:2", "G5:2 E5:1", "D5:2 B4:1", "D5:3"]
    ph(s, cl, 0, 3, 68, *mel_a)
    ph(s, fl, 16, 3, 70, "C5:.5 C5:.5 F5:2", "G5:2 E5:1", "D5:1 G5:1 B5:1", "A5:3", "C5:.5 C5:.5 A5:2", "G5:1 E5:1 C5:1",
       "B4:2 D5:1", "D5:3", "E5:.5 E5:.5 A5:2", "G5:2 B4:1", "A4:1 C5:1 F5:1", "E5:2 G5:1", "F5:.5 F5:.5 A5:2", "B5:2 G5:1",
       "D5:3", "B4:2 r:1")
    ph(s, ce, 16, 3, 54, "A3:3", "G3:3", "G3:3", "E3:3", "A3:3", "G3:3", "D3:3", "B2:3",
       "C3:3", "B2:3", "C3:3", "G3:3", "A3:3", "G3:3", "B2:3", "D3:3")
    # 過門：揚琴獨奏敲門
    ph(s, du, 32, 3, 66, "A4:.5 A4:.5 D5:2", "E5:3", "D5:.5 D5:.5 F5:2", "E5:3", "G4:.5 G4:.5 C5:2", "D5:3", "B4:.5 B4:.5 E5:2", "D5:3")
    # 再現：單簧管加長笛高八度
    ph(s, cl, 40, 3, 74, *mel_a)
    ph(s, fl, 40, 3, 54, *mel_a, oct=1)
    return s


def sort():
    """機器停不下來：大鍵琴固定音型、木魚當齒輪、低音管跳音，偶爾打嗝（微幽默）。"""
    s = Song(116)
    hs = s.tr('harpsi', 72, 84, 40); pz = s.tr('pizz', 92, 60, 40, 'pbass'); bn = s.tr('bassoon', 94, 52, 55)
    cl = s.tr('clar', 80, 62, 60); mr = s.tr('marimba', 88, 40, 55); st = s.tr('slow', 30, 64, 70)
    xy = s.tr('xylo', 62, 90, 60); dr = s.tr('drum', 52, 70, 35)
    chs = ['Am', 'Am', 'E', 'E', 'Am', 'Dm', 'E', 'Am', 'Am', 'Am', 'E', 'E', 'F', 'Dm', 'E', 'E',
           'C', 'G', 'F', 'E', 'C', 'G', 'Dm', 'E', 'Am', 'G', 'F', 'E', 'Dm', 'Am', 'E', 'E',
           'Dm', 'Dm', 'Bb', 'Bb', 'F', 'F', 'Bdim', 'Bdim', 'E', 'E', 'E', 'E']
    assert len(chs) == 44
    s.chords = chs
    for i, c in enumerate(chs):
        o = i * 4; t = tones(c, 52); jam = i >= 32; hiccup = i in (7, 15, 23, 31)
        machine = not (32 <= i < 36 or i == 43)
        pat = [t[0], t[2], t[0] + 12, t[2], t[1], t[2], t[0] + 12, t[2]]
        if machine:
            for k, p in enumerate(pat):
                if hiccup and k >= 6:
                    continue
                s.n(hs, p, o + k * .5, .3, 62 if k % 2 == 0 else 48, .004)
        # 齒輪：木魚高低交替
        for k in range(8):
            if hiccup and k >= 6:
                continue
            s.n(dr, 76 if k % 2 == 0 else 77, o + k * .5, .1, 44 if k % 4 == 0 else 26, .003)
        if i != 43:
            s.n(pz, bass(c), o, .7, 74); s.n(pz, bass(c) + (6 if c == 'Bdim' else 7), o + 2, .6, 62)
            if i % 2:
                s.n(pz, bass(c) + 12, o + 3.5, .4, 48)
        if 16 <= i < 32 and i % 2 == 0:
            for p in tones(c, 55):
                s.n(st, p, o, 7.6, 30, .02)
    # A 低音管
    a1 = ["E3:.5 E3:.5 A3:1 r:2", "r:1 C4:.5 B3:.5 A3:1 r:1", "E3:.5 E3:.5 G#3:1 r:2", "r:1 B3:.5 G#3:.5 E3:1 r:1"]
    ph(s, bn, 0, 4, 76, *a1, "E3:.5 E3:.5 A3:1 C4:1 r:1", "D4:.5 D4:.5 F4:1 D4:1 r:1", "E4:.5 D4:.5 C4:.5 B3:.5 G#3:1 r:1",
       "A3:1 r:1 A2:1 r:1", leg=.6)
    ph(s, bn, 8, 4, 78, *a1, "F3:.5 F3:.5 A3:1 C4:2", "D3:.5 D3:.5 F3:1 A3:2", "G#3:.5 B3:.5 D4:.5 E4:.5 r:2",
       "E3:.5 F3:.5 F#3:.5 G3:.5 G#3:1 r:1", leg=.6)
    # B 單簧管
    ph(s, cl, 16, 4, 72, "G4:.5 G4:.5 C5:1 E5:1 G5:1", "D5:2 B4:1 G4:1", "A4:.5 A4:.5 C5:1 F5:2", "E5:2 B4:1 G#4:1",
       "E5:.5 E5:.5 G5:1 E5:1 C5:1", "B4:2 D5:2", "F5:.5 F5:.5 D5:1 A4:2", "B4:3 r:1",
       "A4:.5 A4:.5 C5:1 E5:1 A5:1", "G5:2 D5:2", "F5:.5 F5:.5 A5:1 C5:2", "B4:1 D5:1 G#4:2",
       "D5:.5 D5:.5 F5:1 A5:2", "E5:2 C5:2", "B4:.5 B4:.5 E5:1 G#5:2", "E5:2 r:2", leg=.85)
    ph(s, xy, 22, 4, 40, "r:3 A5:.25 B5:.25 C6:.25 D6:.25", "r:4", leg=.5)
    ph(s, xy, 30, 4, 44, "r:4", "r:2 E5:.25 G#5:.25 B5:.25 E6:.25 r:1", leg=.5)
    # 過門：機器卡一下、又重新啟動
    ph(s, mr, 32, 4, 72, "D4:.5 D4:.5 A4:1 r:2", "r:2 F4:.5 F4:.5 A4:1", "D4:.5 D4:.5 Bb4:1 r:2", "r:2 F4:.5 F4:.5 Bb4:1",
       "C4:.5 C4:.5 A4:1 r:2", "r:2 C5:.5 C5:.5 F5:1", "D4:.5 D4:.5 B4:1 r:2", "r:2 D5:.5 D5:.5 F5:1",
       "E4:.5 E4:.5 B4:1 r:2", "r:2 E5:.5 E5:.5 G#5:1", "E4:.5 E4:.5 B4:.5 E4:.5 E4:.5 B4:.5 E5:1", "r:4", leg=.7)
    ph(s, bn, 36, 4, 56, "F3:2 r:2", "F3:2 r:2", "B2:2 r:2", "B2:2 r:2", "E3:4", "E3:4", "E3:2 r:2", "r:2 E3:.5 D3:.5 B2:.5 G#2:.5", leg=.8)
    return s


def reply():
    """一開一關的迴廊：鋼片琴問（往上）、管風琴答（往下），留很多白。"""
    s = Song(84)
    ce = s.tr('celesta', 92, 44, 100); og = s.tr('organ', 62, 84, 100); op = s.tr('organ', 34, 64, 100, 'orgpad')
    st = s.tr('slow', 46, 64, 95); ch = s.tr('oohs', 52, 64, 100); bs = s.tr('bass', 72, 64, 60)
    fl = s.tr('flute', 80, 46, 100); ob = s.tr('oboe', 66, 82, 100); hp = s.tr('harp', 66, 56, 100)
    bell = s.tr('tbell', 50, 90, 115)
    chs = ['Gm', 'Gm', 'Eb', 'F', 'Gm', 'Cm', 'Dsus', 'D', 'Gm', 'Eb', 'Cm', 'D',
           'Bb', 'F', 'Gm', 'Eb', 'Cm', 'Gm', 'Am7b5', 'D', 'Eb', 'Bb', 'Cm', 'D',
           'Cm', 'Cm', 'Gm', 'Gm', 'Eb', 'Am7b5', 'Dsus', 'D']
    assert len(chs) == 32
    s.chords = chs
    for i, c in enumerate(chs):
        o = i * 4; t = tones(c, 50); B = 12 <= i < 24; C = i >= 24
        for p in t[:3]:
            s.n(op, p, o, 3.9, 36 if C else 28, .02)
        s.n(st, t[0] + 12, o, 3.95, 38 if B else 28, .02); s.n(st, t[2], o, 3.95, 34 if B else 24, .02)
        s.n(bs, bass(c), o, 3.8 if not B else 1.9, 52)
        if B:
            s.n(bs, bass(c) + (6 if c == 'Am7b5' else 7), o + 2, 1.8, 44)
            for p in tones(c, 57)[:3]:
                s.n(ch, p, o, 3.9, 34, .03)
            for k, p in enumerate((t[0], t[2], t[0] + 12, t[1] + 12)):
                s.n(hp, p, o + k, 1.6, 44 - k * 2)
        elif not C and i % 2 == 0:
            s.n(hp, t[0], o, 3, 38); s.n(hp, t[2], o + 2.5, 2, 30)
    ph(s, ce, 0, 4, 74, "D5:.5 D5:.5 G5:3", "r:4", "Eb5:.5 Eb5:.5 G5:2 r:1", "r:4", "D5:.5 D5:.5 G5:1 Bb5:2", "r:4",
       "A4:.5 A4:.5 D5:3", "r:4", "G5:.5 G5:.5 Bb5:2 A5:1", "r:4", "Eb5:.5 Eb5:.5 C5:2 r:1", "r:4")
    ph(s, og, 0, 4, 62, "r:4", "r:1 Bb4:1 A4:1 G4:1", "r:4", "A4:2 F4:2", "r:4", "G4:1.5 Eb4:.5 C4:2",
       "r:4", "F#4:4", "r:4", "G4:2 Eb4:2", "r:4", "D4:2 F#4:2")
    ph(s, fl, 12, 4, 66, "D5:.5 D5:.5 F5:2 Bb5:1", "A5:3 r:1", "r:4", "r:4", "Eb5:.5 Eb5:.5 G5:2 C5:1", "D5:3 r:1", "r:4", "r:4",
       "G5:.5 G5:.5 Bb5:2 G5:1", "F5:2 D5:2", "Eb5:.5 Eb5:.5 G5:1 C5:2", "D5:4")
    ph(s, ob, 14, 4, 60, "Bb4:.5 Bb4:.5 D5:2 G5:1", "G5:2 Eb5:2")
    ph(s, ob, 18, 4, 60, "C5:.5 C5:.5 Eb5:2 G5:1", "F#5:3 r:1")
    ph(s, og, 24, 4, 56, "G4:4", "Eb4:4", "D4:4", "Bb3:4", "G4:4", "Eb4:4", "G4:4", "F#4:4")
    ph(s, ce, 24, 4, 58, "r:4", "r:2 C5:.5 C5:.5 G5:1", "r:4", "r:2 D5:.5 D5:.5 Bb5:1", "r:4", "r:2 Eb5:.5 Eb5:.5 A5:1", "r:4", "r:2 A4:.5 A4:.5 D5:1")
    for b in (0, 12, 24):
        s.n(bell, tones(chs[b], 60)[0], b * 4, 4, 46)
    return s


def battle2():
    """地圖室、分揀室、回信室的守衛：更快更怪。A 不對稱重音、B 半拍寬句、C 全奏狂奔。"""
    s = Song(158)
    lo = s.tr('strings', 96, 56, 45, 'low'); vi = s.tr('strings', 96, 76, 60, 'vio'); so = s.tr('violin', 70, 72, 65)
    hs = s.tr('harpsi', 66, 90, 40); hn = s.tr('horn', 92, 46, 65); ch = s.tr('choir', 74, 64, 85)
    br = s.tr('brass', 70, 54, 60); xy = s.tr('xylo', 62, 96, 50); tm = s.tr('timp', 104, 64, 55); bs = s.tr('bass', 92, 64, 35)
    og = s.tr('organ', 40, 40, 70); d = s.tr('drum', 82, 64, 45)
    A = ['Em', 'Em', 'F', 'F', 'Em', 'Em', 'Bb', 'B', 'Am', 'F', 'Em', 'Em', 'C', 'Am', 'F', 'B', 'Em', 'F', 'Em', 'B']
    B = ['Am', 'Am', 'F', 'F', 'C', 'C', 'B', 'B', 'Am', 'Am', 'Dm', 'Dm', 'Bb', 'Bb', 'B', 'B', 'Am', 'F', 'Bb', 'B']
    Cc = ['Em', 'Bb', 'Em', 'Bb', 'Em', 'F', 'G', 'F', 'C', 'B', 'Am', 'G', 'F', 'F', 'B', 'B', 'Em', 'F', 'Bb', 'B']
    chs = A + B + Cc
    assert len(chs) == 60
    s.chords = chs
    for i, c in enumerate(chs):
        o = i * 4; r = bass(c, 40); u = tones(c, 64); sec = i // 20; end = i % 4 == 3
        if sec == 0:            # A：3+3+2 的歪重音
            for k in range(8):
                acc = k in (0, 3, 6)
                s.n(lo, r + (12 if k in (3, 7) else 0), o + k * .5, .34, 96 if acc else 52, .003)
            for k in (0, 1.5, 3):
                s.n(d, 36, o + k, .2, 90 if k == 0 else 66, .003)
            s.n(d, 38, o + 2, .2, 56, .003)
            for k in range(8):
                s.n(d, 37, o + k * .5, .1, 24 if k % 2 else 34, .003)
            if i % 2:
                for k in range(8):
                    s.n(hs, [u[0], u[1], u[2], u[1] + 12, u[2], u[1], u[0] + 12, u[2]][k], o + k * .5, .28, 54, .003)
            s.n(bs, r - (12 if r >= 43 else 0), o, 3.6, 70)
        elif sec == 1:          # B：半拍，寬、空、陰
            for k in (0, 2.5):
                s.n(lo, r, o + k, 1.4 if k == 0 else 1.2, 78, .004)
            s.n(bs, r - (12 if r >= 43 else 0), o, 3.9, 74)
            for p in tones(c, 55):
                s.n(ch, p, o, 3.95, 46 if i < 32 else 56, .02)
            s.n(d, 36, o, .3, 88, .003); s.n(d, 38, o + 2, .2, 64, .003)
            for k in range(4):
                s.n(d, 42, o + k + .5, .1, 34, .003)
            for k in range(8):   # 管風琴細碎的滴答，讓半拍不鬆掉
                s.n(og, u[(k % 3)], o + k * .5, .22, 34, .003)
        else:                   # C：全奏狂奔
            for k in range(8):
                s.n(lo, r + (12 if k % 2 else 0), o + k * .5, .3, 92 if k % 2 == 0 else 60, .003)
            for k in range(16):
                p = [u[0], u[1], u[2], u[0] + 12, u[2], u[1], u[0], u[2]][k % 8]
                if i % 2 == 0:
                    s.n(so, p, o + k * .25, .2, 58 if k % 4 else 74, .002)
                elif k % 2 == 0:
                    s.n(xy, p + 12, o + k * .25, .2, 56, .002)
            for k in (0, 1, 2, 3):
                s.n(d, 36, o + k, .2, 86 if k == 0 else 70, .003)
            for k in (1, 3):
                s.n(d, 38, o + k, .2, 68, .003)
            for k in range(8):
                s.n(d, 70, o + k * .5, .1, 30, .003)
            s.n(bs, r - (12 if r >= 43 else 0), o, 3.6, 76)
        if i % 4 == 0 or (sec == 2 and i % 2 == 0):   # 定音鼓「短短長」就是敲門
            for k, l, v in ((0, .4, 84), (.5, .4, 84), (1, 1, 100)):
                s.n(tm, r, o + k, l, v, .003)
        if end and sec != 1:
            for k, p in enumerate((48, 45, 43, 41)):
                s.n(d, p, o + 3 + k * .25, .2, 62 + k * 8, .003)
    ph(s, vi, 0, 4, 84, "B4:.5 B4:.5 E5:2 F5:1", "r:4", "C5:.5 C5:.5 F5:2 G5:1", "r:4", "B4:.5 B4:.5 E5:1 G5:2", "r:4",
       "D5:.5 D5:.5 F5:1 Bb5:2", "D#5:3 F#5:1", "C5:.5 C5:.5 E5:2 A5:1", "A4:.5 A4:.5 C5:2 F5:1", "G5:1.5 B5:1.5 E5:1", "r:4",
       "E5:.5 E5:.5 G5:1 C6:2", "C5:.5 C5:.5 E5:1 A5:2", "C5:1 F5:1 A5:2", "B4:.5 D#5:.5 F#5:.5 B5:.5 D#5:2",
       "B4:.5 B4:.5 E5:2 G5:1", "A5:2 C5:2", "G5:.5 F#5:.5 E5:1 B4:2", "D#5:4")
    theme = ["A3:.5 A3:.5 E4:3", "C4:2 E4:2", "F4:.5 F4:.5 C5:3", "A4:4", "G4:.5 G4:.5 C5:3", "E5:4", "D#5:3 B4:1", "F#4:4",
             "A4:.5 A4:.5 E5:3", "C5:4", "D5:.5 D5:.5 A5:3", "F5:4", "F5:.5 F5:.5 Bb5:3", "D5:4", "D#5:4", "F#5:4",
             "E5:.5 E5:.5 A5:3", "A5:2 F5:2", "D5:2 F5:2", "D#5:4"]
    ph(s, hn, 20, 4, 90, *theme)
    ph(s, vi, 32, 4, 62, *theme[12:], oct=0)
    for i in range(40, 60, 4):           # C：銅管每四小節敲一次門
        c = chs[i]; t = tones(c, 57)
        for k, l, v in ((0, .4, 80), (.5, .4, 80), (1, 2.6, 96)):
            s.n(br, t[0], i * 4 + k, l, v); s.n(br, t[2], i * 4 + k, l, v - 8)
    ph(s, hn, 58, 4, 90, "F4:2 Bb4:2", "B4:.5 B4:.5 D#5:3")
    return s


SONGS = dict(gate=gate, atlas=atlas, sort=sort, reply=reply, battle2=battle2)


# ---- 戰鬥鼓層：同速度、對準小節；只有打擊樂，單聲道 ----
def drum_layer(name, bpm):
    bpb, bars, _ = DRUMS[name]
    s = Song(bpm)
    d = s.tr('drum', 104, 64, 34)
    tm = s.tr('timp', 96, 64, 40)

    def hit(k, p, v, l=.2):
        s.n(d, p, k, l, v, .003)

    for i in range(bars):
        o = i * bpb; last = i == bars - 1; half = i % 4 == 3
        if name == 'gate':          # 行軍框鼓
            hit(o, 41, 108, .3); hit(o + 1.5, 41, 72, .3); hit(o + 2, 43, 96, .3); hit(o + 3, 45, 70)
            for k in (1, 3):
                hit(o + k, 37, 74)
            for k in range(8):
                hit(o + k * .5, 70, 46 if k % 2 == 0 else 30)
        elif name == 'search':      # 木魚與刷鼓，輕快
            hit(o, 36, 96); hit(o + 2.5, 36, 70)
            for k in (1, 3):
                hit(o + k, 38, 62); hit(o + k + .67, 76, 58)
            for k in range(4):
                hit(o + k, 70, 40); hit(o + k + .67, 70, 30)
            if half:
                hit(o + 3.33, 77, 66)
        elif name == 'atlas':       # 三拍鈴鼓與框鼓
            hit(o, 41, 104, .3); hit(o + 1, 54, 68); hit(o + 2, 54, 60); hit(o + 2.5, 37, 56)
            if i % 2:
                hit(o + 1.5, 43, 64, .3)
            for k in range(6):
                hit(o + k * .5, 70, 34)
        elif name == 'sort':        # 齒輪與鐵片
            hit(o, 36, 106); hit(o + 2, 36, 92); hit(o + 1, 38, 80); hit(o + 3, 38, 84)
            for k in range(8):
                hit(o + k * .5, 76 if k % 2 == 0 else 77, 62 if k % 2 == 0 else 46)
            if i % 2:
                hit(o + 3.5, 56, 58)
        elif name == 'reply':       # 低而遠的大鼓與定音鼓
            s.n(tm, N('G2'), o, 1.2, 82, .003); hit(o, 41, 92, .4); hit(o + 1, 37, 60); hit(o + 2.5, 41, 70, .3); hit(o + 3, 37, 66)
            hit(o + 3.5, 54, 40)
            for k in range(8):
                hit(o + k * .5, 70, 28)
            if half:
                s.n(tm, N('D2'), o + 3, .9, 70, .003)
        elif name == 'explore':     # 手鼓
            hit(o, 64, 104, .3); hit(o, 36, 80); hit(o + 1.5, 64, 74, .3); hit(o + 2.5, 64, 84, .3); hit(o + 3, 63, 88, .3)
            for k in (1, 3):
                hit(o + k, 54, 62)
            for k in range(8):
                hit(o + k * .5, 70, 36 if k % 2 == 0 else 24)
        elif name == 'crypt':       # 墓道：深鼓與骨頭敲擊
            hit(o, 41, 108, .4); hit(o + 2, 41, 84, .3); hit(o + 2.75, 43, 60, .3)
            for k in (1, 3):
                hit(o + k, 75, 66)
            hit(o + 1.75, 77, 48); hit(o + 3.5, 76, 52)
            for k in range(8):
                hit(o + k * .5, 70, 28)
        if half:
            top = bpb - 1
            for k, p in enumerate((45, 43, 41)):
                hit(o + top + k / 3, p, 66 + k * (10 if last else 6), .25)
    return s, bars * bpb


# ---- 短句（2～4 秒），同一個敲門動機 ----
def solved():
    s = Song(100)
    ce = s.tr('celesta', 92, 52, 80); hp = s.tr('harp', 70, 76, 85)
    s.mel(ce, "A5:.25 A5:.25 D6:.5 E6:.5 F#6:1.5", 0, 70)
    for k, p in enumerate(('D4', 'A4', 'D5', 'F#5')):
        s.n(hp, p, 1.5 + k * .09, 1.8, 52)
    return s


def legend():
    s = Song(104)
    hn = s.tr('horn', 100, 48, 75); st = s.tr('strings', 96, 64, 80); br = s.tr('brass', 66, 76, 70)
    bell = s.tr('tbell', 84, 90, 100); hp = s.tr('harp', 88, 40, 85); tm = s.tr('timp', 96, 64, 60)
    s.mel(hn, "A3:.5 A3:.5 D4:1 A4:1 F#4:2.5", 0, 92)
    for p in tones('D', 50) + tones('D', 62):
        s.n(st, p, 2, 3.4, 72)
    for p in tones('D', 57):
        s.n(br, p, 2, 3.0, 56)
    for k, p in enumerate(('D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6')):
        s.n(hp, p, 1.5 + k * .09, 2, 66)
    for k, l, v in ((0, .4, 84), (.5, .4, 84), (1, 1.5, 100)):
        s.n(tm, N('D2'), k, l, v)
    s.n(bell, 'D5', 2, 3.4, 84)
    return s


def lore():
    s = Song(96)
    fl = s.tr('flute', 90, 50, 85); mb = s.tr('mbox', 92, 82, 100); st = s.tr('slow', 62, 64, 90); hp = s.tr('harp', 72, 40, 85)
    s.mel(fl, "F5:.5 F5:.5 Bb5:1 C6:2", 0, 76)
    s.mel(mb, "r:1.5 D6:.25 F6:.25 Bb6:2", 0, 62)
    for p in tones('Bb', 55):
        s.n(st, p, 0, 3.6, 52)
    for k, p in enumerate(('Bb3', 'F4', 'Bb4', 'D5')):
        s.n(hp, p, k * .12, 2.6, 56)
    return s


JINGLES = dict(solved=solved, legend=legend, lore=lore)


def repeat(s, seconds, times=3):
    for i in s.m.instruments:
        base = list(i.notes)
        for r in range(1, times):
            i.notes += [type(n)(n.velocity, n.pitch, n.start + seconds * r, n.end + seconds * r) for n in base]


if __name__ == '__main__':
    os.makedirs('mid', exist_ok=True)
    if len(sys.argv) > 1 and sys.argv[1] == 'drums':
        name, bpm = sys.argv[2], float(sys.argv[3])
        random.seed(94)
        s, beats = drum_layer(name, bpm)
        repeat(s, beats * 60 / bpm)
        s.m.write(f'mid/drum-{name}.mid')
    else:
        for i, (name, make) in enumerate(SONGS.items()):
            random.seed(940 + i)
            s = make()
            bpm, bpb, bars, _ = META[name]
            length = bars * bpb * 60 / bpm
            end = max(n.end for t in s.m.instruments for n in t.notes)
            assert end <= length + 1.0, (name, end, length)
            repeat(s, length)
            s.m.write(f'mid/{name}.mid')
            print(name, 'bpm', bpm, 'bars', bars, 'loop', round(length, 3), 's')
        for i, (name, make) in enumerate(JINGLES.items()):
            random.seed(970 + i)
            make().m.write(f'mid/{name}.mid')
            print(name, 'jingle')
