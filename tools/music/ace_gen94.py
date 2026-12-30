"""v94 分區曲：在 Colab 免費 T4 上用 ACE-Step 1.5（MIT）以 FluidR3 參考音檔重新演奏。
用法（在 Colab 的 /content/ace）：python ace_gen94.py gate,atlas 0.7,0.9 31,32
需要 /content/src/<名>.wav（兩圈多 6 秒），輸出 /content/ace_out/<名>_c<保留度>_s<種子>.flac。"""
import os, sys, time, traceback

sys.path.insert(0, '/content/ace')

COMMON = ", small chamber ensemble of acoustic instruments, purely instrumental, no vocals, moderate dynamics, lots of space, warm studio recording, original gothic castle game soundtrack"
CAP = dict(
    gate="Moonlit castle wall at night in strong wind, low strings pizzicato marching steadily, a distant french horn calls and a faraway oboe answers, soft frame drum, cello, lonely and brave" + COMMON,
    atlas="Longing to set out on a journey, flowing waltz in three, concert harp and hammered dulcimer broken chords, solo clarinet melody, flute, light tambourine, hopeful and wandering, dorian mode" + COMMON,
    sort="A machine that never stops, mischievous clockwork, harpsichord ostinato, wooden block ticking like gears, staccato bassoon, plucked bass, playful dry wit, quirky but not cartoonish" + COMMON,
    reply="A gallery of opening and closing doors, celesta asks and a soft pipe organ answers, lots of silence and reverb, choir far away, solo flute and oboe, mysterious and calm" + COMMON,
    battle2="Faster stranger guardian duel, asymmetric spiccato strings, french horn theme over half-time choir, harpsichord, xylophone, timpani knocking, tense, gothic, three contrasting sections" + COMMON,
)
# 名稱 → (拍/分, 一圈秒數, 拍號, 調)
META = dict(gate=(96, 100.0, '4', 'D minor'), atlas=(108, 93.333, '3', 'D minor'), sort=(116, 91.034, '4', 'A minor'),
            reply=(84, 91.429, '4', 'G minor'), battle2=(158, 91.139, '4', 'E minor'))


def main(names, strengths, seeds):
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    from acestep.inference import GenerationParams, GenerationConfig, generate_music
    d = AceStepHandler()
    print(d.initialize_service(project_root='/content/ace', config_path='acestep-v15-turbo', device='cuda', offload_to_cpu=True)[0][-300:])
    llm = LLMHandler()
    os.makedirs('/content/ace_out', exist_ok=True)
    for n in names:
        bpm, loop, sig, key = META[n]
        for st in strengths:
            for sd in seeds:
                t = time.time()
                out = f'/content/ace_out/{n}_c{int(st * 100)}_s{sd}.flac'
                if os.path.exists(out):
                    continue
                p = GenerationParams(task_type='cover', src_audio=f'/content/src/{n}.wav', caption=CAP[n], lyrics='[Instrumental]',
                                     instrumental=True, bpm=bpm, keyscale=key, timesignature=sig, duration=round(2 * loop + 6, 2),
                                     audio_cover_strength=st, thinking=False, inference_steps=8, seed=sd, shift=3.0)
                try:
                    r = generate_music(d, llm, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[sd], audio_format='flac'),
                                       save_dir='/content/ace_tmp')
                    if not r.success:
                        print('FAIL', n, st, sd, r.error)
                        continue
                    os.replace(r.audios[0]['path'], out)
                    print('OK', out, round(time.time() - t, 1), 's', flush=True)
                except Exception:
                    traceback.print_exc()


if __name__ == '__main__':
    os.chdir('/content/ace')
    main(sys.argv[1].split(','), [float(x) for x in sys.argv[2].split(',')], [int(x) for x in sys.argv[3].split(',')])
