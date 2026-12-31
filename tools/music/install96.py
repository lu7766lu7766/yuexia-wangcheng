"""把 v96 配樂與鼓層裝進遊戲。用法：python3 -I install96.py <repo> <主曲資料夾> <鼓層資料夾> <短句資料夾>
複製到 assets/bgm96/、更新 music.js 的 MUSIC 表與 sw.js「下載全部」清單。大廳與碼頭那首叫 explore（稿名 hub）。"""
import json, os, re, shutil, sys
repo, src, drums, short = sys.argv[1:5]
# 稿名 → (遊戲裡的名字, 播放時的有效響度 LUFS)
TRACKS = dict(title=('title', -26), hub=('explore', -31.3), gate=('gate', -31.3), hall=('hall', -31.3), atlas=('atlas', -31.3), sort=('sort', -31.3), reply=('reply', -31.3),
              search=('search', -31.3), gallery=('gallery', -31.3), giant=('giant', -31.3), rest=('rest', -32.5), battle=('battle', -26.2), battle2=('battle2', -26.2), boss=('boss', -26.2))
out = f'{repo}/assets/bgm96'; os.makedirs(out, exist_ok=True)
layers = json.load(open(f'{drums}/drums.json')); names = set()
text = open(f'{repo}/music.js').read(); table = json.loads(re.search(r'/\*MUSIC\*/(.*?)/\*MUSIC\*/', text, re.S)[1])
for k, (name, eff) in TRACKS.items():
    info = json.load(open(f'{src}/{k}.json')); shutil.copyfile(f'{src}/{k}.mp3', f'{out}/{name}.mp3'); names.add(f'{name}.mp3')
    row = dict(gain=round(10 ** ((eff - info['lufs']) / 20) / .63, 3), loop=info['loop'], dir='assets/bgm96/')
    if k in layers:
        shutil.copyfile(f'{drums}/drum-{k}.mp3', f'{out}/drum-{name}.mp3'); row['drum'] = layers[k]['drum']; names.add(f'drum-{name}.mp3')
    table[name] = row
stings = json.load(open(f'{short}/stings.json'))
for n, eff in dict(solved=-27, lore=-25, legend=-23, win=-23.5).items():         # 短句：蓋得過壓低後的主曲
    shutil.copyfile(f'{short}/{n}.mp3', f'{out}/{n}.mp3'); names.add(f'{n}.mp3')
    table[n] = dict(gain=round(10 ** ((eff - stings[n]['lufs']) / 20) / .63, 3), len=stings[n]['sec'], dir='assets/bgm96/')
names.add('drum-crypt.mp3')                                                      # 第 1 章主幹沿用 v94 的鼓層
assert set(os.listdir(out)) == names, set(os.listdir(out)) ^ names
text = re.sub(r'/\*MUSIC\*/.*?/\*MUSIC\*/', lambda m: '/*MUSIC*/' + json.dumps(table, separators=(',', ':')) + '/*MUSIC*/', text, count=1, flags=re.S)
open(f'{repo}/music.js', 'w').write(text)
sw = open(f'{repo}/sw.js').read(); sw = re.sub(r'  "assets/bgm96/[^\n]*\n', '', sw)
for f in re.findall(r'  "(assets/bgm(?:77|94)/[^"]+)",\n', sw):                    # 換掉的舊曲不再叫玩家下載
    if f not in {(i.get('dir') or 'assets/bgm77/') + n + '.mp3' for n, i in table.items()}: sw = sw.replace(f'  "{f}",\n', '')
anchor = '  "assets/bgm90/crypt.mp3",\n'; assert anchor in sw
open(f'{repo}/sw.js', 'w').write(sw.replace(anchor, anchor + ''.join(f'  "assets/bgm96/{f}",\n' for f in sorted(names)), 1))
print(len(names), '檔', round(sum(os.path.getsize(f'{out}/{f}') for f in names) / 1e6, 2), 'MB'); print(json.dumps({k: table[k].get('gain') for k in table}))
