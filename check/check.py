import base64, datetime, json, os, re, subprocess, sys, time, urllib.request as U, urllib.error
API = sys.argv[1]; OUT = '/tmp/out'; os.makedirs(OUT, exist_ok=True)
UID = open('/tmp/uid').read().strip(); PKG = 'app.myme.healthrelay'
JST = datetime.timezone(datetime.timedelta(hours=9)); today = datetime.datetime.now(JST).date()
day = lambda n: (today + datetime.timedelta(days=n)).isoformat()
log = open(OUT + f'/log{API}.txt', 'w'); bad = []
def say(*a):
    s = ' '.join(map(str, a)); print(s, flush=True); log.write(s + '\n'); log.flush()
def ok(name, c, more=''):
    say('OK ' if c else 'NG ', name, more if not c else '')
    if not c: bad.append(name)
def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120); return r.stdout if raw else (r.stdout + r.stderr).decode(errors='replace')
sh = lambda c: adb('shell', c)
BASE = 'http://localhost:8080/v1/projects/myme-c829c/databases/(default)/documents'
def http(url, data=None, method=None, tok='owner'):
    q = U.Request(url, None if data is None else json.dumps(data).encode(), {'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json'}, method=method)
    try:
        with U.urlopen(q) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def enc(v):
    if isinstance(v, bool): return {'booleanValue': v}
    if isinstance(v, int): return {'integerValue': str(v)}
    if isinstance(v, float): return {'doubleValue': v}
    if v is None: return {'nullValue': None}
    if isinstance(v, str): return {'stringValue': v}
    if isinstance(v, list): return {'arrayValue': {'values': [enc(x) for x in v]}}
    return {'mapValue': {'fields': {k: enc(x) for k, x in v.items()}}}
def dec(v):
    k, x = next(iter(v.items()))
    return int(x) if k == 'integerValue' else [dec(i) for i in x.get('values', [])] if k == 'arrayValue' else {a: dec(b) for a, b in x.get('fields', {}).items()} if k == 'mapValue' else x
put = lambda p, o: http(f'{BASE}/users/{UID}/{p}', {'fields': enc(o)['mapValue']['fields']}, 'PATCH')
def get(p):
    c, j = http(f'{BASE}/users/{UID}/{p}'); return None if c == 404 else {k: dec(v) for k, v in j.get('fields', {}).items()}
def nodes():
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
        if '<node' in x: break
        time.sleep(1)
    return [dict(re.findall(r'([\w-]+)="([^"]*)"', n)) for n in re.findall(r'<node ([^>]*)>', x)]
def find(t):
    for n in nodes():
        if t in (n.get('text'), n.get('content-desc')): return n
def tap(t):
    n = find(t)
    if not n: ok('見つからない ' + t, False, [(m.get('text') or m.get('content-desc')) for m in nodes() if m.get('text') or m.get('content-desc')]); return False
    a = list(map(int, re.findall(r'\d+', n['bounds']))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); return True
def shot(n): open(f'{OUT}/{API}-{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def host(w, h, name=None, wait=2.5):
    sh(f'am start -S -n {PKG}/.HostActivity --ei w {w} --ei h {h}'); time.sleep(wait)
    if name: shot(name)
def until(f, sec=40):
    t = time.time()
    while time.time() - t < sec:
        if f(): return True
        time.sleep(1)
    return False
texts = lambda: [n.get('text') for n in nodes() if n.get('text')]

# ---- 前の中継アプリを入れて、連携コードを入れておく
say(adb('install', '/tmp/old.apk')); adb('root'); time.sleep(3); adb('wait-for-device')
sh(f'am start -n {PKG}/.MainActivity'); time.sleep(5)
code = base64.urlsafe_b64encode(json.dumps({'u': UID, 'r': 'first'}).encode()).decode().rstrip('=')
def edit(): return next((n for n in nodes() if n.get('class') == 'android.widget.EditText'), None)
f = edit()
if f:
    a = list(map(int, re.findall(r'\d+', f['bounds']))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(2); sh('input text ' + code); time.sleep(2); say('入力', (edit() or {}).get('text', '')[:20], len(code))
    if 'mInputShown=true' in sh('dumpsys input_method | grep mInputShown'): sh('input keyevent 4'); time.sleep(1)
    tap('コードを保存'); time.sleep(3); shot('old')
P = f'/data/data/{PKG}/shared_prefs/relay.xml'
before = sh('cat ' + P); ok('前のアプリに連携コードが入った', 'first' in before, before[:300])
if 'first' not in before:
    # 画面から入れられなかったら、前のアプリが残すのと同じ形で置く
    sh('am force-stop ' + PKG); own = sh(f'stat -c %u:%g /data/data/{PKG}').strip()
    open('/tmp/relay.xml', 'w').write(f"<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n<string name=\"uid\">{UID}</string>\n<string name=\"refresh\">first</string>\n</map>\n")
    adb('push', '/tmp/relay.xml', P); sh(f'chown {own} {P}; chmod 660 {P}; restorecon {P}')
work = lambda: sorted(sh(f'sqlite3 /data/data/{PKG}/no_backup/androidx.work.workdb "select worker_class_name,interval_duration from workspec where interval_duration>0"').split())
w0 = work()
v = lambda: re.findall(r'versionName=(\S+)', sh(f'dumpsys package {PKG}'))[:1]
say('前の版', v()); jobs0 = sh(f'dumpsys jobscheduler | grep -c {PKG}/')
# ---- 公開するものをそのまま上書き
r = adb('install', '-r', '/tmp/new.apk'); ok('上書きで入る', 'Success' in r, r)
ok('版', v() == ['1.6'], v()); ok('連携コードが残る', 'first' in sh('cat ' + P))
sh(f'am start -n {PKG}/.MainActivity'); time.sleep(3); shot('relay'); ok('中継アプリが開く', any('連携コード：入っています' in t for t in texts()), texts())
say('自動の作業', w0, work()); ok('自動の作業が同じ', w0 and w0 == work())
ok('ウィジェットの一覧に出る', 'DiaryWidget' in sh('dumpsys appwidget'))
sh('am force-stop ' + PKG)
r = adb('install', '-r', '/tmp/test.apk'); ok('確かめ用が入る', 'Success' in r, r); sh(f'appwidget grantbind --package {PKG} --user 0')
host(200, 70, 'browser'); sh('logcat -c'); tap('日記を書く'); time.sleep(2); l = sh("logcat -d | grep -a 'START u0' | grep -a myme-c829c"); ok('MYMEが入っていなければブラウザ', 'com.android.chrome' in l or 'browser' in l, l[:300])
r = adb('install', '-r', '/tmp/fake.apk'); ok('にせMYMEが入る', 'Success' in r, r)
want = {330: '話す 写真 日記を書く', 250: '話す 写真 日記を書く', 200: '話す 写真 書く', 180: '話す 写真 書く', 165: '日記を書く', 150: '日記を書く', 110: '書く', 70: '', 50: ''}
for w, t in want.items():
    host(w, 70, f'w{w}', 2); d = [n.get('content-desc') for n in nodes()]; x = texts()
    got = ' '.join((['話す'] if '話して日記を書く' in d else []) + (['写真'] if '写真から日記を書く' in d else []) + x); ok(f'幅{w}', got == t, got)
say('見える相手', [x for x in sh('dumpsys package queries | grep -A3 -i webapk').splitlines()[:6]])
for name, key in [('日記を書く', 'diary'), ('話して日記を書く', 'voice'), ('写真から日記を書く', 'photo')]:
    host(300, 70, None, 2); tap(name); time.sleep(2); x = texts(); ok('押した先 ' + key, x[-1:] == [f'GOT https://myme-c829c.web.app/?new={key}#/hibi'], x)
host(300, 48, 'low'); sh('settings put system font_scale 1.3'); time.sleep(1); host(300, 70, 'big300'); host(180, 70, 'big180'); host(100, 70, 'big100'); sh('settings put system font_scale 1.0')
ok('2回目も同じ', (host(302, 70, None, 2), tap('日記を書く'), time.sleep(2), 'new=diary' in ' '.join(texts()))[-1])
sh('cmd connectivity airplane-mode enable'); time.sleep(1); host(301, 70, None, 2); tap('日記を書く'); time.sleep(2); ok('電波なしでも開く', 'new=diary' in ' '.join(texts()), texts()); sh('cmd connectivity airplane-mode disable')
ok('連携コードは最後まで残る', 'first' in sh('cat ' + P))
crash = sh("logcat -d -b crash | tail -40"); ok('落ちていない', PKG not in crash, crash); say('NG', len(bad), bad)

# 絵を小さくまとめて、記録に書き出す
import glob, io
from PIL import Image, ImageDraw
def cut(p):
    im = Image.open(p).convert('RGB'); W, H = im.size
    if not any(k in p for k in ('relay', 'old')): im = im.crop((0, int(H*.42), W, int(H*.58)))
    im.thumbnail((400, 640)); d = ImageDraw.Draw(im); d.text((4, 2), os.path.basename(p)[3:-4], fill='white'); return im
ims = [cut(p) for p in sorted(glob.glob(f'{OUT}/{API}-*.png'), key=os.path.getmtime)]; n = 4
sheet = Image.new('RGB', (n*400, -(-len(ims)//n)*160), 'black')
for i, im in enumerate(ims): sheet.paste(im, (i % n*400, i//n*160))
b = io.BytesIO(); sheet.save(b, 'WEBP', quality=78); t = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(t), 4000): print('IMG:' + t[i:i+4000])
