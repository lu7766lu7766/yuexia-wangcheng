#!/usr/bin/env python3
"""戰士騰空的格子（跳躍第 2～4 格、空中揮鎚、大絕躍起）的腿：改成一前一後（使用者 2027-01-02：原本兩腿併著往前伸，像跳遠）。

上半身沿用原圖同一格；腿從同一張跳躍圖拆成大腿、小腿、腳，再照關節角度重新擺，所以還是同一個人、同一套盔甲。
用法：python3 tools/hero-jump-legs.py            輸出 assets/hd98/hero/hero-builder-{f,m}-{jump,attack,quake}.webp，並更新 tools/foot-marks.json
      python3 tools/hero-jump-legs.py 資料夾      只畫「原圖／新圖」對照，不寫進專案
要再改姿勢：調 POSE 的角度（0＝向右、90＝向下），輸出換新路徑，再跑 tools/hero-pack.py 與 tools/head-anchors.py --feet-only。"""
import json,math,os,sys
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageEnhance
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));OUT='assets/hd98/hero';LOG=len(sys.argv)>1 and sys.argv[1][:2]!='--'
K=4
SRC={'f':ROOT+'/assets/hd65/hero-builder-f-jump.webp','m':ROOT+'/assets/hd95/hero-builder-m-jump.webp'}
ST={'f':[400,334,346,340,328,337],'m':[360,318,315,315,325,360]}
def cell(w,k):return Image.open(SRC[w]).convert('RGBA').crop((k*512,0,k*512+512,512))
def up(im):
    # 先把透明處的顏色補成鄰近色，放大才不會帶黑邊
    return im.resize((512*K,512*K),Image.LANCZOS)
def mask(poly,f=.8):
    m=Image.new('L',(512*K,512*K));ImageDraw.Draw(m).polygon([(x*K,y*K) for x,y in poly],fill=255)
    return m.filter(ImageFilter.GaussianBlur(f*K/2))
def cut(im,poly):
    o=im.copy();o.putalpha(ImageChops.multiply(im.getchannel('A'),mask(poly)));return o
def ang(a,b):return math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))
def put(base,part,src,dst,rot,s,light=1):
    # rot：順時針度數
    t=math.radians(rot);c,d=math.cos(t)/s,math.sin(t)/s
    sx,sy=src[0]*K,src[1]*K;dx,dy=dst[0]*K,dst[1]*K
    p=part.transform(part.size,Image.AFFINE,(c,d,sx-c*dx-d*dy,-d,c,sy+d*dx-c*dy),Image.BICUBIC)
    if light!=1:
        a=p.getchannel('A');p=ImageEnhance.Brightness(p.convert('RGB')).enhance(light).convert('RGBA');p.putalpha(a)
    base.alpha_composite(p)
def at(p,deg,l):t=math.radians(deg);return (p[0]+math.cos(t)*l,p[1]+math.sin(t)*l)
# 零件：來源格、外框、關節
PART={
'f':dict(
 nT=(1,[(244,238),(248,246),(251,281),(261,284),(262,300),(262,352),(250,362),(236,366),(228,348),(219,338),(217,318),(219,306),(216,284),(226,272),(237,262)],(238,262),(243,340)),
 nS=(1,[(232,330),(246,345),(241,366),(205,402),(190,420),(150,422),(144,400),(162,394),(192,352),(212,338)],(238,344),(170,412)),
 nF=(1,[(150,402),(184,412),(176,430),(168,462),(146,462),(146,425),(144,405)],(168,412),(160,455)),
 fT=(1,[(291,252),(296,246),(310,254),(343,280),(346,313),(318,327),(308,318),(312,302),(300,296),(278,281),(296,273)],(272,246),(326,302)),
 fS=(4,[(281,338),(303,334),(306,352),(312,378),(330,397),(345,410),(335,432),(322,428),(316,412),(286,386),(276,362)],(290,344),(330,418)),
 fF=(4,[(330,412),(338,408),(346,414),(354,418.5),(364,419.5),(372,418),(376,421),(374,426),(354,436),(340,446),(328,436),(322,420)],(332,418),(378,418)),
),
'm':dict(
 nT=(4,[(214,292),(224,289),(232,300),(236,309),(241,317),(245,325),(251,332),(257,338),(257,352),(255,367),(238,365),(234,352),(222,346),(214,330),(206,319),(198,313),(203,304)],(222,288),(245,350)),
 nS=(1,[(252,350),(262,352),(264,368),(262,380),(244,410),(240,424),(218,424),(210,416),(222,402),(230,372),(244,350)],(256,358),(229,418)),
 nF=(1,[(214,408),(241,419),(238,436),(238,460),(218,460),(214,432),(210,424)],(228,418),(232,457)),
 fT=(1,[(323,280),(336,284),(346,291),(354,300),(361,312),(367,334),(343,348),(338,334),(344,322),(322,316),(307,306),(325,303)],(308,282),(352,328)),
 fS=(4,[(228,352),(257,354),(258,380),(262,402),(270,414),(254,428),(244,430),(244,414),(238,398),(224,382)],(242,358),(252,420)),
 fF=(4,[(244,418),(256,426),(267,414),(276,422),(288,428),(294,434),(295,446),(243,446),(240,432)],(252,420),(292,436)),
)}
# 鞋底的腳跟、腳尖（來源格座標），給靴子與拖鞋的位置用
SOLES={('f','n'):[(152,414),(161,450)],('f','f'):[(336,442),(374,428)],('m','n'):[(217,417),(226,456)],('m','f'):[(247,443),(293,440)]};SOLE={}
def move(p,a,b,rot,s):
    t=math.radians(rot);x,y=(p[0]-a[0])*s,(p[1]-a[1])*s;return b[0]+x*math.cos(t)-y*math.sin(t),b[1]+x*math.sin(t)+y*math.cos(t)
# 要拿掉的腿（原格座標），與新腿的關節、角度（0＝向右、90＝向下）
ERASE={
'f':{2:[(183,347),(228,367),(240,330),(246,316),(252,318),(257,308),(264,303),(269,308),(276,321),(290,318.5),(309,319),(311,311),(317,318),(325,331),(338,351),(360,360),(345,410),(300,450),(160,450),(150,380),(170,352)],
     3:[(222,294),(229,284),(240,272),(246,270),(252,262),(268,278),(280,274),(299,271),(301,264),(320,272),(334,284),(345,285),(440,340),(440,420),(330,420),(276,360),(215,370),(228,322)],
     4:[(202,298),(210,290),(217,287),(226,286),(232,277),(243,303),(255,300),(277,298),(276,284),(290,293),(312,317),(330,318),(400,400),(400,450),(320,450),(260,350),(222,318),(214,306)]},
'm':{2:[(279,359),(290,338),(301,311),(304,308),(317,329),(329,331),(340,333.5),(333,312),(345,326),(360,350),(372,352),(370,405),(300,440),(220,440),(220,360)],
     3:[(270.5,273),(280,252),(286,238),(294,232),(296,255),(308,258),(320,259),(322,264),(321,279),(330,290),(325,420),(200,420),(200,330),(245,262)],
     4:[(183,322),(200,304),(212,290),(220,284),(224,288),(238,306),(250,312),(247,298),(252,306),(264,325),(256,333),(256,339),(275,340),(276,380),(310,420),(310,450),(230,450),(200,340)]}}
# 每條腿：髖、大腿角、小腿角、腳角
POSE={
'f':{2:dict(far=((270,300),16,106,42),near=((258,312),98,168,126)),
     3:dict(far=((254,262),22,92,30),near=((244,276),84,170,130)),
     4:dict(far=((238,283),47,77,12),near=((232,292),80,158,120))},
'm':{2:dict(far=((302,310),14,102,46),near=((298,314),98,172,132)),
     3:dict(far=((294,240),38,90,32),near=((286,246),96,164,126)),
     4:dict(far=((226,286),60,84,12),near=((218,289),76,160,122))}}
# 垂在腿後面的披風角：畫在腿的下面
BACK={('f',4):[(185,290),(226,290),(226,330),(185,330)]}
DARK={'f':(30,29,41),'m':(38,28,27)}
def leg(base,w,k,side,light):
    hip,t,s,f=POSE[w][k][side];P=PART[w];c='n' if side=='near' else 'f'
    sc=lambda q:ST[w][k]/ST[w][P[q][0]]
    T,Sh,F=P[c+'T'],P[c+'S'],P[c+'F']
    L=lambda q:math.dist(q[2],q[3])
    knee=at(hip,t,L(T)*sc(c+'T'));ank=at(knee,s,L(Sh)*sc(c+'S'))
    def pants():
        far_=(w,c)!=('m','n');m=at(hip,t,L(T)*sc(c+'T')*(.62 if far_ else .3));up_=at(hip,t,-6);W=(15 if w=='f' else 16)*sc(c+'T');V=(13 if far_ else 1)*sc(c+'T')
        n=lambda p,r,g=90:at(p,t+g,r)
        if not far_:W*=.6
        m0=mask([n(up_,W),n(up_,-W),n(m,-V),n(m,V)],1.5)
        col=Image.new('RGBA',base.size,tuple(round(v*light) for v in DARK[w])+(255,));col.putalpha(m0);base.alpha_composite(col)
    for q,d,g in((c+'F',ank,f),(c+'S',knee,s),(c+'T',hip,t)):
        if q[1]=='T':pants()
        pk,poly,a,b=P[q];put(base,cut(up(cell(w,pk)),poly),a,d,g-ang(a,b),sc(q),light)
    SOLE[w,k,side]=[round(v) for p in SOLES[w,c] for v in move(p,F[2],ank,f-ang(F[2],F[3]),sc(c+'F'))]
    if LOG:print(w,k,side,'膝',[round(v) for v in knee],'踝',[round(v) for v in ank],'腳尖',[round(v) for v in at(ank,f,L(F)*sc(c+'F'))])
def frame(w,k,art=None):
    src=up(art or cell(w,k));body=src.copy()
    inv=ImageChops.invert(mask(ERASE[w][k]));body.putalpha(ImageChops.multiply(src.getchannel('A'),inv))
    o=Image.new('RGBA',src.size)
    if (w,k) in BACK:
        b=mask(BACK[w,k]);tail=body.copy();tail.putalpha(ImageChops.multiply(body.getchannel('A'),b));o.alpha_composite(tail)
        body.putalpha(ImageChops.multiply(body.getchannel('A'),ImageChops.invert(b)))
    leg(o,w,k,'far',.8)
    leg(o,w,k,'near',1)
    o.alpha_composite(body)
    return o.resize((512,512),Image.LANCZOS),body
# 哪張圖的哪一格，下半身跟跳躍圖的哪一格一樣（空中揮鎚、大絕躍起當初就是拿跳躍圖的下半身畫的，位置也相同）
SHEETS={'jump':(SRC,6,{'f':{2:2,3:3,4:4},'m':{2:2,3:3,4:4}}),
 'attack':({w:f'{ROOT}/assets/hd-air/hero-builder-{w}-attack.webp' for w in 'fm'},2,{'f':{0:2,1:3,2:4,3:2},'m':{0:2,1:2,2:4,3:2}}),
 'quake':({w:f'{ROOT}/assets/hd75/hero-builder-{w}-quake.webp' for w in 'fm'},4,{'f':{2:2,3:2,4:3,5:4},'m':{2:2,3:2,4:2,5:4}})}
if __name__=='__main__':
    marks=json.load(open(f'{ROOT}/tools/foot-marks.json')) if not LOG else None
    for name,(src,cols,use) in SHEETS.items():
        for w in 'fm':
            im=Image.open(src[w]).convert('RGBA').copy();sh=Image.new('RGB',(len(use[w])*512,2*512),(150,160,175))
            for i,(n,k) in enumerate(use[w].items()):
                box=(n%cols*512,n//cols*512);old=im.crop((*box,box[0]+512,box[1]+512));new=frame(w,k,old)[0];im.paste(new,box)
                if LOG:print(name,w,n,'最低',new.getchannel('A').point(lambda v:255*(v>120)).getbbox()[3])
                for j,p in enumerate((old,new)):sh.paste(p,(i*512,j*512),p)
                if marks:marks['builder-'+w]['air' if name=='attack' else name][n]=[SOLE[w,k,'far'],SOLE[w,k,'near']]
            if LOG:sh.save(f'{sys.argv[1]}/{w}-{name}.png')
            else:
                if os.path.exists(f'{ROOT}/{OUT}/hero-builder-{w}-{name}.webp') and '--force' not in sys.argv:sys.exit(f'{OUT} 已經有圖了：上線的圖不可覆蓋，先把 OUT 換成新資料夾')
                os.makedirs(f'{ROOT}/{OUT}',exist_ok=True);im.save(f'{ROOT}/{OUT}/hero-builder-{w}-{name}.webp','WEBP',quality=95,method=6,exact=False)
    if marks:open(f'{ROOT}/tools/foot-marks.json','w').write('{\n'+',\n'.join(f'"{k}":'+json.dumps(v,separators=(',',':')) for k,v in marks.items())+'}\n')
