import sys,os,time,traceback,subprocess,json
os.chdir('/content/ace');sys.path.insert(0,'/content/ace')
from acestep.handler import AceStepHandler
from acestep.llm_inference import LLMHandler
from acestep.inference import GenerationParams,GenerationConfig,generate_music
COMMON=", small chamber ensemble of five acoustic instruments, purely instrumental, no vocals, moderate dynamics, lots of space, warm intimate studio recording, original game soundtrack"
CAP=dict(
 title="Nostalgic moonlit nocturne, solo flute asks, distant music box answers, concert harp arpeggios, cello and soft strings, a castle floating above clouds, tender and lonely"+COMMON,
 explore="Gothic castle strolling theme, fingerpicked classical guitar, pizzicato strings, solo clarinet and cello, soft frame drum, curious, understated, moonlit corridor, steady walking groove"+COMMON,
 search="Clever quiet puzzle theme, marimba and pizzicato violin, plucked double bass, muted clarinet, soft clockwork ticking, light swing, focused, sparse"+COMMON,
 battle="Agile baroque duel, spiccato strings ostinato, harpsichord, french horn, timpani and frame drum, energetic, heroic but not bombastic, tight rhythm, minor key"+COMMON,
 boss="Gothic concerto finale, virtuoso solo violin and harpsichord chased by a church organ, fast short bowed strings, timpani and snare, urgent, tragic, minor key"+COMMON,
 win="The answer finally arrives, harp and glockenspiel, bright strings and flute, warm french horn, D major resolution, relieved and shining"+COMMON,
 lose="Gentle regret, solo clarinet and harp, muted cello, short falling phrase, kind and soft"+COMMON)
META=dict(title=(76,75.789),explore=(104,92.308),search=(98,78.367),battle=(136,70.588),boss=(150,76.8),win=(88,8.182),lose=(66,4.545))
KEY=dict(search='A minor',win='D major')
def main(names,strengths,seeds):
    d=AceStepHandler();print(d.initialize_service(project_root='/content/ace',config_path='acestep-v15-turbo',device='cuda',offload_to_cpu=True)[0][-300:]);l=LLMHandler()
    os.makedirs('/content/ace_out',exist_ok=True)
    for n in names:
        bpm,L=META[n];dur=round(2*L+6,2) if L>20 else 12.0;src=f'/content/src/{n}.wav'
        for st in strengths:
            for sd in seeds:
                t=time.time()
                p=GenerationParams(task_type='cover',src_audio=src,caption=CAP[n],lyrics='[Instrumental]',instrumental=True,bpm=bpm,keyscale=KEY.get(n,'D minor'),timesignature='4',duration=dur,audio_cover_strength=st,thinking=False,inference_steps=8,seed=sd,shift=3.0)
                try:
                    r=generate_music(d,l,p,GenerationConfig(batch_size=1,use_random_seed=False,seeds=[sd],audio_format='flac'),save_dir='/content/ace_tmp')
                    if not r.success:print('FAIL',n,st,sd,r.error);continue
                    out=f'/content/ace_out/{n}_c{int(st*100)}_s{sd}.flac';os.replace(r.audios[0]['path'],out);print('OK',out,round(time.time()-t,1),'s',flush=True)
                except Exception:traceback.print_exc()
if __name__=='__main__':main(sys.argv[1].split(','),[float(x) for x in sys.argv[2].split(',')],[int(x) for x in sys.argv[3].split(',')])
