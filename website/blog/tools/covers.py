"""Blog covers: our characters over a dithered two-colour glow. python tools/covers.py [name…]"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H, P = 1600, 900, 5
here = Path(__file__).parent; site = here.parent.parent / "site"; out = here.parent / "public/blog/covers"
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
toys = Image.open(site / "toys.webp").convert("RGBA"); faces = Image.open(site / "friends.webp").convert("RGBA")
toy = lambda i: toys.crop((i % 2 * 320, i // 2 * 320, i % 2 * 320 + 320, i // 2 * 320 + 320))
face = lambda i: faces.crop((i * 192, 0, i * 192 + 192, 192))
pic = lambda n: Image.open(site / n).convert("RGBA")

def ground(a, b, glow, cx=.5, cy=.55, r=.75):
    """a at the edges, b in the middle, mixed by an 8x8 ordered dither over a soft gradient"""
    m = np.array([[0]]);
    for _ in range(3): m = np.block([[4 * m, 4 * m + 2], [4 * m + 3, 4 * m + 1]])
    w, h = W // P, H // P; y, x = np.mgrid[0:h, 0:w]
    d = np.clip(1 - np.hypot((x / w - cx) * 1.5, y / h - cy) / r, 0, 1) ** 1.3
    on = d > (np.tile(m, (h // 8 + 1, w // 8 + 1))[:h, :w] + .5) / 64
    c = hexa(a) + (hexa(b) - hexa(a)) * d[..., None] * .55; c[on] = c[on] * .45 + hexa(glow) * .55
    return Image.fromarray(c.clip(0, 255).astype("uint8")).resize((W, H), 0).convert("RGBA")

def put(im, art, x, y, w, turn=0, shade=.45):
    art = art.resize((w, round(art.height * w / art.width)), 3).rotate(turn, expand=True, resample=3)
    s = Image.new("RGBA", art.size, (12, 5, 45, 0)); s.putalpha(art.getchannel("A").point(lambda v: int(v * shade)))
    big = Image.new("RGBA", im.size); p = (round(x - art.width / 2), round(y - art.height / 2)); big.paste(s, (p[0], p[1] + 26)); im.alpha_composite(big.filter(ImageFilter.GaussianBlur(22)))
    top = Image.new("RGBA", im.size); top.paste(art, p); im.alpha_composite(top)

def patch():
    im = ground("#0f4a4a", "#1fb48c", "#7ff2c4"); put(im, toy(1), 800, 470, 640, -8); put(im, toy(0), 330, 300, 250, 12); put(im, toy(2), 1290, 640, 270, -10); return im
def build():
    im = ground("#1a0f52", "#5b3df0", "#a48bff", .42); put(im, pic("spirit.webp"), 690, 460, 800, 4); put(im, toy(1), 1290, 300, 240, 14); put(im, toy(0), 1330, 660, 210, -12); return im
def goal():
    im = ground("#7a1f5c", "#ff6fb0", "#ffb3d8", .5, .6); put(im, pic("squad.webp"), 800, 500, 1230); return im
def versus():
    im = ground("#1c2f86", "#4a6bff", "#9fb6ff"); 
    for i, (x, y, w, t) in enumerate(((430, 480, 430, 8), (800, 420, 520, 0), (1170, 480, 430, -8))): put(im, face(i), x, y, w, t)
    return im
film = here.parents[3] / "art/shop/Announce/film/tex"
def coins():
    im = ground("#2b1068", "#8b4dff", "#ffd66b", .5, .62); put(im, Image.open(film / "chest.png").convert("RGBA"), 800, 480, 760)
    for x, y, w, t in ((270, 270, 190, 14), (1350, 250, 170, -16), (1330, 690, 210, 10), (260, 680, 150, -8)): put(im, Image.open(film / "coin.png").convert("RGBA"), x, y, w, t)
    return im
def server():
    im = ground("#0f3b63", "#2aa5e8", "#a9e6ff"); put(im, face(1), 800, 450, 470); put(im, face(0), 400, 560, 320, 8); put(im, face(2), 1200, 560, 320, -8); put(im, toy(1), 330, 240, 190, 14); put(im, toy(2), 1290, 240, 190, -12); return im
def voice():
    im = ground("#5c1740", "#ff5f8f", "#ffc1d2"); put(im, face(2), 800, 460, 620, -4); put(im, toy(0), 310, 330, 230, 12); put(im, toy(2), 1310, 590, 250, -10); return im
def scale():
    im = ground("#141138", "#4b36c9", "#8dffdf", .5, .5, .9)
    for i, (x, y, w, t) in enumerate(((330, 260, 210, 10), (1270, 250, 210, -10), (300, 660, 230, -8), (1310, 660, 230, 8), (800, 460, 460, 0))): put(im, toy(0 if i == 4 else i % 3), x, y, w, t)
    return im
def silence():
    """someone eats popcorn, and the crunching is gone before it reaches the cat"""
    im = ground("#0c1a3d", "#2b5bd7", "#8fb8ff", .5, .52, .85); bars = Image.new("RGBA", im.size); d = ImageDraw.Draw(bars); n = 25
    for i in range(n):
        k = i / (n - 1); loud = max(0, 1 - k / .56) ** .7; h = 9 + loud * (70 + 165 * abs(np.sin(i * 2.4) * np.cos(i * 1.1 + .6))); x = 560 + i * 23
        c = (hexa("#ffb24a") * loud + hexa("#eaf2ff") * (1 - loud)).astype(int); d.rounded_rectangle((x - 7, 470 - h, x + 7, 470 + h), 7, fill=(*c, 255))
    im.alpha_composite(bars); put(im, toy(3), 330, 470, 470, -5); put(im, face(2), 1320, 470, 400, 4); return im
def game_room():
    im = ground("#211458", "#7351ef", "#ffacf1", .5, .52, .87)
    assets = here.parents[2] / "packages/client/public/rooms/okey"
    friends = Image.open(assets / "friends.png").convert("RGBA")
    tiles = Image.open(assets / "tiles.png").convert("RGBA")
    from PIL import ImageEnhance
    star = ImageEnhance.Brightness(friends.crop((0, 512, 256, 768))).enhance(1.7)
    tiles = ImageEnhance.Brightness(tiles).enhance(1.55)
    for x, y, w, turn in ((213, 405, 146, 15), (1375, 328, 175, -12), (1300, 665, 80, 10)):
        put(im, star, x, y, w, turn)
    # The red run from the opening paragraph, using the in-game sprite sheets.
    for column, number, x, y, tilt in ((2, 9, 488, 602, 11), (3, 11, 1112, 602, -11), (1, 10, 800, 552, 0)):
        pet = friends.crop((column * 256, 256, (column + 1) * 256, 512))
        tile = tiles.crop(((number - 1) * 152, 0, number * 152, 196))
        put(im, pet, x - tilt * 4, y - 288, 338, tilt)
        put(im, tile, x, y, 303, tilt)
    return im

def desktop_performance():
    im = ground("#191438", "#5036ad", "#8d66ff", .55, .54, .85)
    bars = Image.new("RGBA", im.size)
    d = ImageDraw.Draw(bars)
    for i, h in enumerate([84, 142, 223, 349, 294, 196, 160, 104, 182, 328, 438, 362, 215, 176, 128, 83]):
        x = 660 + 47*i
        d.rounded_rectangle((x, 468-h/2, x+29, 468+h/2), 14, fill="#94ffe0")
    im.alpha_composite(bars)
    put(im, pic("spirit.webp"), 535, 465, 720, -6)
    put(im, toy(2), 1310, 665, 178, -10)
    return im

if __name__ == "__main__":
    for n in sys.argv[1:] or ("patch", "build", "goal", "versus", "coins", "server", "voice", "scale", "silence", "game-room"):
        globals()[n.replace("-", "_")]().convert("RGB").save(out / f"{n}.webp", quality=84)
        print(n)
