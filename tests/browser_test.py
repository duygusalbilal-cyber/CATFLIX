"""Playwright smoke tests against a private loopback server and bundled catalog."""
import functools
import json
import os
import shutil
import subprocess
import threading
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def assert_page(page, path, heading):
    page.evaluate('(path) => { location.hash = path; }', path)
    expect(page.get_by_role('heading', name=heading, exact=True).first).to_be_visible()


def run(browser, base, root):
    desktop = browser.new_context(viewport={'width': 1366, 'height': 900})
    page = desktop.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    desktop.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == urlsplit(base).netloc else route.abort())
    page.goto(base)
    page.wait_for_selector('#splash', state='detached')
    dubbed = page.locator('.row').filter(has=page.get_by_role('heading', name='Türkçe Dublaj Aksiyon'))
    for video_id in ['aIVnimWhxhU', 'yqvICLQkrUw', '_00T6JpQoMU']:
        href = f'#/yt/yabancisinema/{video_id}'
        expect(dubbed.locator(f'article[data-href="{href}"]')).to_have_count(1)
        expect(page.locator(f'main article[data-href="{href}"]')).to_have_count(1)
    assert_page(page, '/filmler', 'Filmler')
    assert_page(page, '/diziler', 'Diziler')
    catalog = json.loads((root / 'data' / 'youtube.json').read_text(encoding='utf-8'))
    if not any(c['kind'] == 'dizi' and c['videos'] for c in catalog['collections'].values()):
        expect(page.get_by_role('heading', name='Dizi bulunamadı')).to_be_visible()
    page.go_back()
    expect(page.get_by_role('heading', name='Filmler', exact=True)).to_be_visible()
    page.go_forward()
    expect(page.get_by_role('heading', name='Diziler', exact=True)).to_be_visible()
    assert_page(page, '/belgesel', 'Belgeseller')
    assert_page(page, '/filmler', 'Filmler')
    first_title = page.locator('[data-grid] .card-title').first.inner_text()
    page.locator('input[data-q]').fill(first_title[:8])
    expect(page.locator('[data-grid] .card').first).to_be_visible()
    page.evaluate("location.hash = '/ara'")
    page.get_by_role('searchbox', name='Ara').fill(first_title[:8])
    expect(page.get_by_text('İzlenebilir içerikler')).to_be_visible()
    page.evaluate("location.hash = '/yt/arzufilm/not-in-collection'")
    expect(page.get_by_role('heading', name='İçerik kullanılamıyor')).to_be_visible()
    assert_page(page, '/giris', 'Giriş Yap')
    expect(page.get_by_text('Bu tarayıcıya özel hesap')).to_be_visible()
    assert_page(page, '/kayit', 'Hesap Oluştur')
    page.locator('#f-name').fill('Deniz')
    page.locator('#f-email').fill('deniz@example.test')
    page.locator('#f-pass').fill('current-password')
    page.locator('#f-pass2').fill('current-password')
    page.get_by_role('button', name='Kayıt Ol').click()
    expect(page.locator('[data-prof]')).to_be_visible()
    assert_page(page, '/sifre', 'Şifre Sıfırlama')
    expect(page.get_by_label('Mevcut şifre')).to_be_visible()

    page.evaluate('navigator.serviceWorker.ready')
    page.reload(wait_until='domcontentloaded')
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    sw_manifest = root / 'sw-shell.js'
    previous = sw_manifest.read_text(encoding='utf-8')
    active = page.evaluate("caches.keys().then(keys => keys.find(key => key.startsWith('catflix-shell:')))")
    sw_manifest.write_text(previous.replace('const RELEASE = "', 'const RELEASE = "test-'), encoding='utf-8')
    page.evaluate('navigator.serviceWorker.ready.then(registration => registration.update())')
    page.wait_for_function('navigator.serviceWorker.getRegistration().then(registration => !!registration.waiting)')
    assert active in page.evaluate('caches.keys()')
    page.close()

    updated = desktop.new_page()
    updated.goto(base)
    updated.wait_for_function("(old) => caches.keys().then(keys => !keys.includes(old) && keys.some(key => key.endsWith('test-' + old.split(':').pop())))", arg=active)
    updated.wait_for_function('navigator.serviceWorker.controller !== null')
    cached = updated.evaluate('caches.match(new URL("data/youtube.json", location.href).href).then(Boolean)')
    assert cached, 'YouTube data was not cached before going offline'
    desktop.set_offline(True)
    updated.reload(wait_until='domcontentloaded')
    assert_page(updated, '/filmler', 'Filmler')
    expect(updated.locator('.card').first).to_be_visible()
    expect(updated.locator('[data-prof]')).to_be_visible()
    assert not errors, errors
    desktop.set_offline(False)
    updated.evaluate("location.hash = '/izle/yerel'")
    expect(updated.get_by_role('heading', name='Kendi Videonu Oynat')).to_be_visible()
    for name in ['test.mp4', 'test.webm', 'test.m3u8']:
        updated.evaluate("""async (name) => {
          const { openPlayer } = await import('./js/player/player.js');
          window.testPlayer = openPlayer({src: {url: name}, title: 'Test', noCast: true});
        }""", name)
        updated.wait_for_function("testPlayer.video.videoWidth === 160 && testPlayer.video.readyState >= 2")
        expect(updated.locator('.p-msg')).to_have_count(0)
        updated.evaluate('testPlayer.close()')
    updated.evaluate("""async () => {
      const { openPlayer } = await import('./js/player/player.js');
      window.testPlayer = openPlayer({src: {url: 'missing.mp4'}, title: 'Test', noCast: true});
    }""")
    expect(updated.locator('.p-msg')).to_be_visible()
    updated.evaluate('testPlayer.close()')
    desktop.close()

    phone = browser.new_context(viewport={'width': 360, 'height': 800}, is_mobile=True, has_touch=True)
    mobile = phone.new_page()
    phone.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == urlsplit(base).netloc else route.abort())
    mobile.goto(base)
    mobile.wait_for_selector('#splash', state='detached')
    expect(mobile.get_by_role('navigation', name='Alt menü')).to_be_visible()
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert_page(mobile, '/giris', 'Giriş Yap')
    mobile.evaluate("""() => localStorage.setItem('catflix.settings',
      JSON.stringify({firebase: {apiKey: 'test', projectId: 'test'}}))""")
    mobile.reload(wait_until='domcontentloaded')
    expect(mobile.get_by_role('heading', name='Bulut hesabı kullanılamıyor')).to_be_visible()
    expect(mobile.get_by_role('link', name='Misafir olarak göz at')).to_be_visible()
    phone.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as playwright:
        root = Path(temp)
        for name in ['index.html', 'manifest.json', 'sw.js', 'sw-shell.js']:
            shutil.copyfile(ROOT / name, root / name)
        for name in ['assets', 'css', 'js', 'data']:
            shutil.copytree(ROOT / name, root / name)
        video = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
                 '-i', 'color=c=blue:s=160x90:r=12:d=3', '-an']
        encode = [('-c:v', 'libx264', 'test.mp4'), ('-c:v', 'libvpx', 'test.webm'),
                  ('-c:v', 'libx264', '-f', 'hls', 'test.m3u8')]
        for args in encode:
            subprocess.run([*video, *args], cwd=root, check=True)
        with ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=root)) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            base = f'http://127.0.0.1:{server.server_port}/'
            try:
                with playwright.chromium.launch(channel=os.environ.get('CATFLIX_BROWSER') or None) as browser:
                    run(browser, base, root)
            finally:
                server.shutdown()
    print('Playwright smoke tests passed.')
