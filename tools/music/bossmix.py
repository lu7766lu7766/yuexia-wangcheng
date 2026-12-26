import sys;from master import *
import master as M
def boss_eq(x):return peakeq(peakeq(x,3300,-3,.7),250,-1.5,1)
src,o=sys.argv[1:3];x=load(src);x=boss_eq(x);save_wav(x,'tmp_boss.wav');i=master('tmp_boss.wav','boss',o);print(o,i)
y=load(o);p=int(.3*SR)
for t in range(0,77,6):
    z=y[p+t*SR:p+(t+6)*SR];b=sosfilt(butter(4,[2000,5000],'band',fs=SR,output='sos'),z,axis=0)
    r=lambda v:20*np.log10(np.sqrt((v**2).mean())+1e-9);print(t,round(r(z),1),round(r(b),1),end=' | ')
print()
