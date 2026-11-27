"""Draw StudyMate's Android icons and Play Store graphics from the book mark in favicon.svg.

    python3 scripts/make_icons.py        (needs Pillow: pip install pillow)

Writes launcher icons (legacy, adaptive foreground, monochrome), the splash image, and
store/ assets (512x512 icon, 1024x500 feature graphic). Re-run after changing colours.
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "app" / "src" / "main" / "res"
STORE = ROOT / "store"
config = json.loads((ROOT / "twa.config.json").read_text())


def hex_rgba(h: str, a: int = 255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


YELLOW, INK, WHITE = hex_rgba(config["themeColor"]), (30, 30, 30, 255), (255, 255, 255, 255)
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def bezier(p0, p1, p2, p3, n=24):
    return [
        tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3))
        for t in (i / n for i in range(n + 1))
    ]


# favicon.svg path on a 64x64 grid: M14 22 c8-4 13-4 18 1 5-5 10-5 18-1 v24 c-8-4-13-4-18 1 -5-5-10-5-18-1 z
BOOK = (
    bezier((14, 22), (22, 18), (27, 18), (32, 23))
    + bezier((32, 23), (37, 18), (42, 18), (50, 22))
    + [(50, 46)]
    + bezier((50, 46), (42, 42), (37, 42), (32, 47))
    + bezier((32, 47), (27, 42), (22, 42), (14, 46))
)


def draw_book(d: ImageDraw.ImageDraw, k: float, off: tuple[float, float], fill, stroke):
    """The book glyph scaled by k (pixels per grid unit) and offset."""
    tr = lambda p: (off[0] + p[0] * k, off[1] + p[1] * k)
    poly = [tr(p) for p in BOOK]
    w = max(2, round(3.5 * k))
    if fill:
        d.polygon(poly, fill=fill)
    d.line(poly + poly[:3], fill=stroke, width=w, joint="curve")
    d.line([tr((32, 23)), tr((32, 47))], fill=stroke, width=w)


def render(size: int, kind: str, scale: int = 4) -> Image.Image:
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if kind == "legacy":  # rounded yellow tile with the book
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 16 / 64, fill=YELLOW)
        draw_book(d, S / 64, (0, 0), WHITE, INK)
    elif kind == "store":  # full-bleed square; Play applies its own mask
        d.rectangle([0, 0, S, S], fill=YELLOW)
        k = S / 64 * 0.8
        draw_book(d, k, ((S - 64 * k) / 2, (S - 64 * k) / 2), WHITE, INK)
    else:  # adaptive foreground / monochrome: glyph within the central 66/108 safe zone
        k = S / 108 * 66 / 64 * 1.1
        off = ((S - 64 * k) / 2, (S - 64 * k) / 2)
        draw_book(d, k, off, WHITE if kind == "foreground" else None, INK if kind == "foreground" else WHITE)
    return img.resize((size, size), Image.LANCZOS)


def feature_graphic() -> Image.Image:
    W, H, s = 1024, 500, 2
    img = Image.new("RGB", (W * s, H * s), YELLOW[:3])
    d = ImageDraw.Draw(img)
    for cx, cy, r in ((120, 60, 170), (960, 460, 200)):  # soft blobs like the dashboard cards
        d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=(255, 231, 168))
    d.rounded_rectangle([90 * s, 150 * s, 290 * s, 350 * s], radius=48 * s, fill=(255, 250, 238), outline=INK[:3], width=5 * s)
    draw_book(d, 200 * s / 64 * 0.8, (110 * s, 170 * s), WHITE, INK)
    font_paths = ["/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"]
    font = next((ImageFont.truetype(p, 92 * s) for p in font_paths if Path(p).exists()), ImageFont.load_default())
    small = next((ImageFont.truetype(p, 40 * s) for p in font_paths if Path(p).exists()), ImageFont.load_default())
    d.text((340 * s, 160 * s), config["appName"], font=font, fill=INK[:3])
    d.text((345 * s, 285 * s), "Plan less. Learn better.", font=small, fill=(70, 62, 50))
    return img.resize((W, H), Image.LANCZOS)


for name, factor in DENSITIES.items():
    folder = RES / f"mipmap-{name}"
    folder.mkdir(parents=True, exist_ok=True)
    render(round(48 * factor), "legacy").save(folder / "ic_launcher.png")
    render(round(108 * factor), "foreground").save(folder / "ic_launcher_foreground.png")
    render(round(108 * factor), "monochrome").save(folder / "ic_launcher_monochrome.png")

(RES / "drawable").mkdir(parents=True, exist_ok=True)
render(288, "legacy").save(RES / "drawable" / "splash.png")

STORE.mkdir(exist_ok=True)
render(512, "store").convert("RGB").save(STORE / "icon-512.png")
feature_graphic().save(STORE / "feature-graphic-1024x500.png")
print("Icons written to app/src/main/res and store/")
