"""Generate the RepoFolders toolbar/store icons.

Usage:  pip install pillow && python scripts/make_icons.py
Draws at 1024 px and downsamples, so every size stays crisp.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
S = 1024
TOP = (68, 147, 248)      # #4493f8
BOTTOM = (137, 87, 229)   # #8957e5


def gradient(size):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,)
    return img


def draw_icon():
    base = gradient(256).resize((S, S), Image.BICUBIC)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 0.23), fill=255)
    icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    icon.paste(base, (0, 0), mask)

    d = ImageDraw.Draw(icon)
    white = (255, 255, 255, 255)
    soft = (255, 255, 255, 120)

    # Back folder (a second, offset folder hints at nesting).
    d.rounded_rectangle((300, 250, 800, 640), radius=60, fill=soft)

    # Front folder: tab + body.
    x0, y0, x1, y1 = 196, 330, 828, 790
    d.rounded_rectangle((x0, y0, x0 + 270, y0 + 120), radius=50, fill=white)
    d.polygon([(x0 + 200, y0), (x0 + 300, y0 + 70), (x0 + 200, y0 + 70)], fill=white)
    d.rounded_rectangle((x0, y0 + 60, x1, y1), radius=64, fill=white)
    return icon


def main():
    OUT.mkdir(exist_ok=True)
    big = draw_icon()
    for size in (16, 32, 48, 128):
        big.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png")
    big.resize((512, 512), Image.LANCZOS).save(OUT / "icon-512.png")
    print("Wrote icons to", OUT)


if __name__ == "__main__":
    main()
