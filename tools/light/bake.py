"""光影用圖的產生器：背景圖＋深度圖 → 遠景（補滿、模糊、半尺寸）、近景（去掉遠處）、燈與光束的位置。
用法：python bake.py <專案根目錄> <深度圖資料夾（每張背景一個 .npy，值越大越近）> <背景清單.json {貼圖鍵:路徑}> [只做哪幾張…，或 missing＝只補還沒做的]
產出：assets/hd99/light/*.webp，和 js/ui/room-light-art.js。深度圖用 Depth Anything V2 Small（Apache-2.0）在本機算。
cut 表＝自動切的遠近不對時，手動指定切在哪（0～1，越大切掉越多）；None＝這張是一整面牆，不分遠近。erase＝[左,上,右,下]（比例）：切剩的半截柱子整塊歸到遠景。"""
import json,os,sys,colorsys,numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT,DEPTH,LIST=sys.argv[1:4];ONLY=set(sys.argv[4:]);OUT=ROOT+'/assets/hd99/light/'
HERE=os.path.dirname(os.path.abspath(__file__));CUT=json.load(open(HERE+'/cut.json'))
def otsu(v):
    h,e=np.histogram(v,128);p=h/h.sum();c=(e[1:]+e[:-1])/2;w=np.cumsum(p);m=np.cumsum(p*c);b=(m[-1]*w-m)**2/np.maximum(w*(1-w),1e-6);i=b.argmax();return c[i],b[i]/max(v.var(),1e-9)
def guided(I,p,r=10,eps=40):
    f=lambda x:nd.uniform_filter(x,2*r+1);mi,mp=f(I),f(p);a=(f(I*p)-mi*mp)/(f(I*I)-mi*mi+eps);b=mp-a*mi;return f(a)*I+f(b)
def blobs(m,least):
    l,n=nd.label(m);s=nd.sum(m,l,range(1,n+1)) if n else [];return l,[i+1 for i in range(n) if s[i]>=least]
hexc=lambda c:'0x%02x%02x%02x'%tuple(int(max(0,min(255,x))) for x in c)
def bake(url):
    name=os.path.basename(url)[:-5];src=Image.open(ROOT+'/'+url).convert('RGB');W,H=src.size;a=np.asarray(src,np.float32);lum=a.mean(2)
    d=np.load(f'{DEPTH}/{name}.npy');d=nd.zoom(d,(H/d.shape[0],W/d.shape[1]),order=1)[:H,:W]
    t,sep=otsu(d[:int(H*.72)]);o=CUT.get(name,{});t=o.get('cut',t);info={'art':name.replace('bg-',''),'front':o.get('front','ivy')}
    split=t is not None
    if split:
        m=(d>t).astype(np.float32);m[int(H*.84):]=1
        for v in (1,0):
            l,big=blobs(m==v,W*H*.004);m[(m==v)&~np.isin(l,big)]=1-v
        for x0,y0,x1,y1 in o.get('erase',[]):m[int(y0*H):int(y1*H),int(x0*W):int(x1*W)]=0
        m=np.clip((guided(lum,nd.gaussian_filter(m,1.5))-.35)/.35,0,1);far=m<.5;share=float(far.mean());split=share>.05
    if split:
        k=2;q=a[:H//k*k,:W//k*k].reshape(H//k,k,W//k,k,3).mean((1,3));mk=nd.maximum_filter(m,13)[::k,::k][:H//k,:W//k];w=(1-mk)[...,None]
        fill=q.copy();g3=lambda x,r:np.stack([nd.gaussian_filter(x[...,i],r) for i in range(x.shape[2])],-1)
        for r in (160,60,24,9,4): # 先用最大範圍整片蓋掉近景，再一層層補細，不留鬼影
            den=g3(w,r);ok=np.ones_like(den) if r==160 else np.clip(den*4-.15,0,1);fill=fill*(1-mk[...,None]*ok)+g3(q*w,r)/np.maximum(den,1e-3)*mk[...,None]*ok
        f=g3(fill,1.35);f=f*np.array([.97,1,1.05])+g3(np.clip(q-120,0,255)*w,15)*.7
        f=f+np.random.default_rng(1).normal(0,1.1,f.shape[:2])[...,None] # 一點點顆粒：很暗的漸層才不會一階一階
        Image.fromarray(f.clip(0,255).astype('uint8')).save(OUT+info['art']+'-far.webp',quality=93,method=6)
        warm=np.clip(a-130,0,255)*(a[...,:1]>a[...,2:]*1.15);n=a+np.stack([nd.gaussian_filter(warm[...,i],16) for i in range(3)],-1)*.9
        im=Image.fromarray(n.clip(0,255).astype('uint8')).convert('RGBA');im.putalpha(Image.fromarray((m*255).astype('uint8')));im.save(OUT+info['art']+'-near.webp',quality=80,alpha_quality=60,method=6)
    info['split']=split
    # 燈：又亮又暖的小塊
    hot=(a[...,0]>205)&(a[...,0]>a[...,2]*1.45)&(lum>120);hot=nd.binary_dilation(hot,iterations=6);l,big=blobs(hot,W*H*.0007);L=[]
    for i in big:
        p=l==i;s=p.sum()
        if s>W*H*.03:continue
        cy,cx=nd.center_of_mass(p);c=a[p&(lum>100)].mean(0);h,sa,_=colorsys.rgb_to_hsv(*(c/255))
        if cy/H>.88:continue
        L.append((s,[round(cx/W,3),round(cy/H,3),int(min(190,max(90,s**.5*2.6))),tuple(x*255 for x in colorsys.hsv_to_rgb(h,min(1,max(.55,sa)),1))]))
    info['lamps']=[x[1] for x in sorted(L,key=lambda x:-x[0])[:o.get('lamps',7)]]
    # 光束：從透光的開口往下斜
    B=[]
    if split:
        l,big=blobs(far&(np.arange(H)[:,None]<H*.7),W*H*.006)
        for i in big:
            ys,xs=np.where(l==i);x0,x1=np.percentile(xs,[4,96]);y0=np.percentile(ys,4);c=a[l==i].mean(0);b=c.mean()
            n=max(1,min(4,round((x1-x0)/W*4)))
            for j in range(n):B.append((b*(x1-x0)/n,[round((x0+(x1-x0)*(j+.5)/n)/W,3),round(max(0,y0/H-.02),3),int(min(240,max(90,(x1-x0)/n*.7))),11,round(float(min(.34,.14+b/500)),2),tuple(c/c.max()*255*.75+64)]))
    info['beams']=sorted([x[1] for x in sorted(B,key=lambda x:-x[0])[:o.get('beams',4)]])
    c=a.mean((0,1));c=c/c.max();info['ambient']=tuple(255*(.74+.2*x) for x in c);info['share']=round(share,2) if t is not None else 0;info['sep']=round(float(sep),2);return info
def main():
    os.makedirs(OUT,exist_ok=True);urls=json.load(open(LIST));cache=HERE+'/light.json';done=json.load(open(cache)) if os.path.exists(cache) else {}
    for u in sorted(set(urls.values())):
        n=os.path.basename(u)[:-5]
        if ONLY=={'missing'} and u in done:continue
        if ONLY and ONLY!={'missing'} and n not in ONLY or not os.path.exists(f'{DEPTH}/{n}.npy'):continue
        done[u]=i=bake(u);print(n,'分層' if i['split'] else '不分層',i['share'],i['sep'],'燈',len(i['lamps']),'光束',len(i['beams']),flush=True)
    json.dump(done,open(cache,'w'),default=float)
    row=lambda k,i:f'  "{k}":{{art:"{i["art"]}",split:{str(i["split"]).lower()},front:"{i["front"] or ""}",ambient:{hexc(i["ambient"])},\n    lamps:['+','.join(f'[{x[0]},{x[1]},{x[2]},{hexc(x[3])}]' for x in i['lamps'])+'],\n    beams:['+','.join(f'[{x[0]},{x[1]},{x[2]},{x[3]},{x[4]},{hexc(x[5])}]' for x in i['beams'])+']}'
    open(ROOT+'/js/ui/room-light-art.js','w').write('''/* 每張背景的光影資料（T-120）：由 tools/light/bake.py 產生，不要手改；要調就改 tools/light/cut.json 再重跑。
   管：燈與光束在圖上的位置、有沒有分遠近層、用哪種前景。不管：怎麼畫（ui/room-light.js）。
   lamps＝[橫向比例, 縱向比例, 光暈大小, 顏色]；beams＝[橫向比例, 縱向比例, 寬, 斜度, 濃度, 顏色]；front＝前景剪影的種類 */
"use strict";
const LIGHT_ART="assets/hd99/light/";
const LIGHT_BG={
'''+',\n'.join(row(k,done[u]) for k,u in urls.items() if u in done)+'\n};\n')
main()
