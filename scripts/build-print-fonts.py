"""Makes static font instances for the resume PDF (public/fonts/print/).

Chrome turns variable fonts into bulky Type 3 glyphs when it prints to PDF;
static instances embed as small TrueType subsets (about 350 KB -> 95 KB per resume).
Rerun after changing the site fonts or the weights the resume uses:
  pip install fonttools brotli && python3 scripts/build-print-fonts.py
"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

JOBS = [
    ("manrope-latin.woff2", "manrope-400", {"wght": 400}),
    ("manrope-latin.woff2", "manrope-600", {"wght": 600}),
    ("manrope-latin.woff2", "manrope-700", {"wght": 700}),
    # .name is 28px; Chrome's auto optical sizing would use opsz 28 there
    ("fraunces-latin.woff2", "fraunces-600", {"wght": 600, "opsz": 28}),
]

for src, name, location in JOBS:
    font = instantiateVariableFont(TTFont(f"public/fonts/{src}"), location, updateFontNames=False)
    font.flavor = "woff2"
    font.save(f"public/fonts/print/{name}.woff2")
    print("wrote", name)
