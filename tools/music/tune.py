# 音準／錯音／拍子量測（聽不到音樂時的客觀底線，不能代替真的聽）
# 用法：python tools/music/tune.py assets/bgm94/reply.mp3 …；BAD=1 會另外量故意弄壞的版本當校準；LO、HI 改分析頻段（Hz）
import sys,json,numpy as np,librosa,os
from scipy.signal import find_peaks
MAJ=[0,2,4,5,7,9,11];
def scales():
    out={}
    for r in range(12):
        out[(r,'大/小調')]=set((r+i)%12 for i in MAJ)
        h=set((r+i)%12 for i in [0,2,3,5,7,8,11,10]); out[(r,'和聲小調')]=h
    return out
def feat(y,sr):
    H=librosa.effects.harmonic(y,margin=3)
    # 每個音峰離標準音高多少（音分），及峰能量落在主調外的比例
    n=8192;hop=2048
    P=np.abs(librosa.stft(H,n_fft=n,hop_length=hop));f=librosa.fft_frequencies(sr=sr,n_fft=n)
    lo,hi=np.searchsorted(f,[float(os.environ.get('LO',180)),float(os.environ.get('HI',2500))]);cents=[];w=[];pcs=[];t=[]
    for k in range(P.shape[1]):
        c=P[lo-1:hi+1,k];m=c.max()
        if m<1e-3:continue
        pk,_=find_peaks(c,height=m*.12)
        for i in pk:
            if i<1 or i>=len(c)-1:continue
            a,b,g=np.log(c[i-1:i+2]+1e-9);d=.5*(a-g)/(a-2*b+g+1e-12)
            fr=(lo-1+i+d)*sr/n;mi=69+12*np.log2(fr/440);cents.append((mi-round(mi))*100);pcs.append(round(mi)%12);w.append(c[i]);t.append(k)
    cents=np.array(cents);w=np.array(w);pcs=np.array(pcs);t=np.array(t)
    off=np.angle(np.sum(w*np.exp(2j*np.pi*cents/100)))/(2*np.pi)*100
    dev=np.abs((cents-off+50)%100-50);tune=float(np.sum(w*dev)/w.sum())
    # 分 8 秒窗看音準中心漂移
    sec=t*hop/sr;cen=[]
    for a in np.arange(0,sec.max()-8,8):
        q=(sec>=a)&(sec<a+8)
        if q.sum()>20:cen.append(np.angle(np.sum(w[q]*np.exp(2j*np.pi*cents[q]/100)))/(2*np.pi)*100)
    cen=np.unwrap(np.array(cen)/100*2*np.pi)/(2*np.pi)*100;drift=float(cen.std())
    # 8 秒窗各自最合的調外比例
    out=[]
    for a in np.arange(0,sec.max()-8,8):
        q=(sec>=a)&(sec<a+8);h=np.bincount(pcs[q],w[q],12);h/=h.sum()+1e-9
        out.append(1-max(sum(h[i] for i in s) for s in scales().values()))
    # 拍子：起音強度自相關的峰值與拍距變異
    o=librosa.onset.onset_strength(y=y,sr=sr,hop_length=512);o=o-o.mean();ac=np.correlate(o,o,'full')[len(o)-1:];ac/=ac[0]
    L=int(.25*sr/512);R=int(4*sr/512);beat=float(ac[L:R].max())
    return dict(音準偏差=round(tune,1),音準漂移=round(drift,1),調外比例=round(float(np.mean(out))*100,1),最差段調外=round(float(np.max(out))*100,1),拍子重複性=round(beat,3))
def bad(y,sr,kind):
    if kind=='走音':
        o=[];n=int(sr*1.5);r=np.random.default_rng(1)
        for i in range(0,len(y)-n,n):o.append(librosa.effects.pitch_shift(y[i:i+n],sr=sr,n_steps=float(r.uniform(-.7,.7))))
        return np.concatenate(o)
    if kind=='錯音': # 疊上隨機半音移位的自己
        r=np.random.default_rng(2);n=int(sr*1.0);z=y.copy()
        for i in range(0,len(y)-n,n):
            if r.random()<.35:z[i:i+n]=librosa.effects.pitch_shift(y[i:i+n],sr=sr,n_steps=int(r.choice([1,-1,6])))
        return z
    if kind=='亂拍':
        r=np.random.default_rng(3);n=int(sr*.21);seg=[y[i:i+n] for i in range(0,len(y)-n,n)];return np.concatenate([s[:int(len(s)*r.uniform(.55,1))] for s in seg])
if __name__=='__main__':
    for p in sys.argv[1:]:
        y,sr=librosa.load(p,sr=22050,mono=True);nm=os.path.join(*p.split('/')[-2:])
        print(nm,json.dumps(feat(y,sr),ensure_ascii=False),flush=True)
        if os.environ.get('BAD'):
            for k in ('走音','錯音','亂拍'):print('   弄壞：'+k,json.dumps(feat(bad(y,sr,k),sr),ensure_ascii=False),flush=True)
