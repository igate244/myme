# アイコン生成（手元用。CIでは使わない）: python3 scripts/make-icons.py public/icons
# 2026-12-19 作り直し：暗い丸に、ひと回りしかけの線（人生の記録）と、今いる点。ほかの自作アプリと同じ落ち着いた丸アイコン
import math, sys
from PIL import Image, ImageDraw
S=2048; k=S/512
BG=(28,31,42,255); ARC=(165,180,252,255); CREAM=(243,239,230,255)
def mark(full=True):
    im=Image.new("RGBA",(S,S),BG if full else (0,0,0,0))
    d=ImageDraw.Draw(im)
    if not full:
        d.ellipse([0,0,S-1,S-1],fill=BG)
    r=168*k; w=int(36*k); c=S/2
    d.arc([c-r,c-r,c+r,c+r],start=-90,end=210,fill=ARC,width=w)
    # 丸い端（始点）
    def pt(a): return (c+r*math.cos(math.radians(a))- 0, c+r*math.sin(math.radians(a)))
    # PIL の arc の太さは内側に向かって付くので、線の中心は r - w/2
    rm=r-w/2
    def ptm(a): return (c+rm*math.cos(math.radians(a)), c+rm*math.sin(math.radians(a)))
    x,y=ptm(-90); d.ellipse([x-w/2,y-w/2,x+w/2,y+w/2],fill=ARC)
    x,y=ptm(210); R=28*k; d.ellipse([x-R,y-R,x+R,y+R],fill=CREAM)
    R=18*k; d.ellipse([c-R,c-R,c+R,c+R],fill=CREAM)
    return im
out=sys.argv[1]
full=mark(True); rnd=mark(False)
rnd.resize((512,512),Image.LANCZOS).save(f"{out}/icon-512.png")
rnd.resize((192,192),Image.LANCZOS).save(f"{out}/icon-192.png")
full.resize((180,180),Image.LANCZOS).save(f"{out}/apple-touch-icon.png")
# maskable：安全域（中央80%）に収めるため、少し縮めて背景を全面に
m=Image.new("RGBA",(S,S),BG); inner=full.resize((int(S*0.86),int(S*0.86)),Image.LANCZOS)
o=(S-inner.width)//2; m.paste(inner,(o,o)); m.resize((512,512),Image.LANCZOS).save(f"{out}/icon-maskable-512.png")
