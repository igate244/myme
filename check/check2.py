import base64, datetime, json, os, re, subprocess, sys, time, urllib.request as U, urllib.error
API = int(sys.argv[1]); OUT = '/tmp/out'; os.makedirs(OUT, exist_ok=True)
UID = open('/tmp/uid').read().strip(); PKG = 'app.myme.healthrelay'
JST = datetime.timezone(datetime.timedelta(hours=9)); bad = []; k = [0]
def say(*a): print(' '.join(map(str, a)), flush=True)
def ok(name, c, more=''):
    say('OK ' if c else 'NG ', name, more if not c else '')
    if not c: bad.append(name)
def adb(*a, raw=False, t=120):
    try: r = subprocess.run(['adb', *a], capture_output=True, timeout=t); return r.stdout if raw else (r.stdout + r.stderr).decode(errors='replace')
    except subprocess.TimeoutExpired: return b'' if raw else 'TIMEOUT'
sh = lambda c: adb('shell', c)
BASE = 'http://localhost:8080/v1/projects/myme-c829c/databases/(default)/documents'
def http(url):
    try:
        with U.urlopen(U.Request(url, None, {'Authorization': 'Bearer owner'})) as r: return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return {}
def docs(c):
    out = {}
    for d in http(f'{BASE}/users/{UID}/{c}').get('documents', []): out[d['name'].split('/')[-1]] = {k: (int(v['integerValue']) if 'integerValue' in v else list(v.values())[0]) for k, v in d.get('fields', {}).items()}
    return out
def wipe(): U.urlopen(U.Request('http://localhost:8080/emulator/v1/projects/myme-c829c/databases/(default)/documents', method='DELETE'))
def nodes():
    x = ''
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
        if '<node' in x: break
        time.sleep(1)
    return [dict(re.findall(r'([\w-]+)="([^"]*)"', n)) for n in re.findall(r'<node ([^>]*)>', x)]
label = lambda n: n.get('text') or n.get('content-desc') or ''
texts = lambda: [label(n) for n in nodes() if label(n)]
def tap(pat):
    n = next((n for n in nodes() if re.search(pat, label(n))), None)
    if not n: return False
    a = list(map(int, re.findall(r'\d+', n['bounds']))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(2); return True
def shot(n): k[0] += 1; open(f'{OUT}/{k[0]:02d}-{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
def relay(stop=True):
    if stop: sh('am force-stop ' + PKG)
    sh(f'am start -n {PKG}/.MainActivity'); time.sleep(4)
def permit():
    ns = nodes(); i = next((i for i, n in enumerate(ns) if label(n) in ('1.7', '1.8')), None); n = next((n for n in ns[i+1:] if n.get('text')), None) if i is not None else None
    if not n: return False
    say('押す所', label(n)); a = list(map(int, re.findall(r'\d+', n['bounds']))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(3); return True
P = f'/data/data/{PKG}/shared_prefs/relay.xml'
def prefs(**kv):
    sh('am force-stop ' + PKG); own = sh(f'stat -c %u:%g /data/data/{PKG}').strip()
    open('/tmp/relay.xml', 'w').write("<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n" + ''.join(f'<string name="{a}">{b.replace(chr(34), "&quot;")}</string>\n' for a, b in kv.items()) + '</map>\n')
    sh(f'mkdir -p /data/data/{PKG}/shared_prefs; chown {own} /data/data/{PKG}/shared_prefs'); adb('push', '/tmp/relay.xml', P); sh(f'chown {own} {P}; chmod 660 {P}; restorecon -R /data/data/{PKG}')
work = lambda: sorted(sh(f'sqlite3 /data/data/{PKG}/no_backup/androidx.work.workdb "select worker_class_name,interval_duration from workspec where interval_duration>0"').split())
ver = lambda: re.findall(r'versionName=(\S+)', sh(f'dumpsys package {PKG}'))[:1]

# ---- 前の版 → 公開するものを上書き（日本語の画面にする）
adb('root'); time.sleep(3); adb('wait-for-device'); sh('setprop persist.sys.locale ja-JP; setprop ctl.restart zygote'); time.sleep(20)
for _ in range(60):
    if sh('getprop sys.boot_completed').strip() == '1' and 'Service package: found' in sh('service check package') and 'Service activity: found' in sh('service check activity'): break
    time.sleep(2)
time.sleep(25); sh('input keyevent 82'); sh('wm dismiss-keyguard'); say('言葉', sh('getprop persist.sys.locale'))

# 許可を画面で押したあと、「戻る」／「ホームへ行って中継に戻らない」のどちらでも届くか。1.7（公開中）と1.8
def fresh(apk):
    r = adb('install', '-r', apk); assert 'Success' in r, r
    sh('pm clear ' + PKG); sh(f'cmd appops set {PKG} GET_USAGE_STATS default')
    for p in ['READ_STEPS', 'READ_HEART_RATE', 'READ_SLEEP', 'READ_OXYGEN_SATURATION', 'READ_EXERCISE', 'READ_DISTANCE']: sh(f'pm grant {PKG} android.permission.health.{p}')
    prefs(uid=UID, refresh='first'); wipe(); relay()
    x = texts(); assert any('連携コード：入っています' in y for y in x), (x, sh(f'ls -lZ {P}; cat {P}'))
    for _ in range(3): sh('input swipe 500 1700 500 500 300'); time.sleep(.5)
    assert tap('^使用状況へのアクセスを開く$'), texts()
def wait(sec=40):
    t = time.time()
    while time.time() - t < sec:
        if docs('phone'): return round(time.time() - t)
        time.sleep(1)
for name in ['1.7', '1.8']:
    for way, key in [('戻る', 4), ('ホームへ', 3)]:
        fresh(f'/tmp/test{name}.apk'); permit(); say('許可', sh(f'cmd appops get {PKG} GET_USAGE_STATS').strip()); sh(f'input keyevent {key}'); s = wait()
        say('結果', name, way, '届いた 秒' if s is not None else '届かない', s, re.findall(r'"phoneSync">([^<]*)', sh('cat ' + P)))
        if name == '1.8': ok(f'{name} {way}', s is not None)
# 前に失敗が残っていても、開けば送り直す
wipe(); prefs(uid=UID, refresh='first', phoneSync='失敗（前の）'); relay(); ok('失敗のあとも開けば届く', wait() is not None); shot('after')
r = adb('install', '-r', '/tmp/new.apk'); ok('公開する形も同じ鍵で入る', 'Success' in r, r)
crash = sh('logcat -d -b crash | tail -40'); ok('落ちていない', PKG not in crash, crash); say('NG', len(bad), bad); sys.exit(1 if bad else 0)
