import numpy as np,subprocess,sys,os,json,re
from scipy.signal import butter,sosfilt,stft
SR=48000;L=dict(title=(75.789,76),explore=(92.308,104),search=(78.367,98),battle=(70.588,136),boss=(76.8,150),win=(0,88),lose=(0,66))
def load(f):
    b=subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout
    return np.frombuffer(b,np.float32).reshape(-1,2).astype(np.float64)
def chroma(x,hop=4800):
    m=x.mean(1)[::4];f,t,Z=stft(m,SR/4,nperseg=4096,noverlap=4096-hop//4);A=abs(Z);c=np.zeros((12,A.shape[1]))
    for i,h in enumerate(f):
        if 100<h<2500:c[int(round(12*np.log2(h/440)))%12]+=A[i]
    return c/(np.linalg.norm(c,axis=0)+1e-9)
def like(a,b):
    n=min(a.shape[1],b.shape[1]);return float((a[:,:n]*b[:,:n]).sum(0).mean())
def best_loop(x,name):
    """在小節線上找頭尾最像的起點，再用一小節交叉淡接"""
    dur,bpm=L[name];n=int(round(dur*SR));bar=int(round(240/bpm*SR));best=(9,0,0)
    for k in range(2,int((len(x)-n-2*bar)/bar)+1):
        a=k*bar
        for off in range(-1440,1441,240):                 # AI 演奏的速度會有些微誤差
            p=x[a:a+bar].mean(1);q=x[a+n+off:a+n+off+bar].mean(1)
            if len(q)<bar:continue
            c=1-float(p@q/(np.linalg.norm(p)*np.linalg.norm(q)+1e-9))
            if c<best[0]:best=(c,a,off)
    c,a,off=best;m=n+off;y=x[a:a+m].copy();w=np.linspace(0,1,bar)[:,None]
    corr=1-c;fi=w if corr>.5 else np.sin(w*np.pi/2);fo=1-w if corr>.5 else np.cos(w*np.pi/2)
    y[:bar]=x[a:a+bar]*fi+x[a+m:a+m+bar]*fo
    return y,m/SR,corr
def peakeq(x,f0,db,q):
    A=10**(db/40);w=2*np.pi*f0/SR;al=np.sin(w)/2/q;c=np.cos(w);a0=1+al/A
    return sosfilt(np.array([[(1+al*A)/a0,-2*c/a0,(1-al*A)/a0,1,-2*c/a0,(1-al/A)/a0]]),x,axis=0)
def lufs(f):
    e=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1]),float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',e)[-1]),float(re.findall(r'LRA:\s+(-?[\d.]+) LU',e)[-1])
def save(y,f,rate='112k'):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ac','2','-ar',str(SR),'-i','-','-ar','44100','-b:a',rate,f],input=y.astype(np.float32).tobytes(),check=True)
def master(src,name,out,target=-18):
    x=load(src);loop=L[name][0];corr=None
    if loop:x,loop,corr=best_loop(x,name);x=np.concatenate([x]*2)
    x=peakeq(sosfilt(butter(2,85,'high',fs=SR,output='sos'),x,axis=0),3700,-2.5,1.0)
    m=x.mean(1,keepdims=True);x=m+(x-m)*.8                     # 收一點寬度：單聲道喇叭不會少聲部
    if loop:n=int(round(loop*SR));x=x[n:2*n]                    # 濾波器已進入穩定狀態
    tmp=out+'.tmp.wav';save_wav(x,tmp);i,p,r=lufs(tmp);os.remove(tmp);x=x*10**((target-i)/20)
    pk=abs(x).max()
    if pk>.7:x=np.sign(x)*np.where(abs(x)>.5,.5+.3*np.tanh((abs(x)-.5)/.3),abs(x))
    if loop:x=np.concatenate([x[-int(.3*SR):],x,x[:int(.4*SR)]])
    save(x,out);return dict(loop=round(loop,5),corr=corr and round(corr,3),lufs=round(i,1),lra=r,sec=round(len(x)/SR,2),kb=os.path.getsize(out)//1024)
def save_wav(x,f):subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ac','2','-ar',str(SR),'-i','-',f],input=x.astype(np.float32).tobytes(),check=True)
