#!/usr/bin/env python3
"""Regenerates the PLACEHOLDER brand art in android/brand-placeholder/ (needs Pillow).
Real art: drop files in <repo>/brand/android/ (see README-flux.md) and run scripts/apply-brand.sh."""
import os
from PIL import Image, ImageDraw, ImageFont
out = os.path.join(os.path.dirname(__file__), '..', 'brand-placeholder')
BG, FG, ORP = (13, 15, 26, 255), (236, 233, 246, 255), (255, 90, 54, 255)
FONT = '/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf'

def glyph(size, fg, dot, scale):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(size * scale))
    bb = d.textbbox((0, 0), 'F', font=f)
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    x, y = (size - w) / 2 - bb[0] - size * 0.02, (size - h) / 2 - bb[1]
    d.text((x, y), 'F', font=f, fill=fg)
    r = size * 0.035  # ORP dot to the right of the F
    cx, cy = x + bb[0] + w + size * 0.07, y + bb[1] + h - r
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=dot)
    return im

fg = glyph(432, FG, ORP, 0.40)           # adaptive foreground (safe zone = centre 264px)
fg.save(f'{out}/ic_launcher_foreground.png')
glyph(432, (255, 255, 255, 255), (255, 255, 255, 255), 0.40).save(f'{out}/ic_launcher_monochrome.png')
legacy = Image.new('RGBA', (512, 512), BG); legacy.alpha_composite(glyph(512, FG, ORP, 0.62)); legacy.save(f'{out}/ic_launcher.png')
