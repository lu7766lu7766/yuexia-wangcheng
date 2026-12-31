#!/usr/bin/env python3
"""v94 怪物倒下聲的原始素材：用 MOSS-SoundEffect v2.0（Apache-2.0）在 Colab 免費或既有額度的 T4 產生。

    colab new -s foe --gpu T4
    colab upload -s foe tools/sfx94-moss.py /content/sfx94-moss.py
    colab exec -s foe 執行 `python sfx94-moss.py`（背景跑，看 /content/moss.log 到 ALLDONE）
    colab download -s foe /content/mossfoe.tgz ...   用完 colab stop -s foe

同一組文字與種子可重做出同樣的素材。疊層與收尾在 tools/sfx94-die.py。
每段再用 CLAP（laion/clap-htsat-unfused）量「像自己、不像別人」的分數，只拿來排序挑選。
"""
import json, os, subprocess, sys, time

ROOT, OUT = '/content/MOSS-TTS', '/content/mossfoe'
STYLE = ", dark gothic horror game sound effect, dry close recording, no music"
# 名稱: (秒, 文字, CLAP 用的短描述)
PROMPTS = {
    # 整段倒下
    "skeleton": (2.5, "A human skeleton collapses, many dry bones crack and clatter onto a stone floor, a heavy skull thuds, small bone fragments roll and settle", "bones collapsing and clattering"),
    "bonepile": (2.0, "A short heap of animal bones drops on stone, a few hollow bone knocks", "a small pile of bones dropping"),
    "gargoyle": (2.5, "A stone statue cracks sharply and breaks apart, heavy chunks of rock crash on the floor, small pebbles scatter", "stone statue breaking apart"),
    "grimoire": (2.0, "A huge heavy old book slams shut with a loud thump and drops onto a stone floor, loose paper pages flutter down", "heavy book slamming shut and pages fluttering"),
    "ink": (2.5, "A giant slime monster melts and collapses into a thick gooey puddle, heavy wet splat, slow viscous bubbles popping", "thick slime splat and bubbles"),
    "inkslime": (2.0, "A slime blob splats and flattens on stone, sticky wet squelch, several small bubbles popping", "sticky slime squelch with bubbles"),
    "raven": (2.0, "A raven gives one short hoarse caw, then its body drops to the ground with a soft thud and a weak wing flap", "a crow caws once and falls"),
    "ghost": (2.5, "A long breathy human sigh being sucked away into silence, airy whispering exhale fading out", "a breathy human sigh fading away"),
    "spider": (2.0, "A large beetle shell is crushed underfoot, crunchy exoskeleton squish, then tiny legs skitter and twitch", "crunchy insect squashed, skittering legs"),
    "rollbug": (2.0, "A heavy stone ball rolls briefly and cracks open with a hard shell crunch", "rolling stone ball cracking open"),
    "merman": (2.0, "A big wet fish slaps heavily onto a stone floor, water splashes, a deep throat gurgle", "wet body splash and gurgle"),
    "imp": (1.8, "A tiny goblin creature lets out a high shrill dying screech", "shrill goblin screech"),
    "clockwork": (2.5, "A wind-up clockwork machine breaks apart, a metal spring shoots out with a twang, small gears roll and clink on the floor", "clockwork spring breaking and gears rolling"),
    "mimic": (2.5, "A wooden crate is smashed apart, splintering planks, then many gold coins spill and ring on stone", "wooden chest smashed and coins spilling"),
    "armor": (2.5, "A knight in full plate armor collapses onto a stone floor, heavy armor plates clatter and settle", "armor collapsing on stone"),
    "portrait": (2.0, "A wooden picture frame smashes on the floor and canvas cloth is ripped apart", "picture frame breaking and fabric tearing"),
    "golem": (2.8, "A huge stone golem crumbles into a heap of boulders, deep heavy rockslide", "rocks crumbling in a rockslide"),
    "giantbone": (3.0, "A giant skeleton monster collapses, huge heavy bones crash one after another onto stone with deep booming thuds", "giant bones crashing down"),
    "headless": (3.0, "A giant stone body topples and hits the ground with a massive deep thud, an iron lantern clanks and its glass shatters", "massive body fall with lantern glass breaking"),
    # 招牌層
    "whimper": (1.5, "A large dog gives one short sad dying whimper", "a dog whimpering"),
    "bowsnap": (1.2, "A taut bowstring snaps with one sharp vibrating twang", "bowstring twang"),
    "paper": (2.0, "Many loose paper sheets and parchment scraps flutter and rustle down", "paper rustling and fluttering"),
    "coins": (2.0, "A handful of coins spills and rings on a stone floor", "coins spilling"),
    "spring": (1.5, "A coiled metal spring pops loose with a bouncing boing twang", "metal spring twang"),
    "cloth": (1.5, "Thick canvas cloth is torn apart quickly", "fabric ripping"),
    "bubbles": (2.0, "Slow thick mud bubbles popping one by one", "thick bubbles popping"),
    "flap": (1.5, "Large bird wings flap weakly twice and stop", "weak wing flapping"),
    "gurgle": (1.5, "A creature gurgles water in its throat", "wet gurgling throat"),
    "hiss": (1.5, "A large snake gives a short angry hiss", "snake hiss"),
    "thud": (1.5, "One very heavy deep body impact on a stone floor, low boom", "deep heavy thud"),
    "crack": (1.2, "A single sharp loud crack of stone splitting", "sharp stone crack"),
    # 第二批：第一批認不出來的招牌聲
    "caw": (1.5, "A crow cawing loudly twice, harsh hoarse caw caw", "a crow cawing"),
    "yelp": (1.3, "A dog yelps in pain and then whines", "a dog yelping and whining"),
    "goblin": (1.5, "A small goblin creature shrieks and cackles in a squeaky high pitched voice", "squeaky goblin voice shrieking"),
    "rattle": (2.0, "A bag of dry bones dumped onto a stone floor, loose bones rattling and clacking", "dry bones rattling"),
    "arrow": (1.2, "A wooden bow releases an arrow with a loud string twang and a whoosh", "bow shooting an arrow"),
    "wings": (1.5, "A big bird flapping its wings frantically, feathers rustling", "bird wings flapping"),
    "fishflop": (1.8, "A large live fish flopping and slapping on wet stone, water splashing", "fish flopping in water"),
    "gargle": (1.8, "A man gargling water deep in the throat", "gargling water"),
    "shield": (2.0, "A heavy round stone shield drops onto a stone floor, clunks and wobbles until it lies still", "heavy shield dropping and wobbling"),
    "stoneroll": (1.8, "A heavy stone ball rolling across a stone floor, grinding rumble", "stone ball rolling"),
    "shell": (1.2, "Stepping on a big crunchy beetle, one crisp wet shell crunch", "crunching a beetle shell"),
    "rocks3": (2.0, "Three separate heavy rocks falling one after another onto a stone floor, three distinct impacts", "three rocks dropping one by one"),
    "pageflip": (1.8, "Pages of an old book flipping and fluttering rapidly", "book pages flipping"),
    "rip": (1.5, "Ripping a large sheet of fabric in one long loud tear", "long fabric tear"),
    "frame": (1.8, "A wooden picture frame drops and snaps, pieces of wood bouncing on the floor", "wooden frame dropping and snapping"),
    "squish": (1.8, "A giant insect is squashed flat, juicy crunch and squelch", "squashing a big bug"),
    "lantern": (1.6, "An iron lantern crashes on the floor and its glass shatters", "lantern glass shattering"),
    "bookslam": (1.2, "A heavy book slammed shut hard, one single dull thump with a puff of paper", "book slamming shut"),
}
SEEDS = 6


def setup():
    if not os.path.exists(ROOT):
        subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/OpenMOSS/MOSS-TTS.git', ROOT], check=True)
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'importlib_resources', 'pydub', 'sounddevice', 'flatten-dict', 'argbind', 'pyloudnorm', 'julius', 'randomname',
                    'pystoi', 'torch-stoi', 'fire', 'markdown2', 'rich', 'soundfile', 'ftfy', 'descript-audiotools', 'sentencepiece', 'einops', 'diffusers', 'accelerate'], check=False)
    # T4 沒有 bfloat16，也不需要 torch.compile
    for p, a, b in ((ROOT + '/moss_soundeffect_v2/pipeline_moss_soundeffect.py', 'with torch.autocast(device_type, dtype=torch.bfloat16):', 'with torch.autocast(device_type, dtype=self.dtype):'),
                    (ROOT + '/moss_soundeffect_v2/diffsynth/pipelines/wan_audio.py', '@torch.compile(options={"triton.cudagraphs": True}, fullgraph=True)', '# no compile')):
        t = open(p).read()
        open(p, 'w').write(t.replace(a, b))
    sys.path.insert(0, ROOT)
    os.environ['TORCHDYNAMO_DISABLE'] = '1'


def generate(names, seeds):
    import torch, soundfile as sf
    from moss_soundeffect_v2 import MossSoundEffectPipeline
    os.makedirs(OUT, exist_ok=True)
    pipe = MossSoundEffectPipeline.from_pretrained("OpenMOSS-Team/MOSS-SoundEffect-v2.0", torch_dtype=torch.float16, device="cuda")
    for sd in seeds:
        for k in names:
            sec, prompt, _ = PROMPTS[k]
            f = f'{OUT}/{k}-{sd}.wav'
            if os.path.exists(f):
                continue
            t = time.time()
            for retry in range(3):  # T4 的 float16 偶爾整段是空的，換種子再生一次
                a = pipe(prompt=prompt + STYLE, seconds=sec, num_inference_steps=40, cfg_scale=4.0, sigma_shift=5.0, seed=9500 + sd * 41 + retry * 1000, max_inference_seconds=10)
                x = a[0, 0].float().cpu().numpy()
                if abs(x).max() > 0.02:  # nan 比較一定是 False，也會重生
                    break
            sf.write(f, x, pipe.sample_rate)
            print(k, sd, retry, round(time.time() - t, 1), flush=True)


def score():
    """CLAP：每段對自己描述的相似度減掉對別人描述的最大值"""
    import glob, numpy as np, torch, soundfile as sf, torchaudio
    from transformers import ClapModel, ClapProcessor
    m = 'laion/clap-htsat-unfused'
    pr, cm = ClapProcessor.from_pretrained(m), ClapModel.from_pretrained(m).eval().cuda()
    emb = lambda o: getattr(o, 'pooler_output', o)
    keys = list(PROMPTS)
    with torch.no_grad():
        t = emb(cm.get_text_features(**pr(text=[PROMPTS[k][2] for k in keys], return_tensors='pt', padding=True).to('cuda')))
        t = t / t.norm(dim=-1, keepdim=True)
        out = {}
        for f in sorted(glob.glob(OUT + '/*.wav')):
            x, sr = sf.read(f)
            x = torchaudio.functional.resample(torch.tensor(x, dtype=torch.float32), sr, 48000).numpy()
            x = x / max(1e-6, np.abs(x).max()) * .8
            e = emb(cm.get_audio_features(**pr(audio=[x], sampling_rate=48000, return_tensors='pt').to('cuda')))
            v = ((e / e.norm(dim=-1, keepdim=True)) @ t.T)[0].cpu().numpy()
            i = keys.index(os.path.basename(f).rsplit('-', 1)[0])
            out[os.path.basename(f)] = [round(float(v[i] - np.delete(v, i).max()), 3), round(float(v[i]), 3)]
    json.dump(out, open(OUT + '/score.json', 'w'))


if __name__ == '__main__':
    names = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] else list(PROMPTS)
    seeds = [int(s) for s in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(SEEDS)
    setup()
    generate(names, seeds)
    score()
    subprocess.run('cd /content && tar czf mossfoe.tgz mossfoe', shell=True, check=True)
    print('ALLDONE', flush=True)
