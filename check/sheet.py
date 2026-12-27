import base64,glob,io,sys
from PIL import Image
W=int(sys.argv[2])
for p in sorted(glob.glob(sys.argv[1])):
    im=Image.open(p).convert('RGB'); im=im.resize((W,round(im.height*W/im.width))) if im.width>W else im
    b=io.BytesIO(); im.save(b,'WEBP',quality=86); t=base64.b64encode(b.getvalue()).decode(); n=p.split('/')[-1][:-4]
    for i in range(0,len(t),4000): print(f'IMG:{n}:{t[i:i+4000]}')
import gzip,json
s=json.dumps({p.split('/')[-1][:-5]:open(p).read() for p in glob.glob('/tmp/snap/*.html')}|{'css-'+l:open(glob.glob(f'/tmp/dist-{l}/assets/*.css')[0]).read() for l in ('now','b','c')},ensure_ascii=False)
t=base64.b64encode(gzip.compress(s.encode(),9)).decode()
for i in range(0,len(t),4000): print('SNAP:'+t[i:i+4000])
