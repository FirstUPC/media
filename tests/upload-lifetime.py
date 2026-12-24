"""Verify the upload outlives its tab. Run with Chromium or WebKit.

Use real HTTP on two loopback ports so a service worker, which can bypass
page route mocks, has absolutely no need for production access.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sys
from threading import Event, Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BACKEND = 'https://desktop-vjt2br2.tail385c9d.ts.net'
STARTED, RELEASE, SAVED = Event(), Event(), Event()
POSTS = []
SLIDE = b'a' * (12 * 1024 * 1024)
ROW = dict(id='saved', imageKey='only-image', titleStatus='queued', revision=1, published=False)
PAGE = """<input type=file><script type=module>
import {createUploadTransport} from './upload-transport.mjs';
import {createMediaClient, createUploadReceipt, BACKEND} from './auto-title.js';
const api=createMediaClient(async()=>'fixture-token',createUploadTransport(BACKEND));
const receipt=createUploadReceipt(api,{save:value=>localStorage.setItem('receipt',JSON.stringify(value))});
const saved=JSON.parse(localStorage.getItem('receipt'));
if(saved) {
  receipt.restore(saved);
  const row=await receipt.recover();
  if(row)document.title=row.titleStatus;
} else {
  document.querySelector('input').onchange=async e=>{
    window.fetch=()=>{throw Error('Expected the active service worker to handle this POST')};
    await receipt.begin(e.target.files[0],null,'2026-10-25','pm');
  };
  await navigator.serviceWorker.ready;
  document.title='ready';
}
</script>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body=b'', mime='application/json'):
        self.send_response(status)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', site)
        self.send_header('Access-Control-Allow-Headers', 'authorization,content-type')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST')
        self.send_header('Content-Type', mime)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/media/':
            self.reply(200, PAGE.encode(), 'text/html')
        elif path in ('/media/upload-worker.js', '/media/upload-transport.mjs',
                      '/media/auto-title.js', '/media/title-effects.mjs'):
            src = (ROOT / Path(path).name).read_text(encoding='utf8')
            if path.endswith(('upload-worker.js', 'auto-title.js')):
                assert BACKEND in src
            self.reply(200, src.replace(BACKEND, backend).encode(), 'text/javascript')
        elif SAVED.is_set() and path == '/api/media-share/requests/' + POSTS[0]:
            self.reply(200, json.dumps(ROW).encode())
        else:
            self.reply(404, b'{}')

    def do_POST(self):
        assert self.path == '/api/media-share/drops'
        assert self.headers['Authorization'] == 'Bearer fixture-token'
        length = int(self.headers['Content-Length'])
        head = self.rfile.read(1024)
        STARTED.set()
        if not RELEASE.wait(15):
            return
        self.connection.settimeout(10)
        body = head + self.rfile.read(length - len(head))
        assert len(body) == length and SLIDE in body
        assert all(value in body for value in (b'fixture.jpg', b'2026-10-25', b'pm'))
        rid = re.search(rb'name="requestId"\r\n\r\n([A-Za-z0-9_-]+)', body)
        POSTS.append(rid[1].decode())
        self.reply(202, json.dumps(ROW).encode())
        SAVED.set()


def serve():
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:' + str(server.server_port)


if __name__ == '__main__':
    site, backend = serve(), serve()
    with sync_playwright() as p:
        browser = getattr(p, sys.argv[1]).launch()
        context = browser.new_context()
        page = context.new_page()
        page.goto(site + '/media/')
        expect(page).to_have_title('ready', timeout=10000)
        page.wait_for_function("navigator.serviceWorker.ready.then(r=>r.active?.state==='activated')")
        page.locator('input').set_input_files(dict(name='fixture.jpg', mimeType='image/jpeg', buffer=SLIDE))
        assert STARTED.wait(10), 'Upload did not start'
        page.close()
        assert not context.pages
        RELEASE.set()
        assert SAVED.wait(15), 'Worker did not complete the transfer after its page closed'
        reopened = context.new_page()
        reopened.goto(site + '/media/')
        expect(reopened).to_have_title('queued')
        assert len(POSTS) == 1
        browser.close()
        print('PASS: tab closed during upload, receipt recovered without a second POST')
