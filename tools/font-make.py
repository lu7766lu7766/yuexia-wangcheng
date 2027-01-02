"""重做介面用的粗明體（assets/hd98/font/wangcheng-serif-900.woff2）：只留遊戲用到的字，檔案才小。
   什麼時候要跑：tests/font-v97.test.cjs 說「字型缺字」的時候。
   用法：python3 tools/font-make.py 下載來的NotoSerifTC.ttf   （需要 fonttools、brotli）
   字型來源：Google Fonts 的 Noto Serif TC（OFL 授權，授權書放在同一個資料夾）。
   已上線的檔案不可以覆蓋：上線後要重做，請把 OUT 換成新的資料夾，並改 ui-v97.css 與 sw.js 的路徑。"""
import os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools import subset
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets/hd98/font/wangcheng-serif-900')
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
files = [f for f in re.findall(r'<script\b[^>]*?\ssrc="([^"?]+)', html) if 'phaser' not in f]
def body(t): return re.sub(r'/\*.*?\*/|<!--.*?-->', '', t, flags=re.S)
text = ''.join([body(html)] + [body(open(os.path.join(ROOT, f), encoding='utf-8').read()) for f in files])
font = TTFont(sys.argv[1]); have = font.getBestCmap()
chars = {c for c in text if ord(c) >= 0x2000 or 0xA0 <= ord(c) < 0x2000} | {chr(i) for i in range(32, 127)}
missing = ''.join(sorted(c for c in chars if ord(c) not in have and ord(c) >= 0x3400 and ord(c) < 0xFB00))
if missing: print('來源字型就沒有的字：', missing)
chars = ''.join(sorted(c for c in chars if ord(c) in have))
opt = subset.Options(); opt.hinting = False; opt.layout_features = []; opt.name_IDs = [0, 1, 2, 13, 14]
s = subset.Subsetter(opt); s.populate(text=chars); s.subset(font)
font = instantiateVariableFont(font, {'wght': 900}); scale_upem(font, 500)  # 座標取到 1/500 字寬，肉眼看不出差別，檔案少一成
font.flavor = 'woff2'; font.save(OUT + '.woff2')
open(OUT + '.txt', 'w', encoding='utf-8').write(chars)
print(len(chars), '字', os.path.getsize(OUT + '.woff2') // 1024, 'KB')
