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
    ns = nodes(); i = next((i for i, n in enumerate(ns) if label(n) == '1.7'), None); n = next((n for n in ns[i+1:] if n.get('text')), None) if i is not None else None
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
say(adb('install', '/tmp/old.apk')); sh('settings put system screen_off_timeout 1800000')
relay(); prefs(uid=UID, refresh='first'); relay(); w0 = work(); say('前の版', ver(), w0)
r = adb('install', '-r', '/tmp/new.apk'); ok('上書きで入る', 'Success' in r, r); ok('版', ver() == ['1.7'], ver()); ok('連携コードが残る', 'first' in sh('cat ' + P))
relay(); shot('relay-new'); t = texts(); ok('連携コードは入ったまま', any('連携コード：入っています' in x for x in t), t); ok('使用時間はまだと出る', any('スマホの使用時間：まだです' in x for x in t), t); ok('自動の作業が同じ', w0 and w0 == work(), work())

# ---- 許可の画面（本物の手順）
def scroll():
    for _ in range(3): sh('input swipe 500 1700 500 500 300'); time.sleep(.5)
def usage():
    relay(); scroll(); ok('⑤のボタン', tap('^使用状況へのアクセスを開く$'), texts()); time.sleep(2)
usage(); shot('usage-access'); say('使用状況へのアクセスの画面', texts())
say('いまの画面', re.findall(r'topResumedActivity.*|mResumedActivity.*', sh('dumpsys activity activities'))[:1])
relay(); scroll(); shot('relay-bottom'); tap('^アプリ情報を開く$'); time.sleep(2); shot('app-info'); say('アプリ情報', texts())
# 外から入れたアプリと同じ「制限付き設定」の状態にする
if API >= 33:
    say('入れ方の指定', sh('pm help | grep -i -A2 package-source'))
    say(sh(f'cmd appops set {PKG} ACCESS_RESTRICTED_SETTINGS ignore'), sh(f'cmd appops get {PKG}')[:600])
    usage(); shot('restricted-1'); say('制限', texts())
    permit(); shot('restricted-2'); say('押したあと', texts()); say('制限中に許可できた？', 'GET_USAGE_STATS: allow' in sh(f'cmd appops get {PKG}'))
    for _ in range(3):
        sh('input keyevent 4'); time.sleep(2); x = texts()
        if any('⑤' in y or '④' in y for y in x): break
    ok('戻ると中継アプリ', any('⑤' in y or '④' in y for y in x), x)
    relay(); scroll(); tap('^アプリ情報を開く$'); time.sleep(2); say('︙', tap('その他のオプション|More options')); time.sleep(1); shot('menu'); say('メニュー', texts())
    say('押す', tap('制限|estricted')); time.sleep(2); shot('menu-after'); say('そのあと', texts(), sh(f'cmd appops get {PKG} ACCESS_RESTRICTED_SETTINGS'))
    sh(f'cmd appops set {PKG} GET_USAGE_STATS default')
usage(); permit(); shot('allowed'); a = sh(f'cmd appops get {PKG} GET_USAGE_STATS'); say(a, texts()); ok('画面から許可できた', 'allow' in a, texts())
sh(f'cmd appops set {PKG} GET_USAGE_STATS default')

# ---- 手元の Firestore につないだもの
r = adb('install', '-r', '/tmp/test.apk'); ok('確かめ用が入る', 'Success' in r, r)
for p in ['READ_STEPS', 'READ_HEART_RATE', 'READ_SLEEP', 'READ_OXYGEN_SATURATION', 'READ_EXERCISE', 'READ_DISTANCE', 'READ_HEALTH_DATA_IN_BACKGROUND']: say(p, sh(f'pm grant {PKG} android.permission.health.{p}').strip()[:120])
wipe(); prefs(uid=UID, refresh='first'); relay(); scroll(); sh('input swipe 500 500 500 1500 300'); time.sleep(1)
def sync():
    for _ in range(5):
        if tap('^今すぐ同期$'): break
        sh('input swipe 500 600 500 1100 300'); time.sleep(.5)
    time.sleep(8)
sync(); x = sh('cat ' + P); a0 = re.findall(r'"lastSync">([^<]*)', x); say('許可なしの同期', a0, docs('health')); ok('許可なしでは何も送らない', docs('phone') == {} and 'phoneSync' not in x, x)
if API >= 34: ok('からだは許可なしでも最後まで', '失敗' not in ' '.join(a0) and a0, a0)
# 使う：設定20秒 → ホーム10秒 → 連絡先15秒 → 画面を消して10秒 → 点けて10秒
sh(f'cmd appops set {PKG} GET_USAGE_STATS allow'); sh('locksettings set-disabled true')
other = 'com.android.contacts' if 'com.android.contacts' in sh('pm list packages') and 'google' not in sh('pm list packages contacts') else None
prefs(uid=UID, refresh='first'); relay(); time.sleep(8); D = datetime.datetime.now(JST).date().isoformat(); A = {a['n']: a['s'] for a in json.loads(docs('phone').get(D, {}).get('apps', '[]'))}; say('使う前', A)
sh('am force-stop com.android.settings'); sh('input keyevent 3'); time.sleep(2)
sh('am start -a android.settings.SETTINGS'); time.sleep(20); sh('input keyevent 3'); time.sleep(10)
sh("am start -a android.intent.action.VIEW -d content://contacts/people || am start -a android.intent.action.MAIN -c android.intent.category.APP_CONTACTS"); time.sleep(15); top = re.findall(r'(?:topResumedActivity|mResumedActivity).*? u0 (\S+?)/', sh('dumpsys activity activities'))[:1]; say('開いた', top)
sh('input keyevent 26'); time.sleep(10); sh('input keyevent 224'); time.sleep(1); sh('input keyevent 82'); time.sleep(10); sh('input keyevent 3'); time.sleep(3)
skew = int(sh('date +%s%3N')) - int(time.time() * 1000); bed = int(sh('date +%s%3N')) - 1500; say('仮のスマホの時計のずれ（ミリ秒）', skew); d = datetime.datetime.now(JST).date().isoformat()
prefs(uid=UID, refresh='first', sleepStarts=json.dumps({d: bed})); relay(); time.sleep(10)
x = sh('cat ' + P); say('許可して開いただけ', re.findall(r'"(?:lastSync|phoneSync)">([^<]*)', x)); shot('sent'); ok('画面に送ったと出る', any(re.search('スマホの使用時間：\\d+日分を送信', y) for y in texts()), texts())
got = docs('phone'); say('届いた', json.dumps(got, ensure_ascii=False)); g = got.get(d, {}); apps = {a['n']: a['s'] for a in json.loads(g.get('apps', '[]'))}
say('アプリ', apps); used = {k: v - A.get(k, 0) for k, v in apps.items() if v - A.get(k, 0) > 1}; say('この間に増えた', used); ok('設定は20秒くらい', any(k in ('設定', 'Settings') and 17 <= v <= 23 for k, v in used.items()), used); ok('連絡先は25秒くらい（画面を消した10秒は入らない）', any(k in ('連絡帳', '連絡先', 'Contacts') and 21 <= v <= 30 for k, v in used.items()), used); ok('名前の無いものは出ない', not any('.' in k for k in apps), apps); ok('寝る前の分が入る', g.get('bedAtMs') == bed and g.get('bedSec', 0) >= 40, g); ok('送る項目はこれだけ', set(g) <= {'totalSec', 'untilMs', 'apps', 'bedSec', 'bedAtMs', 'updatedAt'}, g)
# 自動の作業だけで送られるか。入れ直したての形にして、からだの許可が無くて止まっても、使用時間は送られるか
wipe(); sh('pm clear ' + PKG); prefs(uid=UID, refresh='first', sleepStarts=json.dumps({d: bed}), phoneSync='前の結果'); sh(f'cmd appops set {PKG} GET_USAGE_STATS allow'); relay(); time.sleep(25)
x = sh('cat ' + P); ok('自動の作業だけで届く', d in docs('phone'), (list(docs('phone')), x)); say('そのときのからだ', re.findall(r'"lastSync">([^<]*)', x)); ok('からだは前と同じ断り', '許可が足りません' in x or 'ヘルスコネクトが使えません' in x, x)
sh(f'cmd appops set {PKG} GET_USAGE_STATS ignore'); wipe(); relay(); sync(); ok('許可を外すと送らない', docs('phone') == {}, docs('phone')); 
crash = sh('logcat -d -b crash | tail -40'); ok('落ちていない', PKG not in crash, crash)
say('NG', len(bad), bad)
sys.exit(1 if bad else 0)
