"""Build demo/attendance/ from an unpacked School Attendance app.
usage: python build_attendance.py <app_dir> <out_dir>
Takes public/admin.html, points its asset links at the demo folder and loads shim.js first."""
import json, re, shutil, sys
from pathlib import Path

app, out = Path(sys.argv[1]), Path(sys.argv[2])
here = Path(__file__).resolve().parent.parent / "apps" / "attendance"
out.mkdir(parents=True, exist_ok=True)

html = (app / "public" / "admin.html").read_text(encoding="utf-8")
html = html.replace('src="/theme.js"', 'src="theme.js"').replace('href="/app.css"', 'href="app.css"').replace("'/app.css'", "'app.css'").replace("'/cutout.js'", "'cutout.js'")
assert "/theme.js" not in html and 'src="theme.js"' in html
html = html.replace("<head>", '<head>\n<script src="shim.js"></script>', 1)
assert "shim.js" in html
(out / "index.html").write_text(html, encoding="utf-8", newline="\n")

for f in ("app.css", "theme.js", "cutout.js", "idlogo.png"):
    shutil.copy(app / "public" / f, out / f)
shutil.copy(here / "shim.js", out / "shim.js")
shutil.copy(here / "data.json", out / "data.json")
data = json.loads((out / "data.json").read_text(encoding="utf-8"))
assert "192.168.100" not in json.dumps(data), "real network address in demo data"
print("built attendance:", sorted(p.name for p in out.iterdir()))
