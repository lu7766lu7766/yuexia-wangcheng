"""第 2 版配樂：在 Colab 免費 T4 上用 ACE-Step 1.5（MIT）以 compose95 的參考音檔重新演奏。

用法（在 Colab 的 /content/ace 環境）：python ace_gen95.py jobs.json
jobs.json＝[{"name": 編曲名, "strength": 保留度, "seed": 種子, "style": 音色參考檔（可省略）, …meta.json 的欄位}]
需要 /content/src/<名>.mp3（兩圈多 6 秒），輸出 /content/ace_out/<名>_c<保留度>_s<種子>[r].flac。"""
import json, os, sys, time, traceback

sys.path.insert(0, '/content/ace')


def main(jobs):
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    from acestep.inference import GenerationParams, GenerationConfig, generate_music
    d = AceStepHandler()
    print(d.initialize_service(project_root='/content/ace', config_path='acestep-v15-turbo', device='cuda', offload_to_cpu=True)[0][-300:],
          flush=True)
    llm = LLMHandler()
    os.makedirs('/content/ace_out', exist_ok=True)
    for j in jobs:
        tag = 'r' if j.get('style') else ''
        out = f"/content/ace_out/{j['name']}_c{int(j['strength'] * 100)}_s{j['seed']}{tag}.flac"
        if os.path.exists(out):
            continue
        t = time.time()
        p = GenerationParams(task_type='cover', src_audio=f"/content/src/{j['name']}.mp3", caption=j['caption'], lyrics='[Instrumental]',
                             instrumental=True, bpm=j['bpm'], keyscale=j['key'], timesignature=str(j['bpb']),
                             duration=round(2 * j['loop'] + 6, 2), audio_cover_strength=j['strength'], thinking=False,
                             inference_steps=8, seed=j['seed'], shift=3.0,
                             **({'reference_audio': f"/content/style/{j['style']}"} if j.get('style') else {}))
        try:
            r = generate_music(d, llm, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[j['seed']], audio_format='flac'),
                               save_dir='/content/ace_tmp')
            if not r.success:
                print('FAIL', out, r.error, flush=True)
                continue
            os.replace(r.audios[0]['path'], out)
            print('OK', out, round(time.time() - t, 1), 's', flush=True)
        except Exception:
            traceback.print_exc()
    print('ALL DONE', flush=True)


if __name__ == '__main__':
    os.chdir('/content/ace')
    main(json.load(open(sys.argv[1])))
