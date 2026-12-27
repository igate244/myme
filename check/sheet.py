import base64,glob,io,sys
from PIL import Image,ImageDraw
W=int(sys.argv[2]); n=int(sys.argv[3]); H=int(sys.argv[4]); ims=[]
for p in sorted(glob.glob(sys.argv[1])):
    im=Image.open(p).convert('RGB'); im=im.resize((W,round(im.height*W/im.width))); im=im.crop((0,0,W,min(H,im.height))); ImageDraw.Draw(im).text((4,2),p.split('/')[-1][:-4],fill='#f80'); ims.append(im)
rows=[ims[i:i+n] for i in range(0,len(ims),n)]; hs=[max(i.height for i in r) for r in rows]; s=Image.new('RGB',(n*(W+8),sum(hs)+8*len(hs)),'#777'); y=0
for r,h in zip(rows,hs):
    for i,im in enumerate(r): s.paste(im,(i*(W+8),y))
    y+=h+8
b=io.BytesIO(); s.save(b,'WEBP',quality=80); t=base64.b64encode(b.getvalue()).decode()
for i in range(0,len(t),4000): print('IMG:'+t[i:i+4000])
