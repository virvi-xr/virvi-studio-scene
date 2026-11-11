"""Paints Virvi's 12 expressions into models/virvi-faces.png (a 4x3 atlas), after the owner's character sheet.

Run:  python3 tools/virvi_faces.py      (needs Pillow)
Each cell is the front of Virvi's head as the face patch maps it: eyes, brows, the cyan forehead mark, blush,
nose and mouth on a transparent background (the white fur shows through).
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "models", "virvi-faces.png")
FACES = ["happy", "excited", "curious", "wink", "laughing", "surprised",
         "determined", "thinking", "silly", "proud", "sad", "sleepy"]

S = 4                      # supersampling
CELL = 256 * S             # one face, before downscaling
INK = (24, 20, 52, 255)
LASH = (16, 12, 38, 255)
IRIS_TOP = (74, 34, 196)
IRIS_BOTTOM = (64, 150, 255)
PUPIL = (20, 14, 60, 255)
WHITE = (255, 255, 255, 255)
CYAN = (40, 220, 255, 255)
BLUSH = (255, 150, 190, 110)
MOUTH = (70, 20, 50, 255)
TONGUE = (255, 120, 150, 255)
TEAR = (120, 210, 255, 220)


DY = [0.0]  # a vertical offset for the parts drawn below the eyes (nose, mouth)
K = [1.0]   # a scale about (0.5, 0.7) for the mouth


def P(x, y):
    """Cell-relative (0..1) to pixels."""
    x, y = 0.5 + (x - 0.5) * K[0], 0.7 + (y - 0.7) * K[0]
    return (x * CELL, (y + DY[0]) * CELL)


def ellipse(d, cx, cy, rx, ry, fill=None, outline=None, width=0):
    d.ellipse([P(cx - rx, cy - ry), P(cx + rx, cy + ry)], fill=fill, outline=outline, width=int(width * CELL))


def arc_line(d, cx, cy, rx, ry, start, end, width, fill=INK):
    d.arc([P(cx - rx, cy - ry), P(cx + rx, cy + ry)], start, end, fill=fill, width=int(width * CELL))


def eye_open(img, cx, cy, look=(0.0, 0.0), scale=1.0, iris=1.0):
    rx, ry = 0.165 * scale, 0.29 * scale
    d = ImageDraw.Draw(img)
    # eye white with a soft lavender shade, then the iris as a vertical gradient
    ellipse(d, cx, cy, rx, ry, fill=(250, 248, 255, 255))
    grad = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    irx, iry = rx * 0.86 * iris, ry * 0.86 * iris
    icx, icy = cx + look[0] * rx * 0.35, cy + look[1] * ry * 0.3
    top, bottom = int((icy - iry) * CELL), int((icy + iry) * CELL)
    for y in range(top, bottom):
        t = (y - top) / max(1, bottom - top)
        c = tuple(int(IRIS_TOP[i] + (IRIS_BOTTOM[i] - IRIS_TOP[i]) * t) for i in range(3)) + (255,)
        gd.line([(int((icx - irx) * CELL), y), (int((icx + irx) * CELL), y)], fill=c)
    mask = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([P(icx - irx, icy - iry), P(icx + irx, icy + iry)], fill=255)
    clip = Image.new("L", img.size, 0)
    ImageDraw.Draw(clip).ellipse([P(cx - rx, cy - ry), P(cx + rx, cy + ry)], fill=255)
    mask = Image.composite(mask, Image.new("L", img.size, 0), clip)
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    ellipse(d, icx, icy + iry * 0.05, irx * 0.5, iry * 0.55, fill=PUPIL)
    # galaxy sparkles and highlights
    ellipse(d, icx - irx * 0.35, icy - iry * 0.42, irx * 0.32, iry * 0.26, fill=WHITE)
    ellipse(d, icx + irx * 0.38, icy + iry * 0.45, irx * 0.14, iry * 0.11, fill=WHITE)
    for k, (sx, sy) in enumerate([(0.25, 0.15), (-0.2, 0.55), (0.45, -0.1)]):
        ellipse(d, icx + irx * sx, icy + iry * sy, irx * 0.05, iry * 0.04, fill=(200, 220, 255, 230))
    # upper lash line and outline
    arc_line(d, cx, cy, rx * 1.04, ry * 1.04, 195, 345, 0.022, LASH)
    ellipse(d, cx, cy, rx, ry, outline=LASH, width=0.008)
    d.line([P(cx + rx * 0.8, cy - ry * 0.75), P(cx + rx * 1.12, cy - ry * 0.95)], fill=LASH, width=int(0.016 * CELL))
    d.line([P(cx - rx * 0.8, cy - ry * 0.75), P(cx - rx * 1.12, cy - ry * 0.95)], fill=LASH, width=int(0.016 * CELL))


def eye_closed(img, cx, cy, happy=True):
    d = ImageDraw.Draw(img)
    if happy:   # ^ shape
        arc_line(d, cx, cy + 0.03, 0.1, 0.08, 200, 340, 0.022)
    else:       # resting line, a little curved down
        arc_line(d, cx, cy - 0.04, 0.1, 0.06, 20, 160, 0.02)


def eye_sleepy(img, cx, cy):
    d = ImageDraw.Draw(img)
    eye_open(img, cx, cy + 0.03, scale=0.8, iris=0.9, look=(0, 0.6))
    # heavy lid over the top half
    d.rectangle([P(cx - 0.12, cy - 0.16), P(cx + 0.12, cy + 0.02)], fill=(0, 0, 0, 0))
    d.chord([P(cx - 0.11, cy - 0.1), P(cx + 0.11, cy + 0.1)], 180, 360, fill=(255, 255, 255, 255))
    d.line([P(cx - 0.11, cy), P(cx + 0.11, cy)], fill=LASH, width=int(0.02 * CELL))


def brow(img, cx, cy, tilt, w=0.07):
    d = ImageDraw.Draw(img)
    dx, dy = w, tilt
    d.line([P(cx - dx, cy + dy), P(cx + dx, cy - dy)], fill=INK, width=int(0.016 * CELL))


def mark(img):
    d = ImageDraw.Draw(img)
    cx, cy, r = 0.5, 0.11, 0.04
    tri = [P(cx - r, cy - r * 0.6), P(cx + r, cy - r * 0.6), P(cx, cy + r * 0.8)]
    d.polygon(tri, outline=CYAN, width=int(0.016 * CELL))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).polygon(tri, outline=(40, 220, 255, 140), width=int(0.04 * CELL))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(CELL * 0.012)))


def blush(img):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ellipse(d, 0.1, 0.66, 0.06, 0.04, fill=BLUSH)
    ellipse(d, 0.9, 0.66, 0.06, 0.04, fill=BLUSH)
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(CELL * 0.012)))


def nose(img):
    d = ImageDraw.Draw(img)
    ellipse(d, 0.5, 0.665, 0.018, 0.012, fill=MOUTH)


def mouth(img, kind):
    DY[0], K[0] = 0.03, 1.8
    try:
        _mouth(img, kind)
    finally:
        DY[0], K[0] = 0.0, 1.0


def _mouth(img, kind):
    d = ImageDraw.Draw(img)
    w = 0.012 * K[0]
    if kind == "smile":          # cat :3 smile
        arc_line(d, 0.465, 0.69, 0.035, 0.03, 10, 170, w, MOUTH)
        arc_line(d, 0.535, 0.69, 0.035, 0.03, 10, 170, w, MOUTH)
    elif kind in ("open", "laugh"):
        h = 0.07 if kind == "open" else 0.09
        d.chord([P(0.43, 0.67), P(0.57, 0.67 + h * 2)], 0, 180, fill=MOUTH)
        d.chord([P(0.455, 0.67 + h * 0.9), P(0.545, 0.67 + h * 1.9)], 180, 360, fill=TONGUE)
    elif kind == "o":
        ellipse(d, 0.5, 0.72, 0.022, 0.028, fill=MOUTH)
    elif kind == "flat":
        d.line([P(0.465, 0.715), P(0.535, 0.71)], fill=MOUTH, width=int(w * CELL))
    elif kind == "smirk":
        arc_line(d, 0.5, 0.69, 0.05, 0.03, 15, 150, w, MOUTH)
        d.line([P(0.548, 0.69), P(0.565, 0.68)], fill=MOUTH, width=int(w * CELL))
    elif kind == "frown":
        arc_line(d, 0.5, 0.74, 0.04, 0.025, 200, 340, w, MOUTH)
    elif kind == "tongue":
        arc_line(d, 0.5, 0.69, 0.05, 0.03, 15, 165, w, MOUTH)
        d.chord([P(0.475, 0.7), P(0.525, 0.77)], 0, 180, fill=TONGUE)


def face(name):
    img = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    L, R, Y = 0.225, 0.775, 0.47
    mark(img)
    blush(img)
    if name == "happy":
        eye_open(img, L, Y); eye_open(img, R, Y); mouth(img, "open")
    elif name == "excited":
        eye_closed(img, L, Y); eye_closed(img, R, Y); mouth(img, "laugh")
    elif name == "curious":
        eye_open(img, L, Y, look=(0.3, -0.2)); eye_open(img, R, Y, look=(0.3, -0.2))
        brow(img, R, 0.135, 0.02); mouth(img, "o")
    elif name == "wink":
        eye_open(img, L, Y); eye_closed(img, R, Y); mouth(img, "tongue")
    elif name == "laughing":
        eye_closed(img, L, Y); eye_closed(img, R, Y); mouth(img, "laugh")
        ImageDraw.Draw(img)
    elif name == "surprised":
        eye_open(img, L, Y, scale=1.08, iris=0.75); eye_open(img, R, Y, scale=1.08, iris=0.75)
        brow(img, L, 0.135, 0.0); brow(img, R, 0.135, 0.0); mouth(img, "o")
    elif name == "determined":
        eye_open(img, L, Y + 0.01, scale=0.95); eye_open(img, R, Y + 0.01, scale=0.95)
        brow(img, L, 0.135, -0.025); brow(img, R, 0.135, 0.025); mouth(img, "smirk")
    elif name == "thinking":
        eye_open(img, L, Y, look=(-0.4, -0.6)); eye_open(img, R, Y, look=(-0.4, -0.6))
        brow(img, L, 0.135, 0.02); mouth(img, "flat")
    elif name == "silly":
        eye_closed(img, L, Y); eye_open(img, R, Y, scale=1.05); mouth(img, "tongue")
    elif name == "proud":
        eye_closed(img, L, Y); eye_closed(img, R, Y); mouth(img, "smirk")
        brow(img, L, 0.135, 0.015); brow(img, R, 0.135, -0.015)
    elif name == "sad":
        eye_open(img, L, Y + 0.02, scale=0.95, look=(0, 0.5)); eye_open(img, R, Y + 0.02, scale=0.95, look=(0, 0.5))
        brow(img, L, 0.135, 0.025); brow(img, R, 0.135, -0.025); mouth(img, "frown")
        d = ImageDraw.Draw(img)
        ellipse(d, 0.77, 0.6, 0.014, 0.024, fill=TEAR)
    elif name == "sleepy":
        eye_closed(img, L, Y, happy=False); eye_closed(img, R, Y, happy=False); mouth(img, "o")
    DY[0] = 0.0
    nose(img)
    DY[0] = 0.0
    if name in ("happy", "excited", "laughing", "wink", "silly", "proud"):
        pass
    return img


def main():
    atlas = Image.new("RGBA", (CELL * 4, CELL * 3), (0, 0, 0, 0))
    for i, name in enumerate(FACES):
        row, col = divmod(i, 4)
        atlas.alpha_composite(face(name), (col * CELL, row * CELL))
    atlas = atlas.resize((256 * 4, 256 * 3), Image.LANCZOS)
    atlas.save(OUT)
    print("wrote", OUT, atlas.size)


if __name__ == "__main__":
    main()
