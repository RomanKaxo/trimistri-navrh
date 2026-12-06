#!/usr/bin/env python3
# Statický server s gzipem pro text (jako živý web), bez cache; použití: serve.py <složka> <port>
import sys, os, gzip, http.server, mimetypes
root, port = sys.argv[1], int(sys.argv[2])
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=root,**k)
    def log_message(s,*a): pass
    def do_GET(s):
        p = s.translate_path(s.path)
        if os.path.isdir(p): p = os.path.join(p,'index.html')
        if not os.path.isfile(p): s.send_error(404); return
        data = open(p,'rb').read(); ct = mimetypes.guess_type(p)[0] or 'application/octet-stream'
        if p.endswith('.webp'): ct='image/webp'
        hdr = {'Content-Type': ct+('; charset=utf-8' if ct.startswith('text') or ct.endswith('javascript') else ''), 'Cache-Control':'no-store'}
        if (ct.startswith('text') or 'javascript' in ct or ct.endswith('json')) and 'gzip' in s.headers.get('Accept-Encoding',''):
            data = gzip.compress(data, 6); hdr['Content-Encoding']='gzip'
        s.send_response(200)
        for k,v in hdr.items(): s.send_header(k,v)
        s.send_header('Content-Length', str(len(data))); s.end_headers(); s.wfile.write(data)
    do_HEAD = do_GET
http.server.ThreadingHTTPServer(('127.0.0.1',port),H).serve_forever()
