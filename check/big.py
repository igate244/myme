# 確かめ用の、作りものの大きい写真・変わった形の写真
import io,os,struct
from PIL import Image
import random
os.makedirs('/tmp/big',exist_ok=True); random.seed(1)
def ex(date,orient=1,thumb=None):
    e=Image.Exif(); e[0x0112]=orient; e.get_ifd(0x8769)[0x9003]=date; b=e.tobytes()
    return b
noise=Image.frombytes('RGB',(1500,1125),random.randbytes(1500*1125*3)).resize((3000,2250),Image.BICUBIC)
art=Image.open('check/art/sea.jpg').convert('RGB')
art.resize((12000,9000),Image.BICUBIC).save('/tmp/big/huge.jpg',quality=88,exif=ex('2024:05:06 10:00:00'))
art.resize((1200,900)).save('/tmp/big/turned.jpg',quality=90,exif=ex('2023:07:08 10:00:00',6))
Image.new('RGBA',(800,600),(200,80,40,120)).save('/tmp/big/clear.png')
open('/tmp/big/broken.jpg','wb').write(b'not a photo'*50)
t=io.BytesIO(); Image.open('check/art/lion.jpg').convert('RGB').resize((160,175)).save(t,'JPEG'); t=t.getvalue()
# HEIC のふり：開けない中身の中に、Exif（日付と小さい絵）だけ入れる
tiff=bytearray(b'II*\0'+struct.pack('<I',8)); tiff+=struct.pack('<H',1)+struct.pack('<HHII',0x8769,4,1,26)+struct.pack('<I',44)
tiff+=struct.pack('<H',1)+struct.pack('<HHII',0x9003,2,20,80)+struct.pack('<I',0); tiff=tiff.ljust(44,b'\0')
tiff+=struct.pack('<H',2)+struct.pack('<HHII',0x0201,4,1,110)+struct.pack('<HHII',0x0202,4,1,len(t))+struct.pack('<I',0); tiff=tiff.ljust(80,b'\0')+b'2022:09:10 10:00:00\0'; tiff=tiff.ljust(110,b'\0')+t
open('/tmp/big/inside.heic','wb').write(b'\0\0\0\x18ftypheic\0\0\0\0mif1heic'+b'\0'*40+b'Exif\0\0'+bytes(tiff)+random.randbytes(6000000))
open('/tmp/big/none.heic','wb').write(b'\0\0\0\x18ftypheic\0\0\0\0mif1heic'+random.randbytes(90000))
for i in range(40):
    im=noise.copy(); im.paste(art.resize((900,650)),(i*40%2000,i*30%1500)); im.save(f'/tmp/big/m{i}.jpg',quality=80)
print('大きい写真',{f:os.path.getsize('/tmp/big/'+f) for f in ['huge.jpg','m0.jpg','m1.jpg']})
