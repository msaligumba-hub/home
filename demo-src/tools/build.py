#!/usr/bin/env python3
"""Builds demo.marksph.art from the live app repos.

Each demo is a copy of the live app where every server address is replaced by a
pretend one (".../DEMO_<APP>/exec"). Calls to it are answered inside the visitor's
browser by the app's own Code.gs running against sample data (shared/gas-shim.js).

Usage: python3 tools/build.py <src_dir> <out_dir>
"""
import re, shutil, sys, pathlib

SRC = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(sys.argv[2])
HERE = pathlib.Path(__file__).resolve().parent.parent

def wrap_server(code_gs: str) -> str:
    """Run Code.gs in its own scope so its names don't clash with the page's."""
    names = sorted(set(re.findall(r'^\s*function\s+([A-Za-z_$][\w$]*)\s*\(', code_gs, re.M)))
    consts = sorted(set(re.findall(r'^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=', code_gs, re.M)))
    exports = ', '.join(f'{n}: typeof {n} !== "undefined" ? {n} : undefined' for n in names + consts)
    return f'window.__server = (function () {{\n"use strict";\n{code_gs}\n;return {{ {exports} }};\n}})();\n'

def inject(html: str, app: str, up: str = '') -> str:
    tags = (f'<script src="{up}demo-config.js"></script>'
            f'<script src="{up}../shared/gas-shim.js"></script>'
            f'<script src="{up}server.js"></script>'
            f'<script src="{up}../shared/gas-boot.js"></script>')
    m = re.search(r'<head[^>]*>', html, re.I)
    assert m, 'no <head>'
    html = html[:m.end()] + tags + html[m.end():]
    html = re.sub(r'<title>(.*?)</title>', r'<title>\1 · Demo</title>', html, count=1, flags=re.S)
    return html

def no_live(text: str, app: str) -> str:
    """Point every live Apps Script address at the demo one."""
    return re.sub(r'https://script\.google\.com/macros/s/AKfy[\w-]+/exec', f'https://script.google.com/macros/s/DEMO_{app.upper()}/exec', text)

def build201():
    """201 Files: its pages are built from src/*.html the same way tools/build_site.py does."""
    import json
    app, src, dst = 'files201', SRC / 'ghregistration', OUT / 'files201'
    if dst.exists(): shutil.rmtree(dst)
    dst.mkdir(parents=True)
    api_js = (src / 'site' / 'api.js').read_text()
    shim = ('<script>window.__API_URL = ' + json.dumps(f'https://script.google.com/macros/s/DEMO_{app.upper()}/exec') + ';</script>\n<script>\n' + api_js + '</script>\n')
    for name, out, title, up in (('App.html', dst / 'index.html', '201 Files', ''), ('Form.html', dst / 'form' / 'index.html', 'Membership Form', '../')):
        html = (src / 'src' / name).read_text()
        assert html.count('<?!= boot ?>') == 1
        html = html.replace('<?!= boot ?>', 'await window.__bootPromise').replace('<base target="_top">\n', '')
        html = html.replace('<head>\n', '<head>\n<title>' + title + '</title>\n' + shim, 1)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(inject(no_live(html, app), app, up))
    (dst / 'server.js').write_text(no_live(wrap_server((src / 'src' / 'Code.gs').read_text()), app))
    shutil.copy(HERE / 'apps' / app / 'demo-config.js', dst / 'demo-config.js')
    print('built', app)

def build_ghflix():
    """GHFlix has its own demo mode (sample titles, code 12345678). The demo copy always uses it."""
    app, src, dst = 'ghflix', SRC / 'ghflix', OUT / 'ghflix'
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', 'CNAME', 'README.md'))
    t = (dst / 'index.html').read_text()
    a = "const LIVE = IN_APPS_SCRIPT || location.protocol.indexOf('http') === 0;"
    assert a in t, 'GHFlix live switch not found'
    t = t.replace(a, 'const LIVE = false; // demo: sample titles only, never the real library')
    t = re.sub(r"const API_URL = '[^']*';", "const API_URL = '';", t)
    (dst / 'index.html').write_text(inject(t, app))
    for f in ('demo-config.js', 'server.js'): shutil.copy(HERE / 'apps' / app / f, dst / f)
    assert 'macros/s/AKfy' not in (dst / 'index.html').read_text()
    print('built', app)

def build_karman():
    """Karman Detailing keeps bookings on the device (Google sync is off), so the demo only
    preloads sample bookings and uses the demo studio code 123456 instead of the real one."""
    import hashlib
    app, src, dst = 'karman', SRC / 'cardetailing', OUT / 'karman'
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', 'CNAME', 'README.md', 'google-apps-script'))
    core = (dst / 'core.js').read_text()
    assert "url: ''" in core, 'Karman sync is turned on now; the demo must not reach the real Google Sheet'
    for page in ('index.html', 'admin.html'):
        t = (dst / page).read_text()
        if page == 'admin.html':
            new = hashlib.sha256(b'123456').hexdigest()
            t2 = re.sub(r"const HASH = '[0-9a-f]{64}'", f"const HASH = '{new}'", t)
            assert t2 != t, 'studio lock not found'
            t = t2
        (dst / page).write_text(inject(t, app))
    for f in ('demo-config.js', 'server.js'): shutil.copy(HERE / 'apps' / app / f, dst / f)
    print('built', app)

def build(app, repo, server_path, page_files):
    src, dst = SRC / repo, OUT / app
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', '.github', 'CNAME', 'README.md', '*.gs', 'apps-script', 'docs', 'tools'))
    own, gs = HERE / 'apps' / app / 'server.js', HERE / 'apps' / app / 'Code.gs'
    code = (own.read_text() if own.exists() else
            no_live(wrap_server((gs if gs.exists() else src / server_path).read_text()), app))
    (dst / 'server.js').write_text(code)
    for pf in page_files:
        p = dst / pf
        t = no_live(p.read_text(), app)
        if pf.endswith('.html'): t = inject(t, app)
        p.write_text(t)
    shutil.copy(HERE / 'apps' / app / 'demo-config.js', dst / 'demo-config.js')
    # every remaining file must be free of live addresses
    for f in dst.rglob('*'):
        if f.is_file() and f.suffix in ('.html', '.js', '.json', '.webmanifest'):
            assert not re.search(r'macros/s/AKfy', f.read_text(errors='ignore')), f'live address left in {f}'
    print('built', app)

OUT.mkdir(parents=True, exist_ok=True)
if (OUT / 'shared').exists(): shutil.rmtree(OUT / 'shared')
shutil.copytree(HERE / 'shared', OUT / 'shared')

APPS = sys.argv[3:] or ['enroll', 'songbook', 'files201', 'cyrus', 'laundry', 'ghflix', 'karman', 'ghscribe']
if 'enroll' in APPS: build('enroll', 'enroll', 'apps-script/Code.gs', ['index.html', 'config.js'])
if 'songbook' in APPS: build('songbook', 'GHSongBook', 'Code.gs', ['index.html'])
if 'files201' in APPS: build201()
if 'cyrus' in APPS: build('cyrus', 'projectcyrus', None, ['index.html'])
if 'laundry' in APPS: build('laundry', 'LaundyClinic', None, ['index.html'])
if 'ghflix' in APPS: build_ghflix()
if 'karman' in APPS: build_karman()
if 'ghscribe' in APPS: build('ghscribe', 'ghscribe', None, ['index.html'])
if 'helpdesk' in APPS:
    # GH Helpdesk (repo helpdesk): its config.js holds the server link, which the demo points at the pretend one
    build('helpdesk', 'helpdesk', 'apps-script/Code.gs', ['index.html', 'config.js'])
    (OUT / 'helpdesk' / 'config.js').write_text("window.HELPDESK_API = 'https://script.google.com/macros/s/DEMO_HELPDESK/exec';\n")
