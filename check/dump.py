import base64,glob,io,sys
from PIL import Image
for p in sorted(glob.glob(sys.argv[1])):
    im=Image.open(p).convert('RGB'); b=io.BytesIO(); im.save(b,'WEBP',quality=80); t=base64.b64encode(b.getvalue()).decode(); name=p.split('/')[-1][:-4]
    print('SHOT:'+name)
    for i in range(0,len(t),6000): print('IMG:'+t[i:i+6000])
