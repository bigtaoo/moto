"""Contact sheets of the UI audit's screenshots (scripts/ui_audit_shots.mjs).

    python scripts/ui_audit/sheet.py <shots dir> <sheets dir> [--ai <dir>]

One JPEG per language and page size, `总览_<lang>_<WxH>.jpg`: every screen in the order of its number,
its name under it. Desktop shots are drawn 640 px wide, the phone's at their CSS width (384 and 748 px,
half of the 2x PNG). The `clean_*` backdrops stay out of the sheets. A sheet is kept under 900 kB by
taking the JPEG quality down a step at a time.

With `--ai`, the German backdrops and three German 1280x720 screens are copied there under fixed names
(`clean_title_1280x720.png`, `real_title.png`, ...), for mock-ups to be drawn over.
"""

import io
import re
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

NAME = re.compile(r"^(?P<lang>[a-z-]+)_(?P<w>\d+)x(?P<h>\d+)_(?P<nn>\d+)_(?P<screen>\w+)\.png$")
# page width -> (tile width, columns)
LAYOUT = {1280: (640, 4), 1568: (640, 4), 384: (384, 6), 748: (748, 3)}
REAL = {"title": "real_title.png", "hud_race": "real_hud.png", "results_cup": "real_results.png"}
GAP = 10
LABEL = 24
BG = (24, 24, 28)
INK = (236, 236, 236)
LIMIT = 900_000


def font() -> ImageFont.ImageFont:
    for name in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, 15)
        except OSError:
            continue
    return ImageFont.load_default()


def shots(src: Path) -> dict:
    """The PNGs by (language, page size), each list in the order of the screens' numbers."""
    groups: dict = {}
    for path in sorted(src.glob("*.png")):
        m = NAME.match(path.name)
        if not m:
            continue
        key = (m["lang"], int(m["w"]), int(m["h"]))
        groups.setdefault(key, []).append((int(m["nn"]), m["screen"], path))
    for tiles in groups.values():
        tiles.sort()
    return groups


def sheet(tiles: list, w: int, h: int) -> Image.Image:
    tw, cols = LAYOUT.get(w, (min(w, 640), 4))
    th = round(tw * h / w)
    rows = -(-len(tiles) // cols)
    out = Image.new("RGB", (GAP + cols * (tw + GAP), GAP + rows * (th + LABEL + GAP)), BG)
    draw = ImageDraw.Draw(out)
    face = font()
    for i, (nn, screen, path) in enumerate(tiles):
        x = GAP + (i % cols) * (tw + GAP)
        y = GAP + (i // cols) * (th + LABEL + GAP)
        with Image.open(path) as im:
            out.paste(im.convert("RGB").resize((tw, th), Image.LANCZOS), (x, y))
        draw.text((x + 2, y + th + 4), f"{nn:02d} {screen}", fill=INK, font=face)
    return out


def save(im: Image.Image, path: Path) -> tuple:
    """Write the sheet as the best JPEG under the size limit; returns (quality, bytes)."""
    for q in range(82, 38, -4):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
        if buf.tell() <= LIMIT or q <= 42:
            path.write_bytes(buf.getvalue())
            return q, buf.tell()
    raise AssertionError("unreachable")


def copies(groups: dict, ai: Path) -> None:
    ai.mkdir(parents=True, exist_ok=True)
    for (lang, w, h), tiles in groups.items():
        if lang != "de":
            continue
        for _, screen, path in tiles:
            if screen.startswith("clean_"):
                shutil.copyfile(path, ai / f"{screen}_{w}x{h}.png")
            elif (w, h) == (1280, 720) and screen in REAL:
                shutil.copyfile(path, ai / REAL[screen])
    print(f"{len(list(ai.glob('*.png')))} PNGs in {ai}")


def main(argv: list) -> int:
    ai = None
    if "--ai" in argv:
        i = argv.index("--ai")
        ai = Path(argv[i + 1])
        argv = argv[:i] + argv[i + 2 :]
    if len(argv) != 2:
        print("usage: python scripts/ui_audit/sheet.py <shots dir> <sheets dir> [--ai <dir>]", file=sys.stderr)
        return 2
    src, dst = Path(argv[0]), Path(argv[1])
    groups = shots(src)
    if not groups:
        print(f"no screenshots in {src}", file=sys.stderr)
        return 1
    dst.mkdir(parents=True, exist_ok=True)
    for (lang, w, h), tiles in sorted(groups.items()):
        seen = [t for t in tiles if not t[1].startswith("clean_")]
        im = sheet(seen, w, h)
        path = dst / f"总览_{lang}_{w}x{h}.jpg"
        q, size = save(im, path)
        print(f"{path.name}: {len(seen)} screens, {im.width}x{im.height}, q{q}, {size // 1000} kB")
    if ai:
        copies(groups, ai)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
