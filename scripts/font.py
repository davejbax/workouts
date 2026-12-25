"""Subset the font to exactly what the app renders.

Usage: font.py IN OUT < spec.json
spec.json: {"chars": "...", "pairs": ["ab", ...], "wght": [400, 650]}

1. Limit the variable weight axis to the range the CSS uses.
2. Keep only the characters the app can display, and only the kern feature (no hinting, GSUB or STAT).
3. Rebuild kerning with only the character pairs that actually occur in the app's text. The full kern
   table is about 7 KB; the pairs we use are a fraction of that. Values are copied verbatim, including
   their variation deltas, so rendering is identical.
4. Subset once more so variation data nothing references any more is dropped.
"""

import json
import sys

from fontTools import subset
from fontTools.otlLib.builder import buildLookup, buildPairPosGlyphsSubtable
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = sys.argv[1], sys.argv[2]
spec = json.load(sys.stdin)


def options():
    o = subset.Options()
    o.layout_features = ["kern"]
    o.drop_tables += ["GSUB", "STAT"]
    o.hinting = False
    o.glyph_names = False
    o.notdef_outline = True
    o.name_IDs = [1, 2]  # family and style names only
    o.flavor = "woff2"
    return o


font = TTFont(src)
lo, hi = spec["wght"]
font = instancer.instantiateVariableFont(font, {"wght": (lo, hi)})

s = subset.Subsetter(options())
s.populate(text=spec["chars"])
s.subset(font)

# Kerning value for a glyph pair in one PairPos subtable, or None if it doesn't cover the pair.
def pair_value(st, g1, g2):
    if g1 not in st.Coverage.glyphs:
        return None
    if st.Format == 1:
        for rec in st.PairSet[st.Coverage.glyphs.index(g1)].PairValueRecord:
            if rec.SecondGlyph == g2:
                return rec.Value1
        return None
    c1 = st.ClassDef1.classDefs.get(g1, 0)
    c2 = st.ClassDef2.classDefs.get(g2, 0)
    return st.Class1Record[c1].Class2Record[c2].Value1


gpos = font["GPOS"].table if "GPOS" in font else None
if gpos and gpos.LookupList.Lookup:
    cmap = font.getBestCmap()
    pairs = [(cmap[ord(a)], cmap[ord(b)]) for a, b in spec["pairs"] if ord(a) in cmap and ord(b) in cmap]
    found = {}
    for lk in gpos.LookupList.Lookup:  # first subtable that covers a pair wins, as in shaping
        for st in lk.SubTable:
            if lk.LookupType == 9:
                st = st.ExtSubTable
            if getattr(st, "LookupType", 2) != 2:
                continue
            for p in pairs:
                if p not in found:
                    v = pair_value(st, *p)
                    if v is not None:
                        found[p] = v
    found = {p: v for p, v in found.items() if getattr(v, "XAdvance", 0) or getattr(v, "XAdvDevice", None)}
    fmt = 0
    for v in found.values():
        fmt |= v.getFormat()
    for v in found.values():  # one ValueFormat for the whole subtable
        if fmt & 0x4 and not hasattr(v, "XAdvance"):
            v.XAdvance = 0
    flag = gpos.LookupList.Lookup[0].LookupFlag
    lookup = buildLookup(
        [buildPairPosGlyphsSubtable({p: (v, None) for p, v in found.items()}, font.getReverseGlyphMap(), fmt, 0)]
    )
    lookup.LookupFlag = flag
    gpos.LookupList.Lookup = [lookup]
    gpos.LookupList.LookupCount = 1
    for f in gpos.FeatureList.FeatureRecord:
        f.Feature.LookupListIndex = [0]
        f.Feature.LookupCount = 1
    print(f"  kerning: {len(found)} pairs kept", file=sys.stderr)

s = subset.Subsetter(options())
s.populate(glyphs=font.getGlyphOrder())
s.subset(font)
font.flavor = "woff2"
font.save(out)
