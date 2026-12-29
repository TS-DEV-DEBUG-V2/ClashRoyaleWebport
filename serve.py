# Runs the game on this computer:  python serve.py   then open http://localhost:8154
# (The game uses threads: browsers allow that only when the page is sent with the two Cross-Origin headers below, so opening
# index.html directly does not work.)
import functools, http.server, os, sys
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm', '.gz': 'application/octet-stream'}
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def log_message(self, *a): pass
    def send_head(self):                       # the game's files only
        if '/.' in self.path: self.send_error(404); return None
        return super().send_head()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8154
print(f'Clash Royale web port: http://localhost:{port}')
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=os.path.dirname(os.path.abspath(__file__)))).serve_forever()
