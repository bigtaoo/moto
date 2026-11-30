# Compose the store covers from clean in-game frames: the frame plus the title, nothing else.
# usage: python -I covers.py <shotsDir> <outDir>
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

shots, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
YELLOW, INK = (242, 194, 48), (22, 22, 26)
FONT = 'C:/Windows/Fonts/ariblk.ttf'


def badge(d):
    """The crash-test target: a circle in four quarters, ink and yellow, with an ink rim."""
    im = Image.new('RGBA', (d * 4, d * 4), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    D = d * 4
    rim = D // 14
    g.ellipse((0, 0, D - 1, D - 1), fill=INK)
    box = (rim, rim, D - 1 - rim, D - 1 - rim)
    for i, c in enumerate([INK, YELLOW, INK, YELLOW]):
        g.pieslice(box, -90 + i * 90, i * 90, fill=c)
    return im.resize((d, d), Image.LANCZOS)


def title(size, lines, gap=0.02):
    """The DUMMY BRAWL logo: badge over two lines of heavy type, yellow with a thick ink outline."""
    f = ImageFont.truetype(FONT, size)
    stroke = max(4, size // 9)
    widths = [f.getbbox(t, stroke_width=stroke) for t in lines]
    w = max(b[2] - b[0] for b in widths)
    lh = int(size * 1.02)
    bd = int(size * 0.95)
    H = bd + int(size * 0.18) + lh * len(lines) + stroke * 2
    W = w + stroke * 2
    im = Image.new('RGBA', (W + 40, H + 40), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    y = 20 + bd + int(size * 0.18)
    for t in lines:
        tw = f.getbbox(t, stroke_width=stroke)[2] - f.getbbox(t, stroke_width=stroke)[0]
        g.text(((im.width - tw) // 2, y), t, font=f, fill=YELLOW, stroke_width=stroke, stroke_fill=INK)
        y += lh
    im.alpha_composite(badge(bd), ((im.width - bd) // 2, 20))
    # a hard ink drop shadow, like the game's buttons
    a = im.split()[3]
    sh = Image.new('RGBA', im.size, INK + (0,))
    sh.putalpha(a)
    out_im = Image.new('RGBA', (im.width, im.height + size // 10), (0, 0, 0, 0))
    out_im.alpha_composite(sh, (0, size // 10))
    out_im.alpha_composite(im, (0, 0))
    soft = out_im.split()[3].filter(ImageFilter.GaussianBlur(size // 6)).point(lambda v: int(v * 0.35))
    glow = Image.new('RGBA', out_im.size, (255, 255, 255, 0))
    glow.putalpha(soft)
    res = Image.new('RGBA', out_im.size, (0, 0, 0, 0))
    res.alpha_composite(glow)
    res.alpha_composite(out_im)
    return res


def cover(src, size, crop, logo_h, top, name, lines=('DUMMY', 'BRAWL'), left=None):
    """The frame, cut and resized, with the logo laid on top -- centred unless `left` says where."""
    im = Image.open(os.path.join(shots, src)).convert('RGBA')
    im = im.crop(crop).resize(size, Image.LANCZOS)
    lg = title(100, lines)
    s = logo_h / lg.height
    lg = lg.resize((int(lg.width * s), int(lg.height * s)), Image.LANCZOS)
    im.alpha_composite(lg, ((size[0] - lg.width) // 2 if left is None else left, top))
    path = os.path.join(out, name)
    im.convert('RGB').save(path, optimize=True)
    print(path, im.size)


# All four are the same staged moment, built by scripts/stage_cover.mjs: the player riding the shopping
# cart, bat through, the comic star on the hit, a rival somersaulting off its scooter, traffic and the
# pack running away down a blue-sky Rookie Meadow. The earlier covers were real race frames -- a dummy
# flying with nothing under it, which at the 448 px the catalog serves said nothing about the game.

# landscape 16:9: the frame trimmed of the dead asphalt along the bottom and the margins, which buys
# the dummy and the bat about 10% and lifts the title clear of the player's head. The fight sits right
# of centre, so the title takes the empty sky over the left shoulder.
cover('cover_land.png', (1920, 1080), (95, 0, 1855, 990), 455, 30, 'cover_landscape_1920x1080.png', left=75)
# square 1:1: the same frame cut to 1000x1000 around the fight
cover('cover_land.png', (800, 800), (545, 0, 1545, 1000), 250, 8, 'cover_square_800x800.png')
# portrait 9:16 (Playgama): the same moment shot portrait, the top half left for the title
cover('cover_port.png', (1080, 1920), (60, 0, 1020, 1707), 620, 100, 'cover_portrait_1080x1920.png')
# portrait 2:3: the portrait frame cut to 1080x1620 from the top, dropping the empty road at the bottom
cover('cover_port.png', (800, 1200), (0, 0, 1080, 1620), 450, 70, 'cover_portrait_800x1200.png')
