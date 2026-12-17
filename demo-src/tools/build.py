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

def build_helpdesk():
    """GH Helpdesk: its own Code.gs runs in the browser. Google sign-in is swapped for two demo
    buttons (Demo Admin / Demo Team member) that the server accepts only in this demo copy."""
    app, src, dst = 'helpdesk', SRC / 'GHHelpdesk', OUT / 'helpdesk'
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', 'CNAME', 'README.md', 'apps-script'))
    code = (src / 'apps-script' / 'Code.gs').read_text()
    a = 'function googleUser_(credential, clientId) {'
    assert a in code, 'Helpdesk sign-in code changed'
    code = code.replace(a, a + "\n  if (String(credential).indexOf('demo:') === 0) return { email: String(credential).slice(5).toLowerCase(), name: '' };", 1)
    code = re.sub(r"const APP_URL = '[^']*'", "const APP_URL = 'https://marksph.art/demo/helpdesk'", code)
    (dst / 'server.js').write_text(no_live(wrap_server(code), app))
    t = (dst / 'index.html').read_text()
    a = 'function loadGis(){'
    assert a in t; t = t.replace(a, a + 'return Promise.resolve();', 1)
    t2 = re.sub(r"if\(gisFor!==info\.googleClientId\)\{google\.accounts\.id\.initialize\(\{[^}]*\}\);gisFor=info\.googleClientId\}", "gisFor=info.googleClientId;", t)
    assert t2 != t, 'Helpdesk Google button code changed'; t = t2
    demo_btns = ("function drawGoogle(){if($('#loginView').hidden||!gisFor)return;const el=$('#gBtn');"
      "el.innerHTML='<div style=\"display:grid;gap:10px;width:100%\">'+[['admin@helpdesk.demo','Sign in as Demo Admin'],['team@helpdesk.demo','Sign in as Demo Team member']]"
      ".map(x=>'<button type=\"button\" data-demo=\"'+x[0]+'\" style=\"padding:12px 16px;border-radius:999px;border:1px solid #8b6cf6;background:#7c5cf0;color:#fff;font:600 15px system-ui;cursor:pointer\">'+x[1]+'</button>').join('')+'</div>';"
      "el.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>onGoogle({credential:'demo:'+b.dataset.demo}))}\n")
    t2 = re.sub(r"function drawGoogle\(\)\{.*?google\.accounts\.id\.renderButton\([^\n]*\n", lambda m: demo_btns, t, count=1, flags=re.S)
    assert t2 != t; t = t2
    (dst / 'index.html').write_text(inject(no_live(t, app), app))
    (dst / 'config.js').write_text(no_live((dst / 'config.js').read_text(), app))
    shutil.copy(HERE / 'apps' / app / 'demo-config.js', dst / 'demo-config.js')
    for f in dst.rglob('*'):
        if f.is_file() and f.suffix in ('.html', '.js'):
            assert 'macros/s/AKfy' not in f.read_text(errors='ignore'), f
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

def build_studydesk():
    """Study Desk: its Code.gs runs in the browser with sample students and a sample set. The calls
    it makes to Claude are answered by a pretend AI in demo-config.js (sample water-cycle answers),
    podcasts use the device's voice, and the 3D body models load from the live site."""
    app, src, dst = 'studydesk', SRC / 'studydesk', OUT / 'studydesk'
    if dst.exists(): shutil.rmtree(dst)
    dst.mkdir(parents=True)
    t = no_live((src / 'index.html').read_text(), app)
    a = "if(name==='tts')return Promise.resolve(T);"
    assert a in t, 'Study Desk voice code changed'
    t = t.replace(a, "if(name==='tts')return Promise.resolve(null);", 1)
    a = "const MODEL_URL = { female: 'models/body-female.json', male: 'models/body-male.json' };"
    assert a in t, 'Study Desk body model address changed'
    t = t.replace(a, "const MODEL_URL = { female: 'https://studydesk.marksph.art/models/body-female.json', male: 'https://studydesk.marksph.art/models/body-male.json' };", 1)
    (dst / 'index.html').write_text(inject(t, app))
    code = (HERE / 'apps' / app / 'Code.gs').read_text()
    (dst / 'server.js').write_text('window.UrlFetchApp = window.DEMO.urlFetch;\n' + no_live(wrap_server(code), app))
    shutil.copy(HERE / 'apps' / app / 'demo-config.js', dst / 'demo-config.js')
    for f in dst.rglob('*'):
        if f.is_file(): assert 'macros/s/AKfy' not in f.read_text(errors='ignore'), f
    print('built', app)

def build_songsmith():
    """GH Songsmith: its Code.gs runs in the browser and a pretend laptop (in demo-config.js) answers
    waiting songs with a short sample tune. PIN 1234. Nothing reaches the real songs or the song AI."""
    app, src, dst = 'songsmith', SRC / 'ghsongsmith', OUT / 'songsmith'
    if dst.exists(): shutil.rmtree(dst)
    dst.mkdir(parents=True)
    t = (src / 'index.html').read_text()
    t = t.replace('<script src="config.js"></script>', '<script>window.SONGSMITH_API = "https://script.google.com/macros/s/DEMO_SONGSMITH/exec";</script>', 1)
    assert 'DEMO_SONGSMITH' in t, 'Songsmith config tag changed'
    (dst / 'index.html').write_text(inject(no_live(t, app), app))
    code = (src / 'apps-script' / 'Code.gs').read_text()
    a = "const SITE_PIN = 'change-me';"
    assert a in code, 'Songsmith PIN line changed'
    code = code.replace(a, "const SITE_PIN = '1234';", 1)
    (dst / 'server.js').write_text(no_live(wrap_server(code), app))
    for f in ('favicon.svg', 'favicon.ico'):
        if (src / f).exists(): shutil.copy(src / f, dst / f)
    shutil.copy(HERE / 'apps' / app / 'demo-config.js', dst / 'demo-config.js')
    for f in dst.rglob('*'):
        if f.is_file(): assert 'macros/s/AKfy' not in f.read_text(errors='ignore'), f
    print('built', app)

OUT.mkdir(parents=True, exist_ok=True)
if (OUT / 'shared').exists(): shutil.rmtree(OUT / 'shared')
shutil.copytree(HERE / 'shared', OUT / 'shared')

APPS = sys.argv[3:] or ['enroll', 'songbook', 'files201', 'cyrus', 'laundry', 'ghflix', 'karman', 'ghscribe', 'helpdesk', 'studydesk', 'songsmith']
if 'enroll' in APPS: build('enroll', 'enroll', 'apps-script/Code.gs', ['index.html', 'config.js'])
if 'songbook' in APPS: build('songbook', 'GHSongBook', 'Code.gs', ['index.html'])
if 'files201' in APPS: build201()
if 'cyrus' in APPS: build('cyrus', 'projectcyrus', None, ['index.html'])
if 'laundry' in APPS: build('laundry', 'LaundyClinic', None, ['index.html'])
if 'ghflix' in APPS: build_ghflix()
if 'karman' in APPS: build_karman()
if 'ghscribe' in APPS: build('ghscribe', 'ghscribe', None, ['index.html'])
if 'helpdesk' in APPS: build_helpdesk()
if 'studydesk' in APPS: build_studydesk()
if 'songsmith' in APPS: build_songsmith()
