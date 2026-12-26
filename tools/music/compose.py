# 主題：敲門（短短長＋上行＝問句，停在懸著的 E）／回答（短短長＋下行，落回 D）
import pretty_midi as pm, random, subprocess, os, sys
random.seed(7); N=pm.note_name_to_number
GM=dict(piano=0,harpsi=6,celesta=8,glock=9,mbox=10,vibes=11,marimba=12,tbell=14,dulcimer=15,organ=19,nylon=24,violin=40,viola=41,cello=42,bass=43,trem=44,pizz=45,harp=46,timp=47,strings=48,slow=49,choir=52,oohs=53,horn=60,brass=61,oboe=68,clar=71,flute=73,recorder=74,ocarina=79,pad=89,halo=94)
CH={'Dm':'D F A','Bb':'Bb D F','F':'F A C','A':'A C# E','Asus':'A D E','Am':'A C E','C':'C E G','Gm':'G Bb D','G':'G B D','D':'D F# A','Eb':'Eb G Bb','Em7b5':'E G Bb','C#o':'C# E G','Dsus':'D G A','E':'E G# B','Esus':'E A B'}
fix=lambda n:n
class Song:
    def __init__(s,bpm):s.m=pm.PrettyMIDI(initial_tempo=bpm,resolution=480);s.b=60/bpm;s.t={}
    def tr(s,name,vol=100,pan=64,rev=60,key=None):
        k=key or name
        if k not in s.t:
            i=pm.Instrument(GM.get(name,0),is_drum=name=='drum',name=k)
            for c,v in((7,vol),(10,pan),(91,rev)):i.control_changes.append(pm.ControlChange(c,v,0))
            s.t[k]=i;s.m.instruments.append(i)
        return s.t[k]
    def n(s,tr,p,b,d,v,hum=.012):
        p=N(fix(p)) if isinstance(p,str) else p
        a=max(0,b*s.b+random.uniform(-hum,hum));tr.notes.append(pm.Note(max(1,min(127,int(v+random.uniform(-5,5)))),p,a,max(a+.05,(b+d)*s.b)))
    def mel(s,tr,txt,b,v,oct=0,leg=.96):
        for w in txt.split():
            p,d=w.split(':');d=float(d)
            if p!='r':s.n(tr,N(fix(p))+12*oct,b,d*leg,v+(4 if d>=1.5 else 0))
            b+=d
        return b
def tones(ch,lo):
    out=[]
    for x in CH[ch].split():
        p=N(fix(x)+'0')
        while p<lo:p+=12
        out.append(p)
    return sorted(out)
def bass(ch,lo=36):
    p=N(CH[ch].split()[0]+'0')
    while p<lo:p+=12
    return p
CALL="A4:.5 A4:.5 D5:2 E5:1 F5:1.5 E5:.5 D5:2 C5:.5 C5:.5 F5:2 G5:1 E5:4"
ANS="E5:.5 E5:.5 C5:2 E5:1 D5:1.5 C5:.5 Bb4:2 G4:.5 G4:.5 C5:2 E5:1 D5:4"
MID="Bb4:1 D5:1 G5:1.5 F5:.5 E5:3 C5:1 A4:1 C5:1 F5:1.5 E5:.5 D5:3 r:1 Bb4:.5 Bb4:.5 G5:2 F5:1 F5:1.5 E5:.5 D5:2 C#5:1 E5:1 A5:2 E5:4"
cA=['Dm','Bb','F','A'];cB=['Am','Bb','C','Dm'];cM=['Gm','C','F','Bb','Gm','Dm','A','A']
def pad(s,tr,chs,b,v,lo=55,d=4):
    for i,c in enumerate(chs):
        for p in tones(c,lo):s.n(tr,p,b+i*d,d*.99,v,.02)
def title():
    s=Song(76);fl=s.tr('flute',92,56,75);mb=s.tr('mbox',92,92,115);ha=s.tr('harp',84,44,75);st=s.tr('slow',62,64,80);ce=s.tr('cello',84,72,70);vi=s.tr('strings',76,54,80);bs=s.tr('bass',74,64,50)
    chs=cA+cB+cM+cA+cB
    pad(s,st,chs,0,46)
    for i,c in enumerate(chs):
        s.n(bs,bass(c),i*4,3.8,52);t=tones(c,50);arp=[t[0],t[1],t[2],t[0]+12,t[1]+12,t[0]+12,t[2],t[1]]
        for k,p in enumerate(arp):s.n(ha,p,i*4+k*.5,1.4,50+(8 if k==0 else 0))
    s.mel(fl,CALL,0,74);s.mel(mb,ANS,16,78,1)
    s.mel(vi,MID,32,66);s.mel(ce,"G3:4 C3:4 F3:4 Bb2:4 G3:4 D3:4 A3:4 A2:4",32,60)
    s.mel(fl,CALL,64,76);s.mel(vi,CALL,64,50,-1);s.mel(mb,"E5:.5 E5:.5 C5:2 E5:1 D5:4",80,72,1);s.mel(ce,"r:8 C3:4 D3:4",80,54)
    return s,96
def explore():
    s=Song(104);gt=s.tr('nylon',92,46,60);pz=s.tr('pizz',84,78,55);cl=s.tr('clar',84,58,75);ce=s.tr('cello',88,70,70);st=s.tr('slow',48,64,80);ha=s.tr('harp',58,96,115);bs=s.tr('pizz',94,60,45,'pbass');dr=s.tr('drum',46,64,45)
    v=['Dm','C','G','Dm'];w=['Dm','G','C','F'];x=['Bb','Gm','Asus','A']
    chs=v+cA+v+w+cM[:4]+x+v+v+cA+['Dm','C','Bb','Asus']                 # 40 小節
    for i,c in enumerate(chs):
        t=tones(c,50);thin=28<=i<32 or 8<=i<12
        seq=[(0,t[0]),(1,t[2]),(1.5,t[0]+12),(2.5,t[1]+12),(3,t[2])] if i%2==0 else [(0,t[0]),(.5,t[1]),(1.5,t[2]),(2,t[0]+12),(3,t[2])]
        for k,p in (seq[:3] if thin else seq):s.n(gt,p,i*4+k,1.3,58+(8 if k==0 else 0))
        s.n(bs,bass(c),i*4,.9,74);s.n(bs,bass(c)+7,i*4+1.5,.5,56);s.n(bs,bass(c)+12,i*4+2.5,.5,60)
        if not thin:
            for k in(1,3):
                for p in tones(c,62)[:2]:s.n(pz,p,i*4+k,.4,44)
        for k,q in((0,64),(2.5,62)):s.n(dr,q,i*4+k,.2,38)
        if i%4==3:s.n(dr,54,i*4+3,.2,26)
    pad(s,st,chs,0,34)
    s.mel(cl,CALL,16,66)                                                    # 問；接著四小節沒有人回答
    for k,p in enumerate(['A4','E5']):s.n(ha,p,36+k*3,4,40)
    s.mel(ce,"D3:3 F3:1 G3:3 B3:1 G3:3 E3:1 F3:4",48,66)
    s.mel(cl,"Bb4:1 D5:1 G5:1.5 F5:.5 E5:4 A4:1 C5:1 F5:1.5 E5:.5 D5:4",64,60)
    s.mel(ce,"F3:3 D3:1 G3:3 Bb3:1 A3:4 E3:4",80,62)
    s.mel(gt,"A4:.5 A4:.5 D5:2 E5:1 F5:1.5 E5:.5 D5:2 C5:.5 C5:.5 F5:2 G5:1 E5:4",128,70)
    s.mel(ha,"r:8 A4:.5 A4:.5 D5:2 E5:5",144,48)
    return s,160
def search():
    s=Song(98);mr=s.tr('marimba',88,50,60);pz=s.tr('pizz',88,78,60);bs=s.tr('pizz',88,62,50,'pbass');st=s.tr('slow',50,64,85);cl=s.tr('clar',72,54,85);ce=s.tr('cello',72,72,70);tk=s.tr('drum',36,84,40)
    y=['Am','Am','F','G','Am','C','Dm','E'];z=['Dm','Am','Bb','F','Dm','G','Esus','E'];chs=y+y+z+y          # 32 小節
    pad(s,st,chs,0,36,53)
    for i,c in enumerate(chs):
        o=i*4;t=tones(c,57)
        s.n(bs,bass(c),o,.9,68)
        if i%2:s.n(bs,bass(c)+7,o+2.5,.6,52)
        for k,j in(((0,0),(.67,1),(2,2),(2.67,1)) if i%2==0 else ((0,1),(1,2),(2.67,0))):s.n(mr,t[j],o+k,.5,52)
        for k in range(4):s.n(tk,77 if k%2 else 76,o+k,.1,24)
    s.mel(pz,"E4:.5 E4:.5 A4:1.5 B4:1.5 C5:1 B4:1 A4:2",16,76);s.mel(cl,"r:2 E4:2 D4:4",24,48)
    s.mel(pz,"E4:.5 E4:.5 A4:1.5 B4:1.5 C5:1 B4:1 E5:2",48,76)
    s.mel(cl,"D4:3 E4:1 E4:4 D4:3 F4:1 C4:4 A3:3 D4:1 B3:4 A3:2 B3:2 G#3:4",64,56);s.mel(ce,"D3:4 C3:4 Bb2:4 A2:4 D3:4 G2:4 A2:4 E2:4",64,46)
    s.mel(pz,"E4:.5 E4:.5 A4:1.5 B4:1.5 C5:1 B4:1 A4:2",112,72)
    return s,128
def drums(s,b,bars,lv=1,fill=True):
    d=s.tr('drum',84,64,50);
    for i in range(bars):
        o=b+i*4
        for k,v in((0,96),(1.5,66),(2.5,78)):s.n(d,41,o+k,.3,v*lv,.004)
        for k in(1,3):s.n(d,38,o+k,.2,58*lv,.004)
        for k in range(8):s.n(d,70,o+k*.5,.1,(34 if k%2 else 46)*lv,.004)
        if fill and i%8==7:
            for k in range(4):s.n(d,[45,45,43,41][k],o+3+k*.25,.2,70*lv,.004)
def battle():
    s=Song(136);lo=s.tr('strings',92,58,45,'low');hp=s.tr('harpsi',66,86,45);hn=s.tr('horn',92,50,65);vi=s.tr('strings',92,74,60,'vio');tm=s.tr('timp',96,64,55);bs=s.tr('bass',92,64,35)
    a=['Dm','Dm','Bb','C','Dm','Dm','Gm','A'];chs=a+cA+cB+cM+a+['Dm','Dm','C','C','Bb','Bb','A','A']
    drums(s,0,40)
    for i,c in enumerate(chs):
        r=bass(c,38);t=tones(c,50);pat=[0,0,12,0,0,10 if c=='Dm' else 12,7,0]
        for k,q in enumerate(pat):s.n(lo,r+q,i*4+k*.5,.38,84 if k in(0,3,6) else 64,.005)
        s.n(bs,r-(12 if r>=40 else 0),i*4,3.6,70)
        u=tones(c,62)
        for k in range(8):s.n(hp,[u[0],u[1],u[2],u[1],u[0]+12,u[2],u[1],u[2]][k],i*4+k*.5,.3,52,.005)
        if i%2==0:
            for k in(0,.5,1):s.n(tm,r,i*4+k,.4 if k<1 else 1,86,.004)
    for b in(0,96):s.mel(vi,"r:4 r:2 A4:.5 A4:.5 D5:1 E5:4 r:4 r:4 r:2 A4:.5 A4:.5 D5:1 E5:4 r:4",b,70)
    s.mel(hn,"D3:3 A3:1 G3:3 E3:1 F3:3 D3:1 E3:4",128,66);s.mel(hn,CALL,32,78,-1);s.mel(vi,ANS,48,76);s.mel(vi,MID,64,78);s.mel(hn,"D4:4 E4:4 C4:4 D4:4 D4:4 F4:4 E4:4 C#4:4",64,64)
    return s,160
def boss():
    # 快但有呼吸：三段全奏之間各留一段抽薄的過門，每四小節末鼓與弦先收一拍
    s=Song(150);og=s.tr('organ',40,64,75);op=s.tr('organ',58,64,75,'orglow');ch=s.tr('choir',74,64,90);lo=s.tr('strings',92,56,45,'low');vi=s.tr('strings',88,76,60,'vio');so=s.tr('violin',62,72,65);ce=s.tr('cello',104,52,60);br=s.tr('horn',86,50,60);hp=s.tr('harpsi',62,84,45);pz=s.tr('pizz',96,78,50);tb=s.tr('tbell',66,90,90);tm=s.tr('timp',104,64,55);bs=s.tr('bass',94,64,35)
    d=s.tr('drum',80,64,50)
    a=['Dm','Eb','Dm','C#o','Dm','Bb','Eb','A'];q=['Dm','Bb','F','A','Am','Bb','C','Dm'];m=['Gm','C','F','Bb','Em7b5','Dm','Eb','A']
    g=['Gm','Eb','Bb','D','Gm','C','A','A'];chs=a+q+a+m+g+q
    for i,c in enumerate(chs):
        o=i*4;sec=i//8;thin=sec in(2,4);end=i%4==3;r=bass(c,38);u=tones(c,62);t=tones(c,50)
        # 低音推進：過門只留重音，其餘交給大提琴
        for k in range(8):
            if thin and k not in(0,3,6):continue
            if end and k>5 and not thin:continue
            s.n(lo,r+(12 if k in(3,6) else 0),o+k*.5,.36,(74 if thin else 90) if k in(0,3,6) else 58,.004)
        s.n(bs,r-(12 if r>=40 else 0),o,3.7,60 if thin else 74)
        # 管風琴：平時只有低音腳鍵；高音快速音型只在開場前四小節與第四段前四小節出現
        s.n(op,r,o,3.9,58);s.n(op,t[1],o,3.9,44)
        if i<4 or 24<=i<28:
            seq=[u[0],u[1],u[2],u[1]]
            for k in range(16):s.n(og,seq[k%4],o+k*.25,.22,50,.003)
        elif not thin:
            for k in range(8):
                if end and k>5:continue
                s.n(hp,[u[0],u[2],u[1],u[2],u[0]+12,u[2],u[1],u[2]][k],o+k*.5,.3,54,.004)
        else:
            for k in(1,3,5,7):s.n(pz,u[(k//2)%3],o+k*.5,.3,52,.005)
        if sec in(3,5):
            for p in tones(c,55):s.n(ch,p,o,3.95,50)
        if i%8==0:s.n(tb,'D4' if c in('Dm','Bb') else tones(c,60)[0],o,4,64)
        # 定音鼓「短短長」就是敲門
        if thin:
            if i%2==0:
                for k,l in((0,.4),(.5,.4),(1,1)):s.n(tm,r,o+k,l,74 if i%8<6 else 86,.004)
        elif i%2==1:
            for k,l in((2,.4),(2.5,.4),(3,1)):s.n(tm,r,o+k,l,90,.004)
        # 鼓：小鼓輕，沙鈴退到最後；過門只有大鼓
        for k,v in((0,92),(1.5,60),(2.5,72)):
            if thin and k:continue
            s.n(d,41,o+k,.3,v*(.72 if thin else 1),.004)
        if not thin:
            for k in((1,) if end else (1,3)):s.n(d,38,o+k,.2,42,.004)
            for k in(0,2,4,6):s.n(d,70,o+k*.5,.1,26,.004)
        elif i%8==7:
            for k in range(8):s.n(tm,r,o+2+k*.25,.24,48+k*6,.003)
    s.mel(br,"A3:.5 A3:.5 D4:3 r:4 A3:.5 A3:.5 D4:2 E4:1 r:4 A3:.5 A3:.5 D4:2 F4:1 F4:4 Eb4:4 E4:4",0,80)
    s.mel(vi,CALL,32,80);s.mel(so,CALL,32,70);s.mel(vi,ANS,48,78);s.mel(so,ANS,48,70)
    s.mel(ce,"r:2 A2:.5 A2:.5 D3:1 G3:3 F3:1 D3:4 r:2 A2:.5 A2:.5 C#3:1 D3:3 A3:1 F3:4 Eb3:4 E3:4",64,90)
    M="Bb4:1 D5:1 G5:1.5 F5:.5 E5:3 C5:1 A4:1 C5:1 F5:1.5 E5:.5 D5:4 Bb4:.5 Bb4:.5 G5:2 E5:1 F5:1.5 E5:.5 D5:2 Eb5:2 G5:2 E5:4"
    s.mel(vi,M,96,80);s.mel(so,M,96,70)
    s.mel(so,"D4:.5 D4:.5 G4:2 A4:1 Bb4:1.5 A4:.5 G4:2 F4:.5 F4:.5 Bb4:2 A4:1 F#4:4",128,92);s.mel(ce,"G3:4 E3:4 C#3:4 E3:4",144,88);s.mel(so,"r:4 r:1 G4:.5 G4:.5 C5:2 E5:4 C#5:4",144,84)
    s.mel(vi,CALL,160,84);s.mel(so,CALL,160,74);s.mel(br,CALL,160,70,-1);s.mel(vi,ANS,176,84);s.mel(so,ANS,176,74);s.mel(ch,ANS,176,54)
    return s,192
def win():
    s=Song(88);fl=s.tr('flute',90,54,80);mb=s.tr('mbox',96,84,110);ha=s.tr('harp',92,44,80);st=s.tr('slow',84,64,85);hn=s.tr('horn',70,60,70)
    s.mel(fl,"A4:.5 A4:.5 D5:1 E5:2",0,80);s.mel(mb,"E5:.5 E5:.5 C#5:1 D5:4",4,88,1);s.mel(fl,"E5:.5 E5:.5 C#5:1 D5:4",4,64)
    pad(s,st,['Bb','A','D'],0,60);pad(s,hn,['D'],8,52,50)
    for b,c in((0,'Bb'),(4,'A'),(6,'D')):
        for k,p in enumerate(tones(c,50)+tones(c,62)+tones(c,74)):s.n(ha,p,b+k*.16,2,60)
    return s,12
def lose():
    s=Song(66);cl=s.tr('clar',88,60,85);st=s.tr('slow',76,64,85);ha=s.tr('harp',80,46,80);bs=s.tr('bass',80,64,60)
    s.mel(cl,"A4:.5 A4:.5 D5:1 C5:.5 Bb4:.5 A4:2",0,66);pad(s,st,['Dm','Asus'],0,50,d=2.5)
    s.n(bs,'D2',0,2.5,60);s.n(bs,'A1',2.5,2.5,58)
    for k,p in enumerate(tones('Dm',50)):s.n(ha,p,k*.3,3,50)
    return s,5
SONGS=dict(title=title,explore=explore,search=search,battle=battle,boss=boss,win=win,lose=lose)
if __name__=='__main__':
    os.makedirs('mid',exist_ok=True)
    for k,f in SONGS.items():
        s,beats=f();L=beats*s.b
        if k not in('win','lose'):                 # 連放三遍，之後取中段，頭尾殘響自然相接
            for i in s.m.instruments:
                base=list(i.notes)
                for r in(1,2):i.notes+=[pm.Note(n.velocity,n.pitch,n.start+L*r,n.end+L*r) for n in base]
        s.m.write(f'mid/{k}.mid');print(k,'bpm',round(60/s.b),'loop',round(L,3),'s')
