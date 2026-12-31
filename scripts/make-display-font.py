"""Builds src/fonts/room-serif.woff2, the pixel serif used for headings.

It redraws Libre Caslon Condensed Bold (SIL Open Font License) on a coarse grid, then adds two
starred versions of each letter and digit. The `ss01` font feature deals the stars out.

    pip install fonttools brotli pillow uharfbuzz
    python scripts/make-display-font.py "LibreCaslonCondensed[wght].ttf"

Source font: https://github.com/google/fonts/tree/main/ofl/librecasloncondensed
"""

import math
import random
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image, ImageDraw, ImageFont

NAME = "Room Serif"
OUTPUT = Path(__file__).parent.parent / "src" / "fonts" / "room-serif.woff2"

CAP_CELLS = 22  # Height of a capital, in pixels. Fewer is chunkier.
SQUEEZE = 0.86  # Width compared to the source font.
TRACKING = -1  # Added after every letter, in pixels.
WORD_GAP = 3  # Added to every space, in pixels, to leave room for stars.
WOBBLE = 0.6  # How far edges wander, in pixels.
INK = 0.4  # Share of a pixel that must be covered to fill it. Lower is bolder.

UNITS_PER_EM = 1000
CELL = 32  # Font units per pixel.
WEIGHT = 700
SS = 8  # Samples per pixel, each way.
LEFT, ABOVE, BELOW = 10, 36, 14  # Room around the origin while drawing, in pixels.

LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
CHARS = (
    [chr(c) for c in range(0x20, 0x7F)]
    + [chr(c) for c in range(0xA0, 0x100) if c != 0xAD]
    + list("ŒœŠšŽžŸ–—‘’‚“”„•…€™")
)

# A hollow four-pointed star. "#" is ink, "o" is cut out of the letter behind it.
STARS = [
    """
.....#.....
....#o#....
....#o#....
.###ooo###.
#ooooooooo#
.###ooo###.
....#o#....
....#o#....
.....#.....
""",
    """
....#....
...#o#...
.##ooo##.
#ooooooo#
.##ooo##.
...#o#...
....#....
""",
]


def star_cells(art):
    rows = art.strip().split("\n")
    cy, cx = len(rows) // 2, len(rows[0]) // 2
    for y, row in enumerate(rows):
        for x, mark in enumerate(row):
            if mark != ".":
                yield x - cx, cy - y, mark == "#"


def wobble_field(rng):
    """Smooth random offsets, so edges wander instead of fizzing."""
    step = 3
    knots = {}

    def knot(i, j):
        return knots.setdefault((i, j), (rng.uniform(-1, 1), rng.uniform(-1, 1)))

    def at(x, y):
        i, j = math.floor(x / step), math.floor(y / step)
        u, v = x / step - i, y / step - j
        a, b, c, d = knot(i, j), knot(i + 1, j), knot(i, j + 1), knot(i + 1, j + 1)
        return tuple(
            WOBBLE * ((a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v)
            for k in (0, 1)
        )

    return at


def draw_cells(char, font):
    """The filled pixels of one character, as (x, y) with y up from the baseline."""
    wide = int((font.getlength(char) / SS + 2 * LEFT) / SQUEEZE) + 2
    image = Image.new("L", (wide * SS, (ABOVE + BELOW) * SS))
    origin = LEFT / SQUEEZE * SS
    ImageDraw.Draw(image).text((origin, ABOVE * SS), char, font=font, fill=255, anchor="ls")
    width = int(wide * SQUEEZE)
    image = image.resize((width * SS, image.height), Image.BOX)
    offset = wobble_field(random.Random(ord(char)))
    cells = set()
    left, top, right, bottom = [edge // SS for edge in image.getbbox() or (0, 0, -SS, -SS)]
    for row in range(top - 1, bottom + 2):
        for column in range(left - 1, right + 2):
            dx, dy = offset(column, row)
            x, y = round((column + dx) * SS), round((row + dy) * SS)
            box = image.crop((x, y, x + SS, y + SS))
            if sum(box.tobytes()) > INK * 255 * SS * SS:
                cells.add((column - LEFT, ABOVE - 1 - row))
    return cells


def add_star(cells, art, spot):
    """Stamps a star near one corner of the letter: its outline is added and its middle cut out."""
    side, level = spot
    top, bottom = max(y for _, y in cells), min(y for _, y in cells)
    cy = round(bottom + (top - bottom) * level)
    near = [x for x, y in cells if abs(y - cy) <= 2]
    cx = (min(near) + 1) if side < 0 else (max(near) - 1)
    result = set(cells)
    for x, y, ink in star_cells(art):
        (result.add if ink else result.discard)((cx + x, cy + y))
    return result


def outline(cells):
    """Traces the edge of the filled pixels, with ink always on the right."""
    edges = {}
    for x, y in cells:
        if (x, y + 1) not in cells:
            edges.setdefault((x, y + 1), []).append((x + 1, y + 1))
        if (x + 1, y) not in cells:
            edges.setdefault((x + 1, y + 1), []).append((x + 1, y))
        if (x, y - 1) not in cells:
            edges.setdefault((x + 1, y), []).append((x, y))
        if (x - 1, y) not in cells:
            edges.setdefault((x, y), []).append((x, y + 1))
    while edges:
        start = point = next(iter(edges))
        path, heading = [], None
        while True:
            ends = edges[point]
            # Where two pixels touch at a corner, turn right to keep them as separate shapes.
            right = heading and (point[0] + heading[1], point[1] - heading[0])
            end = right if right in ends else ends[0]
            ends.remove(end)
            if not ends:
                del edges[point]
            step = (end[0] - point[0], end[1] - point[1])
            if step != heading:
                path.append(point)
            point, heading = end, step
            if point == start:
                break
        yield path


def make_glyph(cells):
    pen = TTGlyphPen(None)
    for path in outline(cells):
        pen.moveTo((path[0][0] * CELL, path[0][1] * CELL))
        for x, y in path[1:]:
            pen.lineTo((x * CELL, y * CELL))
        pen.closePath()
    return pen.glyph()


def main(source):
    probe = ImageFont.truetype(source, 1000)
    probe.set_variation_by_axes([WEIGHT])
    cap_height = -probe.getbbox("H", anchor="ls")[1] / 1000
    font = ImageFont.truetype(source, round(CAP_CELLS * SS / cap_height))
    font.set_variation_by_axes([WEIGHT])

    # HarfBuzz measures advances and kerning in source units, converted here to pixels.
    face = hb.Face(hb.Blob.from_file_path(source))
    shaper = hb.Font(face)
    shaper.set_variations({"wght": WEIGHT})
    to_cells = CAP_CELLS / cap_height / face.upem * SQUEEZE

    def advance(text):
        buffer = hb.Buffer()
        buffer.add_str(text)
        buffer.guess_segment_properties()
        shape_features = {"liga": False, "clig": False, "calt": False}
        hb.shape(shaper, buffer, shape_features)
        return sum(p.x_advance for p in buffer.glyph_positions)

    chars = [c for c in CHARS if shaper.get_nominal_glyph(ord(c))]
    names = {c: f"uni{ord(c):04X}" for c in chars}
    glyphs, metrics = {".notdef": TTGlyphPen(None).glyph()}, {".notdef": (500, 0)}

    def add(name, cells, width):
        glyphs[name] = make_glyph(cells)
        metrics[name] = (width * CELL, min((x for x, _ in cells), default=0) * CELL)

    # How high up the letter a star can sit, on its left and right. Mid-height would blot out small letters.
    capital_spots = {-1: [0.45, 0.95], 1: [0.95, 0.08]}
    small_spots = {-1: [0.95], 1: [0.95, 0.05]}
    for char in chars:
        cells = draw_cells(char, font)
        width = max(1, round(advance(char) * to_cells) + TRACKING)
        if char in " \u00a0":
            width += WORD_GAP
        add(names[char], cells, width)
        if char in LETTERS:
            rng = random.Random(ord(char) * 7)
            spots = capital_spots if char.isupper() else small_spots
            for number, side in ((1, -1), (2, 1)):
                art = STARS[0 if char.isupper() else rng.randrange(2)]
                starred = add_star(cells, art, (side, rng.choice(spots[side])))
                add(f"{names[char]}.star{number}", starred, width)

    builder = FontBuilder(UNITS_PER_EM, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap({ord(c): names[c] for c in chars})
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    ascent, descent = 950, -300
    builder.setupHorizontalHeader(ascent=ascent, descent=descent)
    builder.setupOS2(
        version=4,
        sTypoAscender=ascent, sTypoDescender=descent, sTypoLineGap=0,
        usWinAscent=1150, usWinDescent=450, sCapHeight=CAP_CELLS * CELL, fsSelection=0x40 | 0x80,
    )
    builder.setupPost()
    builder.setupNameTable({
        "familyName": NAME,
        "styleName": "Regular",
        "copyright": "Copyright 2023 The Libre Caslon Condensed Project Authors "
        "(https://github.com/ertekinno/libre-caslon-condensed). Pixel version and stars made for Long Vu's portfolio.",
        "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1. "
        "This license is available with a FAQ at: https://openfontlicense.org",
        "licenseInfoURL": "https://openfontlicense.org",
    })

    # Starred letters kern like plain ones, so each letter is a class of all its versions.
    versions = {c: [names[c]] + ([f"{names[c]}.star{n}" for n in (1, 2)] if c in LETTERS else []) for c in chars}
    group = {c: f"[{' '.join(v)}]" for c, v in versions.items()}
    kerned = [c for c in chars if c in LETTERS or c in ".,:;-!?'\"–—‘’“”&"]
    single = {c: advance(c) for c in kerned}
    kerning = []
    for a in kerned:
        for b in kerned:
            amount = round((advance(a + b) - single[a] - single[b]) * to_cells)
            if amount:
                kerning.append(f"  pos {group[a]} {group[b]} {amount * CELL};")

    plain = " ".join(names[c] for c in LETTERS)
    star1 = " ".join(f"{names[c]}.star1" for c in LETTERS)
    star2 = " ".join(f"{names[c]}.star2" for c in LETTERS)
    addOpenTypeFeaturesFromString(builder.font, f"""
@plain = [{plain}];
@star1 = [{star1}];
@star2 = [{star2}];
lookup first {{ sub @plain by @star1; }} first;
lookup second {{ sub @plain by @star2; }} second;
# Runs star, star, plain, and starts again at each word.
feature ss01 {{
  sub @star1 @plain' lookup second;
  ignore sub @star2 @plain';
  sub @plain' lookup first;
}} ss01;
feature kern {{
{chr(10).join(kerning)}
}} kern;
""")
    builder.font.flavor = "woff2"
    OUTPUT.parent.mkdir(exist_ok=True)
    builder.save(OUTPUT)
    print(f"{OUTPUT.name}: {len(glyphs)} glyphs, {len(kerning)} kerning pairs, {OUTPUT.stat().st_size / 1024:.0f} KB")


main(sys.argv[1])
