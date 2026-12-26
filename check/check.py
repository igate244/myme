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
ok('ウィジェットの一覧に出る', f'{PKG}/.HomeWidget' in sh('dumpsys appwidget') or f'{PKG}/{PKG}.HomeWidget' in sh('dumpsys appwidget'))
sh('am force-stop ' + PKG)
# ---- ここから、つなぐ先だけ手元に変えたもの
put('settings/todos', {'value': []})
r = adb('install', '-r', '/tmp/test.apk'); ok('確かめ用が入る', 'Success' in r, r); sh(f'appwidget grantbind --package {PKG} --user 0')
sh('cmd connectivity airplane-mode enable'); time.sleep(2)
host(360, 380, 'first-offline'); ok('はじめて・電波なし', any('読み込み中' in t for t in texts()), texts())
sh('cmd connectivity airplane-mode disable'); time.sleep(4)
ok('0件', until(lambda: 'ToDoはない' in texts(), 60), texts()); shot('empty')
todos = [
  {'id': 'a', 'title': '図書館に本を返す', 'addedAt': 1, 'due': day(-1)}, {'id': 'b', 'title': '太郎のくつを買う', 'addedAt': 2, 'due': day(0), 'important': True},
  {'id': 'c', 'title': 'ゴミ出し', 'addedAt': 3, 'due': day(0), 'repeat': 'weekly'}, {'id': 'd', 'title': 'とても長い題名のToDoがあったときに途中で切れて見えるか', 'addedAt': 4, 'due': day(0)},
  {'id': 'e', 'title': '花子と写真を撮る', 'addedAt': 5, 'due': day(3), 'note': 'メモ', 'zzz': {'keep': [1, 2.5]}}]
put('settings/todos', {'value': todos, 'keepme': 'x'}); put('settings/shopMemo', {'value': {'text': '牛乳\n卵\nゴミ袋', 'updatedAt': 1}}); 
import math
put('settings/widget', {'value': {'label': '銀行の残高', 'points': [z for i in range(13) for z in (round(i*1000/12), round(500+380*math.sin(i/2.1)))]}})
tap('新しくする'); ok('ToDoが出る', until(lambda: '図書館に本を返す' in texts()), texts()); shot('full')
tap('調子：いい'); time.sleep(1); shot('rated')
ok('調子が書けた', until(lambda: (get(f'bodyRatings/{day(0)}') or {}).get('rating') == 3), get(f'bodyRatings/{day(0)}')); say(get(f'bodyRatings/{day(0)}'))
tap('調子：いい（付けてある）'); ok('調子が消えた', until(lambda: get(f'bodyRatings/{day(0)}') is None))
# MYME 側で同時に足す
n = get('settings/todos')['value'] + [{'id': 'm', 'title': 'MYMEで足した', 'addedAt': 9, 'due': day(0)}]; put('settings/todos', {'value': n, 'keepme': 'x'})
tap('ゴミ出しを済みにする'); time.sleep(1); shot('done')
def done():
    x = {t['title'] + str(t.get('doneAt') is not None): t for t in get('settings/todos')['value']}; return x if 'ゴミ出しTrue' in x else None
ok('済みが書けた', until(done)); x = done() or {}
ok('MYMEで足した分が残る', 'MYMEで足したFalse' in x, x); ok('次の回', x.get('ゴミ出しFalse', {}).get('due') == day(7), x); ok('知らない項目も残る', get('settings/todos').get('keepme') == 'x' and x.get('花子と写真を撮るFalse', {}).get('zzz') == {'keep': [1, 2.5]}, x)
ok('足した分も出る', until(lambda: 'MYMEで足した' in texts()), texts())
tap('ゴミ出しをまだにする'); ok('戻せる', until(lambda: (lambda l: len(l) == 1 and l[0].get('doneAt') is None and l[0]['due'] == day(0))([t for t in get('settings/todos')['value'] if t['title'] == 'ゴミ出し'])), get('settings/todos'))
for w, h in [(360, 60), (150, 110), (180, 180), (360, 120), (360, 180), (360, 230), (360, 300), (360, 520), (270, 380)]: host(w, h, f'size-{w}x{h}', 1.6)
host(360, 380); sh('settings put system font_scale 1.3'); time.sleep(1); host(360, 380, 'bigfont'); sh('settings put system font_scale 1.0'); host(360, 380)
# 電波なしで押す
sh('cmd connectivity airplane-mode enable'); time.sleep(3); tap('調子：ふつう'); tap('図書館に本を返すを済みにする'); time.sleep(1); shot('offline')
sh('am kill ' + PKG); time.sleep(62); sh(f'am start -S -n {PKG}/.HostActivity --ei w 360 --ei h 380'); time.sleep(3); shot('offline-later'); say('電波なし', texts())
sh('cmd connectivity airplane-mode disable')
ok('つながったら送る', until(lambda: (get(f'bodyRatings/{day(0)}') or {}).get('rating') == 2 and any(t['id'] == 'a' and t.get('doneAt') for t in get('settings/todos')['value']), 90)); time.sleep(3); shot('back')
# 連携切れ
U.urlopen('http://localhost:9099/cut').read(); tap('新しくする'); ok('連携切れ', until(lambda: any('連携が切れている' in t for t in texts())), texts()); shot('cut')
tap('連携が切れている。押して入れ直す'); time.sleep(2); ok('中継アプリが開く（切れた時）', 'MainActivity' in sh('dumpsys activity activities | grep -i resumedactivity'))
U.urlopen('http://localhost:9099/ok').read(); host(360, 380); tap('新しくする'); ok('つなぎ直す', until(lambda: not any('連携が切れている' in t for t in texts())), texts())
# 押した先
for t, want in [('日記', 'new=diary#/hibi'), ('牛乳、卵、ゴミ袋', '#/todo'), ('銀行の残高', '#/money')]:
    host(360, 380); sh('logcat -c'); tap(t); time.sleep(2); l = sh("logcat -d | grep -a 'START u0' | grep -a myme-c829c"); ok('押した先 ' + t, 'https://myme-c829c.web.app/' in l, l[:300]); say(l.strip()[:200])
# 書く前に中身が変わっていたときの、サーバーの答え
c, j = http(BASE + ':commit', {'writes': [{'update': {'name': f'projects/myme-c829c/databases/(default)/documents/users/{UID}/settings/todos', 'fields': {}}, 'currentDocument': {'updateTime': '2020-01-01T00:00:00Z'}}]}); say('古い時', c, j.get('error', {}).get('status'))
c, j = http(BASE + ':commit', {'writes': [{'update': {'name': f'projects/myme-c829c/databases/(default)/documents/users/{UID}/settings/todos', 'fields': {}}, 'currentDocument': {'exists': False}}]}); say('もうある時', c, j.get('error', {}).get('status'))
crash = sh("logcat -d -b crash | tail -40"); ok('落ちていない', PKG not in crash, crash)
say('NG', len(bad), bad)

# 絵を小さくまとめて、記録に書き出す
import glob, io
from PIL import Image, ImageDraw
def cut(p):
    im = Image.open(p).convert('RGB'); W, H = im.size
    if not any(k in p for k in ('relay', 'old')): im = im.crop((0, int(H*.2), W, int(H*.8)))
    im.thumbnail((400, 640)); d = ImageDraw.Draw(im); d.text((4, 2), os.path.basename(p)[3:-4], fill='white'); return im
ims = [cut(p) for p in sorted(glob.glob(f'{OUT}/{API}-*.png'), key=os.path.getmtime)]; n = 6
sheet = Image.new('RGB', (n*400, -(-len(ims)//n)*600), 'black')
for i, im in enumerate(ims): sheet.paste(im, (i % n*400, i//n*600))
b = io.BytesIO(); sheet.save(b, 'WEBP', quality=78); t = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(t), 4000): print('IMG:' + t[i:i+4000])
