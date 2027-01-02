"""前景剪影（T-120）：三種材質各兩張，low＝貼著地面那排、high＝從畫面頂垂下來。畫好就先模糊，遊戲裡不用即時算。
用法：python front.py <專案根目錄> [預覽圖]"""
import math,random,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
OUT=sys.argv[1]+'/assets/hd99/light/';random.seed(4);made=[]
INK=[(9,13,28,255),(13,20,40,255),(18,28,52,255),(7,10,22,255)];ink=lambda:random.choice(INK)
def leaf(d,x,y,s,a):
    p=[]
    for t in range(13):
        u=t/12*2*math.pi;r=s*(1+.35*math.cos(3*u))*(.62+.38*abs(math.cos(u/2)));p.append((x+math.cos(u+a)*r,y+math.sin(u+a)*r))
    d.polygon(p,fill=ink())
def gear(d,x,y,r,n,hole):
    p=[]
    for i in range(n*4):
        a=i/(n*4)*2*math.pi;k=r if i%4 in(1,2) else r*.84;p.append((x+math.cos(a)*k,y+math.sin(a)*k))
    d.polygon(p,fill=INK[1]);d.ellipse((x-r*hole,y-r*hole,x+r*hole,y+r*hole),fill=(10,14,30,0))
    for i in range(5):
        a=i/5*2*math.pi+.3;d.line((x,y,x+math.cos(a)*r*.8,y+math.sin(a)*r*.8),fill=INK[2],width=int(r*.13))
    d.ellipse((x-r*.2,y-r*.2,x+r*.2,y+r*.2),fill=INK[0])
def chain(d,x,y0,y1):
    y=y0;i=0
    while y<y1:
        if i%2:d.rounded_rectangle((x-4,y,x+4,y+30),4,fill=INK[1])
        else:d.rounded_rectangle((x-11,y,x+11,y+34),11,outline=INK[2],width=7)
        y+=25;i+=1
    return y
def ivy_low(d,W,H):
    for cx in (300,660,980):
        for _ in range(150):
            x=random.gauss(cx,150);top=300-170*math.exp(-((x-cx)/170)**2);leaf(d,x,random.uniform(top,320),random.uniform(13,27),random.random()*6)
    for x in range(40,W-30,20):leaf(d,x,300+random.uniform(-10,10),24,random.random()*6)
def ivy_high(d,W,H):
    edge=lambda x:max(0,min(1,(x-50)/120,(W-50-x)/120))
    for i in range(10):
        x=90+i*64+random.uniform(-16,16);L=random.uniform(120,380)*(1-abs(i-4)/12)*edge(x)
        for j in range(int(L/11)):y=j*11;leaf(d,x+math.sin(y/46+i)*13+random.uniform(-9,9),y,random.uniform(10,20)*(1-.4*y/max(L,1)),random.random()*6)
    for _ in range(170):
        x=random.uniform(50,W-50);leaf(d,x,random.uniform(-10,90)*edge(x),random.uniform(15,26)*(.4+.6*edge(x)),random.random()*6)
def iron_low(d,W,H):
    for x,y,r,n in ((330,330,150,14),(610,350,105,11),(960,345,135,13)):gear(d,x,y,r,n,.62)
    d.rounded_rectangle((60,292,W-60,312),8,fill=INK[0])
    for x in range(110,W-90,150):d.ellipse((x-13,289,x+13,315),fill=INK[2])
def iron_high(d,W,H):
    for x,L in ((130,210),(250,360),(520,290),(640,150)):
        y=chain(d,x,-12,L)
        if L>200:d.arc((x-24,y-8,x+24,y+42),-60,200,fill=INK[2],width=11)
    d.rounded_rectangle((70,-20,W-70,22),8,fill=INK[0]);gear(d,390,30,92,12,.6)
def rock(d,W,H,up):
    edge=lambda x:max(0,min(1,(x-20)/170,(W-20-x)/170))
    for k in range(3):
        p=[];x=20
        while x<W-20:
            spike=random.random()<.42;h=(random.uniform(.55,.95) if spike else random.uniform(.12,.3))*H*(1-k*.22)*edge(x)*(1 if up else .8);p.append((x,h));x+=random.uniform(24,62) if up else random.uniform(40,95)
        q=[(20,-9)]+p+[(W-20,-9)];d.polygon([(a,b if up else H-b) for a,b in q],fill=INK[(2,1,0)[k]])
def sheet(w,h,fn,blur,name):
    im=Image.new('RGBA',(w*2,h*2),(10,14,30,0));fn(ImageDraw.Draw(im),w*2,h*2);A=np.asarray(im.resize((w,h),Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur)),float)
    a=A[...,3:];im=Image.fromarray(np.concatenate([np.where(a>0,A[...,:3],[10,14,30]),a],-1).clip(0,255).astype('uint8'));im.save(OUT+name+'.webp',quality=82);made.append(im)
sheet(660,170,ivy_low,3.8,'fg-ivy-low');sheet(380,215,ivy_high,3.4,'fg-ivy-high')
sheet(660,170,iron_low,3.4,'fg-iron-low');sheet(380,215,iron_high,3,'fg-iron-high')
sheet(660,170,lambda d,w,h:rock(d,w,h,False),3.6,'fg-rock-low');sheet(380,215,lambda d,w,h:rock(d,w,h,True),3.2,'fg-rock-high')
if len(sys.argv)>2:
    s=Image.new('RGB',(1060,660),(70,90,130))
    for i,im in enumerate(made):s.paste(im,((i%2)*670,i//2*220),im)
    s.save(sys.argv[2])
