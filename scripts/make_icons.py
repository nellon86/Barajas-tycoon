"""Genera el icono y la pantalla de inicio de la app en native/android/res (se ejecuta a mano, no en CI)."""
from PIL import Image, ImageDraw
import os

BG = (13, 18, 23, 255)
AMBER = (255, 176, 32, 255)
GLASS = (79, 209, 255, 255)
WHITE = (233, 237, 241, 255)
OUT = os.path.join(os.path.dirname(__file__), '..', 'native', 'android', 'res')

def glyph(size, scale=1.0, bg=None, round_=False):
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if bg:
        if round_: d.ellipse([0, 0, S - 1, S - 1], fill=bg)
        else: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=bg)
    k = S * scale
    cx, top = S / 2, S / 2 - k * 0.36
    # cabina de la torre
    d.polygon([(cx - k * 0.27, top + k * 0.20), (cx + k * 0.27, top + k * 0.20), (cx + k * 0.20, top), (cx - k * 0.20, top)], fill=AMBER)
    d.rectangle([cx - k * 0.17, top + k * 0.04, cx + k * 0.17, top + k * 0.15], fill=GLASS)
    # fuste
    d.polygon([(cx - k * 0.09, top + k * 0.20), (cx + k * 0.09, top + k * 0.20), (cx + k * 0.15, top + k * 0.68), (cx - k * 0.15, top + k * 0.68)], fill=AMBER)
    d.rectangle([cx - k * 0.30, top + k * 0.66, cx + k * 0.30, top + k * 0.72], fill=AMBER)
    # avión
    px, py, a = cx + k * 0.25, top + k * 0.02, k * 0.16
    d.polygon([(px - a, py + a * 0.10), (px + a, py - a * 0.10), (px + a, py + a * 0.10), (px - a, py + a * 0.30)], fill=WHITE)
    d.polygon([(px - a * 0.1, py), (px + a * 0.35, py - a * 0.7), (px + a * 0.5, py - a * 0.7), (px + a * 0.35, py + a * 0.05)], fill=WHITE)
    d.polygon([(px - a * 0.1, py + a * 0.2), (px + a * 0.35, py + a * 0.85), (px + a * 0.5, py + a * 0.85), (px + a * 0.3, py + a * 0.15)], fill=WHITE)
    return im.resize((size, size), Image.LANCZOS)

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for n, f in dens.items():
    p = os.path.join(OUT, f'mipmap-{n}'); os.makedirs(p, exist_ok=True)
    glyph(int(48 * f), 0.78, BG).save(os.path.join(p, 'ic_launcher.png'))
    glyph(int(48 * f), 0.72, BG, True).save(os.path.join(p, 'ic_launcher_round.png'))
    glyph(int(108 * f), 0.50).save(os.path.join(p, 'ic_launcher_foreground.png'))

splash = {'drawable': (480, 320), 'drawable-land-mdpi': (480, 320), 'drawable-land-hdpi': (800, 480), 'drawable-land-xhdpi': (1280, 720),
          'drawable-land-xxhdpi': (1600, 960), 'drawable-land-xxxhdpi': (1920, 1280), 'drawable-port-mdpi': (320, 480),
          'drawable-port-hdpi': (480, 800), 'drawable-port-xhdpi': (720, 1280), 'drawable-port-xxhdpi': (960, 1600), 'drawable-port-xxxhdpi': (1280, 1920)}
for n, (w, h) in splash.items():
    p = os.path.join(OUT, n); os.makedirs(p, exist_ok=True)
    im = Image.new('RGBA', (w, h), BG)
    g = glyph(int(min(w, h) * 0.42), 0.9)
    im.alpha_composite(g, ((w - g.width) // 2, (h - g.height) // 2))
    im.convert('RGB').save(os.path.join(p, 'splash.png'))

os.makedirs(os.path.join(OUT, 'values'), exist_ok=True)
open(os.path.join(OUT, 'values', 'ic_launcher_background.xml'), 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0D1217</color>\n</resources>\n')
print('ok')
