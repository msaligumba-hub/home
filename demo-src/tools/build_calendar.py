"""Build demo/doc-to-calendar/ from a clone of the doc-to-calendar repo, plus a drawn sample flyer.
usage: python build_calendar.py <repo_dir> <out_dir>"""
import shutil, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

src, out = Path(sys.argv[1]), Path(sys.argv[2])
here = Path(__file__).resolve().parent.parent / "apps" / "doc-to-calendar"
if out.exists():
    shutil.rmtree(out)
(out / "lib").mkdir(parents=True)

html = (src / "index.html").read_text(encoding="utf-8")
gsi = '<script src="https://accounts.google.com/gsi/client" async defer></script>'
assert gsi in html
html = html.replace(gsi, '<script src="shim.js"></script>')
assert 'src="shim.js"' in html
(out / "index.html").write_text(html, encoding="utf-8", newline="\n")
for f in ("app.js", "style.css"):
    shutil.copy(src / f, out / f)
for f in (src / "lib").glob("*.js"):
    shutil.copy(f, out / "lib" / f.name)
shutil.copy(here / "shim.js", out / "shim.js")

# sample flyer: made-up church events, text only
W, H = 900, 1200
im = Image.new("RGB", (W, H), "#f6efe2"); d = ImageDraw.Draw(im)
F = lambda n, s: ImageFont.truetype(f"C:/Windows/Fonts/{n}", s)
d.rectangle([0, 0, W, 210], fill="#2f6b4f")
d.text((60, 52), "JANUARY AT", font=F("arial.ttf", 38), fill="#d8e8dd")
d.text((60, 100), "Riverside Fellowship", font=F("georgiab.ttf", 62), fill="white")
rows = [("YOUTH NIGHT", "January 8", "6:30 to 8:30 PM", "Fellowship Hall. Pizza provided, bring a friend"),
        ("PARENTS' MEETING", "January 13", "7:00 PM", "Room 3. About the Christmas program"),
        ("COMMUNITY CLEAN-UP DAY", "January 23", "All day", "Meet at the front gate. Bring gloves")]
y = 280
for t, dt, tm, note in rows:
    d.rounded_rectangle([50, y, W - 50, y + 250], 24, fill="white", outline="#d9cfbd", width=3)
    d.text((90, y + 30), t, font=F("arialbd.ttf", 44), fill="#2f6b4f")
    d.text((90, y + 100), f"{dt}  ·  {tm}", font=F("arial.ttf", 38), fill="#1f1b16")
    d.text((90, y + 165), note, font=F("arial.ttf", 30), fill="#5e554a")
    y += 290
d.text((60, H - 70), "Everyone is welcome. No registration needed.", font=F("ariali.ttf", 30), fill="#5e554a")
im.save(out / "sample-flyer.jpg", quality=88)
print("built doc-to-calendar:", sorted(p.name for p in out.iterdir()))
