"""把挑好的母帶放進 assets/bgm94/，改 music.js 的 MUSIC 表與 sw.js 的離線清單。

用法：python install94.py <repo> <候選資料夾> gate=gate_c70_s31 atlas=… sort=… reply=… battle2=…
之後跑 drums94.py（鼓層與短句），再跑一次本檔（不帶挑選）補短句增益與清單。"""
import json, os, re, shutil, sys
from master import lufs
from compose94 import DRUMS, JINGLES

# 實際播放時的響度（音樂音量 70% 時，LUFS）：分區曲比照信使大廳的 search，battle2 比照 battle
EFFECTIVE = dict(gate=-31.3, atlas=-31.3, sort=-31.3, reply=-31.3, battle2=-26.2, solved=-27.0, legend=-23.0, lore=-25.0)

repo, cand = sys.argv[1], sys.argv[2]
picks = dict(a.split('=') for a in sys.argv[3:])
os.makedirs(f'{repo}/assets/bgm94', exist_ok=True)
path = f'{repo}/music.js'
text = open(path).read()
table = json.loads(re.search(r'/\*MUSIC\*/(.*?)/\*MUSIC\*/', text, re.S).group(1))


def gain(name, file):
    return round(10 ** ((EFFECTIVE[name] - lufs(file)[0]) / 20) / .63, 3)


for name, label in picks.items():
    out = f'{repo}/assets/bgm94/{name}.mp3'
    shutil.copy(f'{cand}/{label}.mp3', out)
    info = json.load(open(f'{cand}/{label}.json'))
    table[name] = dict(gain=gain(name, out), loop=round(info['loop'], 3), dir='assets/bgm94/')
    print(name, label, table[name])
for name, (_, bars, total) in DRUMS.items():
    if name in table:
        table[name]['drum'] = total // bars
for name in JINGLES:
    out = f'{repo}/assets/bgm94/{name}.mp3'
    if os.path.exists(out):
        sec = float(json.load(open('drums.json'))[name]['sec'])
        table[name] = dict(gain=gain(name, out), len=round(sec, 2), dir='assets/bgm94/')
text = re.sub(r'/\*MUSIC\*/.*?/\*MUSIC\*/', lambda m: '/*MUSIC*/' + json.dumps(table, separators=(',', ':')) + '/*MUSIC*/', text, count=1, flags=re.S)
open(path, 'w').write(text)

# sw.js：只進「下載全部」清單，不進首次載入
sw = f'{repo}/sw.js'
text = open(sw).read()
text = re.sub(r'  "assets/bgm94/[^\n]*\n', '', text)
anchor = '  "assets/bgm90/crypt.mp3",\n'
assert anchor in text
files = sorted(f for f in os.listdir(f'{repo}/assets/bgm94') if f.endswith('.mp3'))
text = text.replace(anchor, anchor + ''.join(f'  "assets/bgm94/{f}",\n' for f in files), 1)
open(sw, 'w').write(text)
print(len(files), 'files,', sum(os.path.getsize(f'{repo}/assets/bgm94/{f}') for f in files), 'bytes')
