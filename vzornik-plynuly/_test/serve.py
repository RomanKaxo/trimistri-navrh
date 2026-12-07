#!/usr/bin/env python3
# Statický server s gzipem pro text (jako živý web). Použití: serve.py <složka> <port> [--over <složka>] [--cache]
# --lan: poslouchá na všech rozhraních (jen pro měření na telefonu ve stejné síti); /?kuba=1[&rev=zive] vloží měřicí skript (_test/kuba-merit.js)
# --over: soubory z přepisovací složky mají přednost (např. _test/zive s živými skripty); --cache: místo no-store hlavička no-cache (kvůli zkoušce bfcache)
import sys, os, gzip, http.server, mimetypes
a = sys.argv[1:]
root, port = a[0], int(a[1])
over = a[a.index('--over') + 1] if '--over' in a else None
nocache = 'no-cache' if '--cache' in a else 'no-store'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *x, **k): super().__init__(*x, directory=root, **k)
    def log_message(s, *x): pass
    def do_GET(s):
        rel = s.path.split('?')[0].lstrip('/') or 'index.html'
        p = None
        if over and os.path.isfile(os.path.join(over, rel)): p = os.path.join(over, rel)
        if p is None:
            p = s.translate_path(s.path)
            if os.path.isdir(p): p = os.path.join(p, 'index.html')
        if not os.path.isfile(p): s.send_error(404); return
        data = open(p, 'rb').read(); ct = mimetypes.guess_type(p)[0] or 'application/octet-stream'
        qs = s.path.split('?', 1)[1] if '?' in s.path else ''
        if p.endswith('index.html') and 'kuba=1' in qs:
            h = data.decode('utf-8').replace('<head>', '<head><script src="_test/kuba-merit.js"></script>', 1)
            if 'rev=zive' in qs:
                for n in ('sterky', 'materialy', 'travertino'):
                    h = h.replace('assets/js/vzornik-%s.js' % n, '_test/zive/assets/js/vzornik-%s.js' % n)
            data = h.encode('utf-8')
        if p.endswith('.webp'): ct = 'image/webp'
        hdr = {'Content-Type': ct + ('; charset=utf-8' if ct.startswith('text') or ct.endswith('javascript') else ''), 'Cache-Control': nocache}
        if (ct.startswith('text') or 'javascript' in ct or ct.endswith('json')) and 'gzip' in s.headers.get('Accept-Encoding', ''):
            data = gzip.compress(data, 6); hdr['Content-Encoding'] = 'gzip'
        s.send_response(200)
        for k, v in hdr.items(): s.send_header(k, v)
        s.send_header('Content-Length', str(len(data))); s.end_headers(); s.wfile.write(data)
    do_HEAD = do_GET
http.server.ThreadingHTTPServer(('0.0.0.0' if '--lan' in a else '127.0.0.1', port), H).serve_forever()
