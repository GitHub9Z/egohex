"""Refresh checked-in TTFs with fonttools[woff]. Ordinary game builds only copy them."""
from pathlib import Path
import re

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

game = Path(__file__).resolve().parents[1]
repo = game.parent
art = repo / 'src/components/star-beast'
lib = repo / 'src/lib'
source = TTFont(repo / 'public/fonts/egohex-fusion-pixel.woff2')


def write_font(family, em, ascent, descent, outlines, widths, notices):
    font = FontBuilder(em, isTTF=True)
    font.font['head'].created = font.font['head'].modified = 3786912000
    font.font.recalcTimestamp = False
    cmap = {ord(char): f'uni{ord(char):04X}' for char in outlines}
    font.setupGlyphOrder(['.notdef', *cmap.values()])
    font.setupCharacterMap(cmap)
    glyphs = {'.notdef': TTGlyphPen(None).glyph()}
    glyphs.update({cmap[ord(k)]: v for k, v in outlines.items()})
    font.setupGlyf(glyphs)
    metrics = {'.notdef': (em, 0)}
    for char, width in widths.items():
        metrics[cmap[ord(char)]] = (width, getattr(outlines[char], 'xMin', 0))
    font.setupHorizontalMetrics(metrics)
    font.setupHorizontalHeader(ascent=ascent, descent=descent)
    font.setupNameTable(dict(familyName=family, styleName='Regular', uniqueFontIdentifier=family,
                             fullName=family, psName=family, version='Version 1.0', **notices))
    font.setupOS2(sTypoAscender=ascent, sTypoDescender=descent, usWinAscent=ascent,
                  usWinDescent=-descent, sxHeight=600, sCapHeight=900)
    font.setupPost()
    font.setupMaxp()
    font.save(game / 'assets' / (family + '.ttf'))
    print(family, len(outlines), 'glyphs')


def interface():
    # The website's WOFF2 has CFF outlines on a 12px grid. The native SDKs expect TTF.
    files = [*(game / 'src').glob('*.ts'), *(p for p in lib.glob('mini*.ts') if p.name!='miniBalance.ts'), *lib.glob('jet*.ts'),
             lib / 'starBeast.ts', lib / 'treasures.ts', art / 'packArt.ts',
             *(repo / 'server/minigame').glob('*.ts')]
    chars = set(map(chr, range(32, 127)))
    for path in files:
        chars.update(c for c in path.read_text(encoding='utf8') if ord(c) >= 128)
    # Extra marks used by price labels and a character from the lion outfit.
    extra = {
        "−": ["......."] * 5 + ["######."],
        "≈": ["........."] * 3 + ["..##...#.", ".#..###..", ".........", "..##...#.", ".#..###.."],
        "鎏": ["#.....#....", ".#.########", "....#...#..", "#..#######.",
               "..#.#.#.#..", ".#.#..#..##", "....###....", "..##...##..",
               "##.#####.##", ".....#.....", "..#######..", "...#.#.#...", ".#########."],
    }
    lookup = source.getBestCmap()
    glyphs = source.getGlyphSet()
    outlines, widths = {}, {}
    for ch in sorted(chars):
        name = lookup.get(ord(ch))
        if not name:
            rows = extra[ch]
            pen = TTGlyphPen(None)
            for row, line in enumerate(rows):
                for run in re.finditer('#+', line):
                    x, y = run.start() * 100, 1000 - row * 100
                    end = run.end() * 100
                    pen.moveTo((x, y))
                    pen.lineTo((end, y))
                    pen.lineTo((end, y - 100))
                    pen.lineTo((x, y - 100))
                    pen.closePath()
            outlines[ch] = pen.glyph()
            widths[ch] = (len(rows[0]) + 1) * 100
            continue
        glyph = glyphs[name]
        pen = TTGlyphPen(None)
        glyph.draw(ReverseContourPen(pen))
        outlines[ch] = pen.glyph()
        widths[ch] = glyph.width
    names = source['name'].getDebugName
    write_font('EgoPixel', source['head'].unitsPerEm, 1400, -400, outlines, widths,
               dict(copyright=names(0), licenseDescription=names(13), licenseInfoURL=names(14)))


def scoreboard():
    # Use the website's 6x9 SVG contours, including their counters and decimal spacing.
    web = (art / 'JetRun.tsx').read_text(encoding='utf8')
    digits = re.findall(r"'(M[^']+)'", web.split('const digits = [')[1].split(']')[0])
    assert len(digits) == 10
    paths = dict(zip('0123456789', digits))
    paths.update({'.': 'M0 7h2v2H0z', '+': 'M2 2h2v2h2v2H4v2H2V6H0V4h2z',
                  'm': 'M0 3h6v1h1v5H5V5H4v4H3V5H2v4H0z', ' ': ''})
    widths = {char: 700 for char in paths}
    widths.update({'.': 300, ' ': 250, 'm': 800})
    outlines = {}
    for ch, path in paths.items():
        pen = TTGlyphPen(None)
        parse_path(path, TransformPen(pen, (100, 0, 0, -100, 0, 900)))
        outlines[ch] = pen.glyph()
    write_font('JetScore', 1000, 950, -50, outlines, widths, {})


interface()
scoreboard()
