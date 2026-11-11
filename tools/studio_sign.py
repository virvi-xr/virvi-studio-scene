"""Paints the studio's sign in the real Virvi branding: tools/studio/virvi_sign.png (tools/studio.py puts it on the building).

    python3 tools/studio_sign.py      (needs Pillow)

The wordmark is the website's (vlm-v2 apps/web/public/virvi-logo-dark.svg and -light.svg): lowercase "virvi" in
round-capped strokes with the two cyan dots, under it "DESIGN STUDIO" in Inter SemiBold, letterspaced. Two versions in
one 1024 x 640 picture, each in the asset pack's 1024 x 320 sign frame: the top half navy (for the inside sign, on the
pale gallery wall), the bottom half white (for the outside sign, on the dark fascia). tools/studio.py points each sign
at its half. The building lights the sign with the picture itself, so the cyan dots glow.
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "studio", "virvi_sign.png")
FONT = os.path.join(ROOT, "tools", "studio", "fonts", "Inter-SemiBold.ttf")
NAVY, WHITE, CYAN = (7, 19, 35, 255), (255, 255, 255, 255), (8, 221, 235, 255)
W, H, SS = 1024, 320, 4  # drawn at 4x, then scaled down for smooth edges

# The wordmark, in its SVG's 1500 x 550 units: polylines (the r's curve as a cubic) with stroke 102, dots r 51
STROKE, DOT_R = 102, 51
PATHS = [
    [(104, 176), (244, 425), (384, 176)],
    [(532, 176), (532, 425)],
    [("M", 682, 425), ("L", 682, 290), ("C", (682, 224), (729, 176), (800, 176))],
    [(927, 176), (1067, 425), (1207, 176)],
    [(1355, 176), (1355, 425)],
]
DOTS = [(532, 53), (1355, 53)]


def points(path):
    if not isinstance(path[0][0], str):
        return path
    pts, cur = [], None
    for seg in path:
        if seg[0] in ("M", "L"):
            cur = (seg[1], seg[2])
            pts.append(cur)
        else:
            (c1, c2, end) = seg[1:]
            for i in range(1, 25):
                t = i / 24
                x = (1 - t) ** 3 * cur[0] + 3 * (1 - t) ** 2 * t * c1[0] + 3 * (1 - t) * t * t * c2[0] + t ** 3 * end[0]
                y = (1 - t) ** 3 * cur[1] + 3 * (1 - t) ** 2 * t * c1[1] + 3 * (1 - t) * t * t * c2[1] + t ** 3 * end[1]
                pts.append((x, y))
            cur = end
    return pts


def sign(ink):
    """One version of the sign, in the given colour for the strokes and the text."""
    img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # wordmark: 170 px tall (its 550 units), centred, its top 12 px down; everything sits in the top three quarters,
    # because the entrance arch's frame covers the bottom of the outside sign
    k = 170 * SS / 550
    ox = (W * SS - 1500 * k) / 2
    oy = 12 * SS
    tx = lambda p: (ox + p[0] * k, oy + p[1] * k)
    w = STROKE * k
    for path in PATHS:
        pts = [tx(p) for p in points(path)]
        d.line(pts, fill=ink, width=round(w), joint="curve")
        for p in pts:  # round caps and joins
            d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=ink)
    for c in DOTS:
        x, y = tx(c)
        r = DOT_R * k
        d.ellipse([x - r, y - r, x + r, y + r], fill=CYAN)
    # DESIGN STUDIO, letterspaced, centred under the wordmark
    font = ImageFont.truetype(FONT, 34 * SS)
    text, gap = "DESIGN STUDIO", 14 * SS
    widths = [d.textbbox((0, 0), ch, font=font)[2] for ch in text]
    total = sum(widths) + gap * (len(text) - 1)
    x = (W * SS - total) / 2
    y = 200 * SS
    for ch, cw in zip(text, widths):
        d.text((x, y), ch, font=font, fill=ink)
        x += cw + gap
    return img.resize((W, H), Image.LANCZOS)


def main():
    atlas = Image.new("RGBA", (W, H * 2), (0, 0, 0, 0))
    atlas.paste(sign(NAVY), (0, 0))
    atlas.paste(sign(WHITE), (0, H))
    atlas.save(OUT)
    print("wrote", OUT)


main()
