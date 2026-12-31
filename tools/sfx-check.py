#!/usr/bin/env python3
"""音效體檢：列出每個檔的長度、響度（250Hz 以上、最響 0.1 秒）、真峰值、起頭空白、直流偏移，超出範圍就回傳失敗。
怪的倒下聲（die-*.mp3）另查長度 0.6～1.3 秒（守衛 ≤1.8）。mp3 用 ffmpeg 解碼。

    python3 tools/sfx-check.py                檢查 assets/sfx94/
    python3 tools/sfx-check.py 路徑...        檢查指定的 wav／mp3（同樣依檔名分類）

響度範圍＝現有同類音效的平均 ±2 dB：腳步比 land；怪受傷比 light、foe-paper、foe-ink、foe-spell；
怪倒下比 kill；掉寶與金色信鬼比 loot-get、level-up。其他限制：真峰值 ≤ -1 dBTP、起頭空白 ≤ 10 毫秒、直流 < 0.002。
只用 numpy。
"""
import re, subprocess, sys, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = [  # (新檔名開頭的正規式, 名稱, 拿來比的現有音效)
    (r"step-", "腳步", ["land"]),
    (r"foe-[a-z]+-hurt", "怪受傷", ["light", "foe-paper", "foe-ink", "foe-spell"]),
    (r"die-", "怪倒下", ["kill"]),
    (r"hero-fall-", "玩家倒下人聲", ["kill"]),
    (r"(loot-rare|loot-legend|goldimp-)", "掉寶", ["loot-get", "level-up"]),
]
TOLERANCE, PEAK, LEAD_MS, DC = 2.0, -1.0, 10.0, 0.002
GUARD = r"die-(boss-|guard-|ink-|messenger-|nameless-)"  # 守衛版可以長到 1.8 秒


def load(path):
    if path.suffix == ".mp3":
        raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", "32000", "-"], capture_output=True, check=True).stdout
        return np.frombuffer(raw, "<i2").astype(float) / 32768, 32000, 1, 2
    with wave.open(str(path), "rb") as w:
        sr, ch, width = w.getframerate(), w.getnchannels(), w.getsampwidth()
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
    return (x.reshape(-1, ch).mean(1) if ch > 1 else x), sr, ch, width


def loud250(x, sr, win=0.1):
    M = 1 << int(np.ceil(np.log2(len(x) + sr)))
    f = np.fft.rfftfreq(M, 1 / sr)
    y = np.fft.irfft(np.fft.rfft(x, M) / np.sqrt(1 + (250 / np.maximum(f, 1e-3)) ** 8), M)[:len(x)]
    w = int(sr * win)
    y = np.concatenate([y, np.zeros(max(0, w - len(y)))])
    c = np.concatenate([[0], np.cumsum(y * y)])
    return 10 * np.log10(max((c[w:] - c[:-w]).max() / w, 1e-12))


def true_peak(x):
    X = np.fft.rfft(x)
    Y = np.zeros(len(x) * 2 + 1, complex)
    Y[:len(X)] = X
    return 20 * np.log10(max(np.abs(np.fft.irfft(Y, len(x) * 4) * 4).max(), 1e-9))


def reference(names):
    files = [f for n in names for f in sorted((ROOT / "assets" / "sfx9319").glob(f"{n}-[0-9].wav"))]
    return float(np.mean([loud250(*load(f)[:2]) for f in files]))


def main(argv):
    files = [Path(a) for a in argv] or sorted(p for p in (ROOT / "assets" / "sfx94").iterdir() if p.suffix in (".wav", ".mp3"))
    refs = {label: reference(names) for _, label, names in REFERENCE}
    print("基準（250Hz 以上 dBFS）：" + "　".join(f"{k} {v:.1f}±{TOLERANCE:.0f}" for k, v in refs.items()))
    print(f"{'檔案':<30}{'秒':>6}{'響度':>8}{'真峰值':>8}{'起頭ms':>8}{'直流':>9}{'KB':>6}")
    bad, total = [], 0
    for path in files:
        x, sr, ch, width = load(path)
        label = next((label for rx, label, _ in REFERENCE if re.match(rx, path.name)), None)
        nz = np.nonzero(np.abs(x) > 10 ** (-50 / 20))[0]
        lead = (nz[0] / sr * 1000) if len(nz) else len(x) / sr * 1000
        L, tp, dc, size = loud250(x, sr), true_peak(x), float(x.mean()), path.stat().st_size
        total += size
        why = []
        if label is None:
            why.append("沒有對照類別")
        elif abs(L - refs[label]) > TOLERANCE:
            why.append(f"響度差 {L - refs[label]:+.1f}")
        if tp > PEAK:
            why.append("峰值過高")
        if lead > LEAD_MS:
            why.append("起頭空白太長")
        if abs(dc) >= DC:
            why.append("直流偏移")
        if label == "怪倒下" and not 0.6 <= len(x) / sr <= (1.85 if re.match(GUARD, path.name) else 1.35):
            why.append("長度不對")
        if ch != 1 or width != 2 or sr < 32000:
            why.append("格式不是 16 位元單聲道 32kHz 以上")
        print(f"{path.name:<30}{len(x) / sr:6.2f}{L:8.1f}{tp:8.1f}{lead:8.1f}{dc:+9.4f}{size / 1024:6.0f}" + ("　✗ " + "、".join(why) if why else ""))
        if why:
            bad.append(path.name)
    print(f"共 {len(files)} 檔，{total / 1e6:.2f} MB；不合格 {len(bad)} 檔")
    return 1 if bad or not files else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
