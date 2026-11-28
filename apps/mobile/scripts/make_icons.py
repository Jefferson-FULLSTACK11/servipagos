"""Genera los íconos del app (verde Servipagos, sin marcas de terceros). Uso: python scripts/make_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).resolve().parent.parent / "assets"
G500, G900, WHITE = (22, 168, 98), (7, 59, 38), (255, 255, 255)

def gradient(size):
    im = Image.new("RGB", (size, size))
    px = im.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size)
            px[x, y] = tuple(int(G500[i] + (G900[i] - G500[i]) * t) for i in range(3))
    return im

def font(px):
    for name in ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]:
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            pass
    return ImageFont.load_default()

def glyph(im, scale, color):
    d = ImageDraw.Draw(im)
    s = im.size[0]
    f = font(int(s * scale))
    d.text((s / 2, s / 2), "S", font=f, fill=color, anchor="mm")
    # punto verde claro: el «agente»
    r = s * 0.045
    cx, cy = s * 0.5 + s * scale * 0.34, s * 0.5 - s * scale * 0.36
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(125, 219, 168))
    return im

# Ícono legacy 1024 con esquinas redondeadas
base = gradient(1024).convert("RGBA")
mask = Image.new("L", (1024, 1024), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, 1023, 1023], radius=220, fill=255)
base.putalpha(mask)
glyph(base, 0.62, WHITE).save(A / "icon.png")

# Adaptativo: fondo + primer plano (zona segura ~66 %)
gradient(512).save(A / "android-icon-background.png")
fg = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
glyph(fg, 0.40, WHITE).save(A / "android-icon-foreground.png")
mono = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
glyph(mono, 0.40, WHITE).save(A / "android-icon-monochrome.png")

# Splash
sp = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
sq = gradient(300).convert("RGBA")
m2 = Image.new("L", (300, 300), 0)
ImageDraw.Draw(m2).rounded_rectangle([0, 0, 299, 299], radius=80, fill=255)
sq.putalpha(m2)
glyph(sq, 0.62, WHITE)
sp.paste(sq, (106, 106), sq)
sp.save(A / "splash-icon.png")
base.resize((48, 48)).save(A / "favicon.png")
print("ok")
