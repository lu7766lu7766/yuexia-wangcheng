"""真實樂器取樣器：把 MIDI 音符用 VSCO 2 CE 與 VCSL 的錄音彈出來（兩套都是 CC0，Versilian Studios）。

GM 音色庫聽起來像電子琴，是盲聽最常被扣分的地方。短音用跳弓／短奏的錄音，長音用帶抖音的長音，太長就在穩定段交叉循環。
用法：SMP=<取樣資料夾> …；play(pretty_midi, 秒數) → (立體聲陣列, 沒有取樣、要交給 GM 的樂器)"""
import glob, os, re
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt

SR = 48000
ROOT = os.environ.get('SMP', '')
V, C = 'vsco/', 'vcsl/'
ORG = C + 'Aerophones/Edge-blown Aerophones/Pipe Organ/'
# 名稱：(長音資料夾, 短音資料夾或 None, 放開後的尾巴秒數, 可循環, 最低音, 最高音)
KIT = dict(
    vln=(V + 'Strings/Violin Section/susVib', V + 'Strings/Violin Section/Spic', .16, True), vla=(V + 'Strings/Viola Section/susvib', V + 'Strings/Viola Section/spic', .16, True),
    vc=(V + 'Strings/Cello Section/susvib', V + 'Strings/Cello Section/spic', .18, True), cb=(V + 'Strings/Solo Contrabass/SusVib', V + 'Strings/Solo Contrabass/Spic', .18, True),
    solo=(V + 'Strings/Solo Violin/Arco Vib', V + 'Strings/Solo Violin/spic', .14, True),
    tvn=(V + 'Strings/Violin Section/Trem', None, .2, True), tva=(V + 'Strings/Viola Section/trem', None, .2, True), tvc=(V + 'Strings/Cello Section/trem', None, .2, True),
    pvn=(V + 'Strings/Violin Section/Pizz', None, .5, False), pva=(V + 'Strings/Viola Section/pizz', None, .5, False), pvc=(V + 'Strings/Cello Section/pizzT', None, .5, False), pcb=(V + 'Strings/Solo Contrabass/Pizz', None, .5, False),
    harp=(V + 'Strings/Harp', None, 1.6, False), horn=(V + 'Brass/F Horn/sus', V + 'Brass/F Horn/stac', .16, True), tbn=(V + 'Brass/Tenor Trombone/sus', V + 'Brass/Tenor Trombone/stac', .16, True), tuba=(V + 'Brass/Tuba/sus', None, .16, True),
    oboe=(V + 'Woodwinds/Oboe/Vib', None, .12, True), clar=(V + 'Woodwinds/Clarinet/susLong', None, .12, True), bsn=(V + 'Woodwinds/Bassoon/vib', None, .12, True), flute=(V + 'Woodwinds/Flute/susvib', None, .12, True),
    organ=(ORG + 'Loud', None, .22, True), pedal=(ORG + 'Loud Pedal', None, .25, True), soft=(ORG + 'Quiet', None, .22, True), softped=(ORG + 'Quiet Pedal', None, .25, True),
    harpsi=(C + 'Chordophones/Zithers/Harpsichord, French/Sustains', None, .12, False), bell=(C + 'Idiophones/Struck Idiophones/Tubular Bells 1', None, 3.5, False), timp=(C + 'Membranophones/Struck Membranophones/Timpani 1/Hit', None, .9, False))
NAMES = dict(zip('C C# D D# E F F# G G# A A# B'.split(), range(12)))
BANK = {}
TIMP = {'1': 41.5, '2': 46.55, '3': 49.47, '4': 52.02, '5': 47.6}


def load(path):
    x, sr = sf.read(path, always_2d=True, dtype='float32')
    x = np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]
    if sr != SR:
        g = np.gcd(sr, SR); x = resample_poly(x, SR // g, sr // g, axis=0)
    m = np.abs(x).max(1); k = int(.004 * SR); e = np.convolve(m, np.ones(k) / k, 'same')
    a = int(np.argmax(e > e.max() * .1)); return x[max(0, a - int(.006 * SR)):].astype(np.float32)


def octave(x, midi):
    """檔名的八度各家標法不同：用自相關找出真正的八度，順便量音準（音分）。"""
    m = x[:, 0] + x[:, 1]; m = m[int(.12 * SR):int(.12 * SR) + 24000]
    if len(m) < 6000: return 0, 0, 0
    m = m - m.mean(); n = len(m); F = np.fft.rfft(m, 2 * n); ac = np.fft.irfft(np.abs(F) ** 2)[:n] / (np.arange(n, 0, -1)); ac /= ac[0] + 1e-12
    best = []
    for k in (-1, 0, 1, 2):
        f = 440 * 2 ** ((midi + 12 * k - 69) / 12); lo, hi = int(SR / f * .965), int(SR / f * 1.035) + 2
        if hi >= n: continue
        j = lo + int(np.argmax(ac[lo:hi])); best.append((k, ac[j], 1200 * np.log2(SR / j / f)))
    top = max(b[1] for b in best); k, r, c = [b for b in best if b[1] > top * .9][-1]
    return k, r, c


def bank(folder):
    if folder in BANK: return BANK[folder]
    raw = []
    for p in sorted(glob.glob(glob.escape(os.path.join(ROOT, folder)) + '/*.wav')):
        b = os.path.basename(p)[:-4]; m = re.search(r'_([A-G]#?)(-?\d)(?:_|$)', b)
        t = re.match(r'Timpani(\d)_Hit_v(\d)', b)
        if t: raw.append([p, TIMP[t[1]], int(t[2])]); continue                # 定音鼓檔名沒有音高，用頻譜量的主音
        if not m: continue
        v = re.search(r'_vl?(\d)', b); d = re.search(r'_(pp|p|mp|mf|f|ff)(?:_|$)', b)
        raw.append([p, NAMES[m[1]] + 12 * (int(m[2]) + 1), int(v[1]) if v else ['pp', 'p', 'mp', 'mf', 'f', 'ff'].index(d[1]) + 1 if d else 1])
    votes = []; data = []
    for p, n, v in raw:
        x = load(p); k, r, c = (0, 0, 0) if n != int(n) else octave(x, n); data.append((x, c))
        if r > .6: votes.append(k)
    off = int(np.median(votes)) * 12 if votes else 0; out = {}
    for (p, n, v), (x, c) in zip(raw, data):
        a = int(.1 * SR); body = x[a:a + SR] if len(x) > a + 4000 else x; x = x / (np.sqrt((body ** 2).mean()) + 1e-9) * .1
        x /= max(1, np.abs(x).max() / .9); out.setdefault(n + off, {}).setdefault(v, []).append((x, c if abs(c) < 45 else 0))
    print(f'  {folder}: {len(raw)} 檔，八度 {off:+d}，音域 {min(out)}～{max(out)}', flush=True); BANK[folder] = out; return out


def pick(folder, p, vel, rr):
    b = bank(folder); key = min(b, key=lambda q: (abs(q - p), q > p)); lay = sorted(b[key]); v = lay[min(len(lay) - 1, int(vel / 128 * len(lay)))]
    s = b[key][v]; x, c = s[rr % len(s)]; return x, p - key - c / 100


def shift(x, semi, want):
    """變調＋不夠長時在穩定段循環（交叉淡入 0.25 秒）。"""
    r = 2 ** (semi / 12); n = len(x); need = int(want * r) + 8
    if need > n and n > SR:
        a, b = int(n * .32), int(n * .82); f = min(int(.25 * SR), (b - a) // 3); w = np.sqrt(np.linspace(0, 1, f))[:, None]
        seg = x[a:b]; y = [x[:b - f]]; tail = x[b - f:b]
        while sum(map(len, y)) < need:
            y.append(tail * w[::-1] + seg[:f] * w); y.append(seg[f:-f]); tail = seg[-f:]
        x = np.concatenate(y); n = len(x)
    pos = np.arange(min(want, int((n - 2) / r))) * r; i = pos.astype(int); t = (pos - i)[:, None].astype(np.float32)
    a, b, c, d = x[np.maximum(i - 1, 0)], x[i], x[np.minimum(i + 1, n - 1)], x[np.minimum(i + 2, n - 1)]
    return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))


def route(prog, p):
    """GM 音色編號＋音高 → [(樂器, 音量)]"""
    if prog in (48, 49): return [('vln', 1)] if p >= 62 else [('vla', .8), ('vln', .5)] if p >= 57 else [('vla', .6), ('vc', .7)] if p >= 50 else [('vc', 1)] if p >= 38 else [('cb', .9), ('vc', .4)]
    if prog == 44: return [('tvn', 1)] if p >= 60 else [('tva', 1)] if p >= 50 else [('tvc', 1)]
    if prog == 45: return [('pvn', 1)] if p >= 60 else [('pva', 1)] if p >= 50 else [('pvc', 1)] if p >= 38 else [('pcb', 1)]
    if prog == 19: return [('organ', 1)] if p >= 48 else [('pedal', 1)]
    if prog == 20: return [('soft', 1)] if p >= 48 else [('softped', 1)]
    if prog == 61: return [('horn', .8), ('tbn', .45)] if p <= 67 else [('horn', 1)]
    one = {6: 'harpsi', 40: 'solo', 41: 'vla', 42: 'vc', 43: 'cb', 46: 'harp', 47: 'timp', 57: 'tbn', 58: 'tuba', 60: 'horn', 68: 'oboe', 69: 'oboe', 70: 'bsn', 71: 'clar', 73: 'flute', 74: 'flute', 14: 'bell'}
    return [(one[prog], 1)] if prog in one else []


GAIN = dict(harpsi=.95, bell=.8, harp=1.0, organ=.75, pedal=.95, soft=.7, softped=.9, timp=1.3, cb=1.25, solo=.85, oboe=.7, flute=.75, clar=.8, bsn=.85, horn=.95, tbn=.8, tuba=.9, tvn=.8, tva=.85, tvc=.9, pvn=1.1, pva=1.1, pvc=1.2, pcb=1.3)


def play(midi, seconds, short=.24):
    out = np.zeros((int(seconds * SR) + 6 * SR, 2), np.float32); rest = []; rr = {}
    for ins in midi.instruments:
        cc = {c.number: c.value for c in ins.control_changes}; vol = (cc.get(7, 100) / 127) ** 1.6; pan = cc.get(10, 64) / 127
        if not route(ins.program, 60) and not route(ins.program, 45): rest.append(ins); continue
        notes = sorted(ins.notes, key=lambda k: (k.start, k.pitch)); slur = set()
        for a, b in zip(notes, notes[1:]):                                  # 單旋律、前一音剛好接上、音高不同 → 連弓，不重新起音
            if -.02 < b.start - a.end < .09 and a.pitch != b.pitch: slur.add(id(b))
        for k in notes:
            for name, mix in route(ins.program, k.pitch):
                sus, st, rel, loop = KIT[name]; d = k.end - k.start; use = st if st and d < short else sus
                rr[use, k.pitch] = i = rr.get((use, k.pitch), -1) + 1
                x, semi = pick(use, k.pitch, k.velocity, i)
                if abs(semi) > 14: continue
                leg = use == sus and loop and id(k) in slur
                if leg: x = x[int(.075 * SR):]
                hold = d + rel if use == sus else max(d, .3) + rel; y = shift(x, semi, int(hold * SR)).copy(); n = len(y)
                if n < 64: continue
                r = min(n, int(rel * SR)); y[-r:] *= np.cos(np.linspace(0, np.pi / 2, r))[:, None] ** (1.5 if loop else 2.2); a = min(n, int((.05 if leg else .012 if use == sus and loop else .002) * SR)); y[:a] *= np.linspace(0, 1, a)[:, None]
                if loop and use == sus and d > .7: y *= (.82 + .18 * np.sin(np.linspace(.25, np.pi - .35, n)))[:, None]      # 長音有呼吸
                g = (k.velocity / 100) ** 1.5 * vol * mix * GAIN.get(name, 1); s = int(max(0, k.start - (.03 if loop and use == sus else 0)) * SR); e = min(len(out), s + n)
                out[s:e] += y[:e - s] * g * np.array([np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2)], np.float32) * 1.3
    return out[:int(seconds * SR)], rest


def drums(events, seconds, spb):
    """打擊：大鼓、框鼓、鐵砧用錄音，鐵鏈用 perc95 的合成。"""
    import perc95
    M = C + 'Membranophones/Struck Membranophones/'; grab = lambda pat: [load(p) for p in sorted(glob.glob(os.path.join(glob.escape(ROOT), pat)))]
    lp = lambda f, L: [sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x, axis=0) for x in L]
    big = grab(M + 'Bass Drum 2/bassdrum_hit_f*.wav') or grab(M + 'Bass Drum 2/bassdrum_hit_*.wav')
    kit = dict(great=lp(3500, big), frame=lp(4200, grab(M + 'Frame Drum/HDrumL_Hit_*.wav')), hammer=lp(3600, grab(C + 'Idiophones/Struck Idiophones/Anvil/*_v[12]_*.wav')))
    print('  打擊', {k: len(v) for k, v in kit.items()}, flush=True); lev = dict(great=.95, frame=.6, hammer=.3); ln = dict(great=1.8, frame=.9, hammer=.8)
    out = np.zeros((int(seconds * SR) + 3 * SR, 2)); r = np.random.default_rng(9)
    for b, k, v in events:
        if k == 'chain': continue
        L = kit[k]; x = L[int(r.integers(len(L)))][:int(ln[k] * SR)]; x = x / np.abs(x).max(); n = len(x); f = np.ones(n); q = min(n, int(.25 * SR)); f[-q:] = np.linspace(1, 0, q)
        s = max(0, int(b * spb * SR)); out[s:s + n] += x[:len(out) - s] * f[:len(out) - s, None] * (v / 110) ** 1.7 * lev[k]
    return out[:int(seconds * SR)] + perc95.render([e for e in events if e[1] == 'chain'] or [(0, 'chain', 1)], seconds, spb)[:int(seconds * SR)] * .5
