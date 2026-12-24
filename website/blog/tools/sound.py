"""The GangioDFVR graphics: real sound before and after, and the benchmark. python tools/sound.py
sound.json holds the loudest point of every slice of the recordings, scaled 0 to 1 per row."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
here = Path(__file__).parent; out = here.parent / "public/blog/img"; S = 2; W = 1200
BACK, PANEL, INK, SOFT, NOISE, VOICE = "#0c1a3d", "#132450", "#ffffff", "#b9c6e8", "#d98a1f", "#4f8dfd"
font = lambda size, weight=700: ImageFont.truetype(str(here.parent / f"node_modules/@fontsource/figtree/files/figtree-latin-{weight}-normal.woff"), size * S)

class Sheet:
    def __init__(self, h): self.im = Image.new("RGB", (W * S, h * S), BACK); self.d = ImageDraw.Draw(self.im)
    def text(self, x, y, s, size, fill=INK, weight=700, anchor="ls"): self.d.text((x * S, y * S), s, fill, font(size, weight), anchor)
    def box(self, x, y, w, h, r, fill, corners=None): self.d.rounded_rectangle((x * S, y * S, (x + w) * S, (y + h) * S), r * S, fill, corners=corners)
    def save(self, name): self.im.resize((W, self.im.height // S), Image.LANCZOS).save(out / name, quality=90); print(name)

def waves():
    s = Sheet(1096); left, right, w, h = 40, 620, 540, 216
    s.text(left, 78, "What the mic hears", 40); s.text(right, 78, "What your friends hear", 40)
    for i, (key, label) in enumerate((("chew", "Someone eating"), ("keys", "Someone typing"), ("mix", "Talking while someone eats"))):
        y = 180 + i * 330; s.text(left, y - 18, label, 34, SOFT, 500)
        for x, part, color in ((left, "before", NOISE), (right, "after", VOICE)):
            s.box(x, y, w, h, 20, PANEL); v = data[key][part]; step = (w - 48) / len(v); mid = y + h / 2
            for j, a in enumerate(v): t = max(1.5, a * (h / 2 - 18)); s.box(x + 24 + j * step, mid - t, step * .6, 2 * t, step * .3, color)
            if part == "after" and max(v) < .01: s.text(x + w / 2, mid - 24, "Silence", 34, INK, 700, "ms")
    s.save("gangiodfvr-before-after.webp")

def bench():
    s = Sheet(858); x, full = 40, 900
    def rows(y, title, color, items, top, unit):
        s.text(x, y, title, 42); y += 44
        for label, value in items:
            s.text(x, y + 34, label, 34, SOFT, 500); s.box(x, y + 52, full * value / top, 28, 5, color, (False, True, True, False))
            s.text(x + full * value / top + 18, y + 78, f"{value}{unit}", 38); y += 118
        return y
    y = rows(84, "How much quieter the noise gets", NOISE, (("Chewing", 28), ("Keyboard typing", 20)), 30, " dB")
    rows(y + 84, "How much of your voice gets through", VOICE, (("Normal voice", 97), ("Quiet mic", 97), ("While someone chews", 94)), 100, "%")
    s.save("gangiodfvr-benchmark.webp")

data = json.loads((here / "sound.json").read_text()); waves(); bench()
