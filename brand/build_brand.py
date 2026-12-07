#!/usr/bin/env python3
"""Build the Stopframe brand files: logo SVGs and the 1280x640 social preview.

Identity: a paper frame cut out and taped down, a hard shadow, one orange play mark.
Colours: paper #F6F1E7, ink #16130F, Stopframe orange #FF5A1F. Font: Bricolage Grotesque (OFL).

Run:  python3 brand/build_brand.py   (needs fontTools, brotli, Pillow)
"""
import base64, io, math, sys, tempfile
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FONT = HERE / "fonts" / "bricolage.woff2"
OUT = HERE

PAPER, INK, ORANGE, TAPE, GRID = "#F6F1E7", "#16130F", "#FF5A1F", "#E9DDC4", "#E6DDCB"
NAME = "stopframe"
PROMISE = "A brief in. A studio-grade film out."
SUB = ["A Claude Code skill: script, voice, music, SFX,", "scenes and a frame-exact 60 fps render."]
FOOT = "github.com/Anshmamgain/stopframe"


# ---------- fonts ----------
def instance(axes):
    f = TTFont(FONT)
    return instantiateVariableFont(f, axes, inplace=False)


def woff2_subset(font, text):
    opts = Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga"]
    sub = Subsetter(opts)
    sub.populate(text=text + " ")
    buf = io.BytesIO()
    font.save(buf)
    buf.seek(0)
    f = TTFont(buf)
    sub.subset(f)
    f.flavor = "woff2"
    out = io.BytesIO()
    f.save(out)
    return base64.b64encode(out.getvalue()).decode()


def ttf_path(axes, tag):
    f = instance(axes)
    f.flavor = None
    p = Path(tempfile.gettempdir()) / f"stopframe-bricolage-{tag}.ttf"
    f.save(p)
    return str(p)


# ---------- the mark ----------
def mark(paper=PAPER, ink=INK, shadow=INK, x=0, y=0, s=1.0):
    """The paper frame, in a 120x120 box: tilted -6 deg, hard shadow, tape, orange play."""
    g = f'<g transform="translate({x} {y}) scale({s})">'
    g += f'<g transform="rotate(-6 60 60)">'
    g += f'<rect x="22" y="31" width="82" height="62" rx="9" fill="{shadow}"/>'
    g += f'<rect x="15" y="24" width="82" height="62" rx="9" fill="{paper}" stroke="{ink}" stroke-width="4.5"/>'
    g += f'<path d="M48 40 L74 55 L48 70 Z" fill="{ORANGE}" stroke="{ink}" stroke-width="3.5" stroke-linejoin="round"/>'
    g += "</g>"
    g += f'<rect x="4" y="22" width="34" height="13" fill="{TAPE}" opacity="0.92" transform="rotate(-38 21 28)"/>'
    g += "</g>"
    return g


def svg_doc(w, h, body, title, css=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-label="{title}">'
            f'<title>{title}</title>{"<style>" + css + "</style>" if css else ""}{body}</svg>\n')


def build_svgs():
    (OUT / "logo-mark.svg").write_text(svg_doc(120, 120, mark(), "Stopframe"))
    bold = instance({"wght": 700, "opsz": 96, "wdth": 100})
    b64 = woff2_subset(bold, NAME)
    css = f"@font-face{{font-family:'SFw';src:url(data:font/woff2;base64,{b64}) format('woff2');}}"
    for theme, ink, paper, shadow in (("light", INK, PAPER, INK), ("dark", PAPER, PAPER, "#000000")):
        body = mark(paper=PAPER, ink=INK, shadow=shadow, x=0, y=6, s=1.0)
        body += f'<text x="134" y="92" font-family="SFw" font-size="74" letter-spacing="-2.5" fill="{ink}">{NAME}</text>'
        (OUT / f"logo-{theme}.svg").write_text(svg_doc(520, 130, body, "Stopframe", css))


# ---------- social preview ----------
def draw_mark(img, x, y, s):
    """Raster version of the mark for the preview (same geometry, drawn at scale s)."""
    W = int(120 * s)
    layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = 9 * s
    d.rounded_rectangle([22 * s, 31 * s, 104 * s, 93 * s], r, fill=INK)
    d.rounded_rectangle([15 * s, 24 * s, 97 * s, 86 * s], r, fill=PAPER, outline=INK, width=int(4.5 * s))
    d.polygon([(48 * s, 40 * s), (74 * s, 55 * s), (48 * s, 70 * s)], fill=ORANGE, outline=INK)
    d.line([(48 * s, 40 * s), (74 * s, 55 * s), (48 * s, 70 * s), (48 * s, 40 * s)], fill=INK, width=int(3.5 * s), joint="curve")
    layer = layer.rotate(6, resample=Image.BICUBIC, center=(60 * s, 60 * s))
    tape = Image.new("RGBA", (int(34 * s), int(13 * s)), TAPE)
    tape = tape.rotate(38, expand=True, resample=Image.BICUBIC)
    layer.alpha_composite(tape, (int(4 * s), int(12 * s)))
    img.alpha_composite(layer, (x, y))


def paper_card(img, frame_path, cx, cy, w, angle):
    frame = Image.open(frame_path).convert("RGBA")
    h = int(w * frame.height / frame.width)
    frame = frame.resize((w, h), Image.LANCZOS)
    pad = 14
    card = Image.new("RGBA", (w + pad * 2, h + pad * 2), "#FFFDF8")
    card.alpha_composite(frame, (pad, pad))
    d = ImageDraw.Draw(card)
    d.rectangle([0, 0, card.width - 1, card.height - 1], outline=INK, width=4)
    shadow = Image.new("RGBA", card.size, INK)
    big = Image.new("RGBA", (card.width + 40, card.height + 40), (0, 0, 0, 0))
    big.alpha_composite(shadow, (16, 18))
    big.alpha_composite(card, (0, 0))
    big = big.rotate(angle, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(big, (cx - big.width // 2, cy - big.height // 2))
    tape = Image.new("RGBA", (130, 34), TAPE)
    tape = tape.rotate(-28, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(tape, (cx + w // 2 - 70, cy - h // 2 - 50))


def build_preview(frame_path):
    W, H = 1280, 640
    img = Image.new("RGBA", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    for gx in range(0, W, 40):
        d.line([(gx, 0), (gx, H)], fill=GRID, width=1)
    for gy in range(0, H, 40):
        d.line([(0, gy), (W, gy)], fill=GRID, width=1)
    paper_card(img, frame_path, 990, 292, 468, -4)
    bold = ImageFont.truetype(ttf_path({"wght": 700, "opsz": 96, "wdth": 100}, "700"), 112)
    semi = ImageFont.truetype(ttf_path({"wght": 600, "opsz": 32, "wdth": 100}, "600"), 36)
    body = ImageFont.truetype(ttf_path({"wght": 400, "opsz": 14, "wdth": 100}, "400"), 25)
    mono = ImageFont.truetype(ttf_path({"wght": 500, "opsz": 12, "wdth": 100}, "500"), 21)
    draw_mark(img, 60, 70, 1.25)
    d = ImageDraw.Draw(img)
    d.text((70, 200), NAME, font=bold, fill=INK)
    d.text((74, 340), PROMISE, font=semi, fill=INK)
    tw = d.textlength(PROMISE, font=semi)
    d.line([(74, 396), (74 + tw * 0.38, 396)], fill=ORANGE, width=7)
    for i, line in enumerate(SUB):
        d.text((74, 428 + i * 36), line, font=body, fill="#4A453C")
    d.text((74, 560), FOOT, font=mono, fill="#6B655A")
    img.convert("RGB").save(OUT / "social-preview.png", optimize=True)


if __name__ == "__main__":
    build_svgs()
    frame = sys.argv[1] if len(sys.argv) > 1 else None
    if frame:
        build_preview(frame)
    print("built:", ", ".join(sorted(p.name for p in OUT.glob("*.svg")) + (["social-preview.png"] if frame else [])))
