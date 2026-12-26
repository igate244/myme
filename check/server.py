# ログインの代わり。/cut と /ok で、連携が切れた時を作る
import base64, json, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
UID = open('/tmp/uid').read().strip()
b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
cut = [False]
class H(BaseHTTPRequestHandler):
    def out(self, code, o):
        s = json.dumps(o).encode(); self.send_response(code); self.send_header('content-length', str(len(s))); self.end_headers(); self.wfile.write(s)
    def do_GET(self):
        cut[0] = self.path == '/cut'; self.out(200, {})
    def do_POST(self):
        self.rfile.read(int(self.headers.get('content-length', 0)))
        if cut[0]: return self.out(400, {'error': {'message': 'INVALID_REFRESH_TOKEN'}})
        n = int(time.time())
        t = b({'alg': 'none', 'typ': 'JWT'}) + '.' + b({'sub': UID, 'user_id': UID, 'iss': 'https://securetoken.google.com/myme-c829c', 'aud': 'myme-c829c', 'iat': n, 'exp': n + 3600, 'auth_time': n, 'firebase': {'sign_in_provider': 'google.com'}}) + '.'
        self.out(200, {'id_token': t, 'refresh_token': 'second', 'user_id': UID})
ThreadingHTTPServer(('0.0.0.0', 9099), H).serve_forever()
