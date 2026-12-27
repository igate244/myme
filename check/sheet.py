import base64,glob,io,sys
from PIL import Image
W=int(sys.argv[2])
for p in sorted(glob.glob(sys.argv[1])):
    im=Image.open(p).convert('RGB'); im=im.resize((W,round(im.height*W/im.width))) if im.width>W else im
    b=io.BytesIO(); im.save(b,'WEBP',quality=84); t=base64.b64encode(b.getvalue()).decode(); n=p.split('/')[-1][:-4]
    for i in range(0,len(t),4000): print(f'IMG:{n}:{t[i:i+4000]}')
