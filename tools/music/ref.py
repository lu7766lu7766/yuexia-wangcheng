import sys;sys.path.insert(0,'.');import tinysoundfont as T,numpy as np,pretty_midi as pm,soundfile as sf
n=sys.argv[1];SR=48000;syn=T.Synth(samplerate=SR,gain=-6);sid=syn.sfload('../sf/usr/share/sounds/sf2/FluidR3_GM.sf2');m=pm.PrettyMIDI(f'mid/{n}.mid');ev=[]
for c,i in enumerate(m.instruments):
    ch=9 if i.is_drum else (c if c<9 else c+1);syn.program_select(ch,sid,128 if i.is_drum else 0,i.program)
    for k in i.control_changes:syn.control_change(ch,k.number,k.value)
    for o in i.notes:ev+=[(o.start,1,ch,o.pitch,o.velocity),(o.end,0,ch,o.pitch,0)]
ev.sort();t=0;out=[];D=max(e[0] for e in ev)+2
for a,on,ch,p,v in ev+[(D,2,0,0,0)]:
    k=int(a*SR)-t
    if k>0:out.append(np.frombuffer(bytes(syn.generate(k)),np.float32).reshape(-1,2).copy());t+=k
    if on==1:syn.noteon(ch,p,v)
    elif on==0:syn.noteoff(ch,p)
x=np.concatenate(out);x=x/abs(x).max()*.8;sf.write(f'ref/{n}.wav',x,SR);print(n,x.shape)
