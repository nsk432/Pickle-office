#!/usr/bin/env python3
"""비서실 PWA 아이콘 생성.

크림 배경 + 브라운 왕관 엠블럼. 1024px로 그린 뒤 LANCZOS로 축소해
192/512px PNG를 만든다. maskable 아이콘으로도 쓸 수 있도록
엠블럼은 중앙 80% 안전 영역 안에 배치한다.
"""
from PIL import Image, ImageDraw, ImageFilter

S = 1024          # 작업 해상도
OUT = "icons"
CREAM_TOP = (255, 252, 244)
CREAM_BOTTOM = (243, 223, 191)
BADGE_TOP = (255, 253, 248)
BADGE_BOTTOM = (247, 231, 203)
BADGE_LINE = (224, 196, 154)
CROWN_TOP = (139, 90, 51)
CROWN_BOTTOM = (104, 60, 30)
GOLD = (217, 167, 94)
GOLD_LIGHT = (240, 205, 154)


def vgrad(size, top, bottom):
    w, h = size
    g = Image.new("RGB", (1, h))
    px = g.load()
    for y in range(h):
        t = y / max(h - 1, 1)
        px[0, y] = (
            round(top[0] + (bottom[0] - top[0]) * t),
            round(top[1] + (bottom[1] - top[1]) * t),
            round(top[2] + (bottom[2] - top[2]) * t),
        )
    return g.resize((w, h), Image.BILINEAR)


def gradient_shape(size, top, bottom, mask):
    layer = vgrad(size, top, bottom).convert("RGBA")
    layer.putalpha(mask)
    return layer


base = vgrad((S, S), CREAM_TOP, CREAM_BOTTOM).convert("RGBA")

# 은은한 상단 광원
glow = Image.new("L", (S, S), 0)
ImageDraw.Draw(glow).ellipse([S * 0.08, -S * 0.35, S * 0.92, S * 0.55], fill=90)
glow = glow.filter(ImageFilter.GaussianBlur(S * 0.08))
base = Image.composite(Image.new("RGBA", (S, S), (255, 255, 255, 255)), base, glow)

d = ImageDraw.Draw(base)

# ---- 엠블럼 원 ----
cx, cy, r = S / 2, S / 2, S * 0.325
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
base.alpha_composite(gradient_shape((S, S), BADGE_TOP, BADGE_BOTTOM, mask))

# 원 테두리
d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=BADGE_LINE, width=int(S * 0.012))
inner = r - S * 0.052
d.ellipse([cx - inner, cy - inner, cx + inner, cy + inner],
          outline=(238, 218, 188), width=int(S * 0.004))

# ---- 왕관 ----
# 좌표는 1024 기준, 엠블럼 중앙 정렬
band_top, band_bottom = cy + S * 0.075, cy + S * 0.145
left, right = cx - S * 0.175, cx + S * 0.175

w = right - left
valley_y = band_top - S * 0.062
left_tip_y = band_top - S * 0.165
mid_tip_y = band_top - S * 0.235
left_tip_x = left + w * 0.09
right_tip_x = right - w * 0.09

crown_points = [
    (left, band_top),
    (left_tip_x, left_tip_y),                    # 왼쪽 봉우리
    (left + w * 0.30, valley_y),                 # 골
    (cx, mid_tip_y),                             # 가운데 봉우리
    (right - w * 0.30, valley_y),                # 골
    (right_tip_x, left_tip_y),                    # 오른쪽 봉우리
    (right, band_top),
]

crown_mask = Image.new("L", (S, S), 0)
cm = ImageDraw.Draw(crown_mask)
cm.polygon(crown_points, fill=255)
cm.rounded_rectangle([left, band_top - S * 0.008, right, band_bottom],
                     radius=int(S * 0.030), fill=255)
base.alpha_composite(gradient_shape((S, S), CROWN_TOP, CROWN_BOTTOM, crown_mask))

# 봉우리 장식 (작은 원)
for px, py, pr in [
    (left_tip_x, left_tip_y, S * 0.030),
    (cx, mid_tip_y, S * 0.034),
    (right_tip_x, left_tip_y, S * 0.030),
]:
    d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=GOLD_LIGHT)
    d.ellipse([px - pr * 0.45, py - pr * 0.55, px + pr * 0.25, py + pr * 0.15],
              fill=(250, 232, 205, 150))

# 밴드 장식
for i in range(3):
    px = cx + (i - 1) * S * 0.100
    py = (band_top + band_bottom) / 2 + S * 0.004
    pr = S * 0.019
    d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=GOLD)

base = base.convert("RGB")

import os
os.makedirs(OUT, exist_ok=True)
for size in (192, 512):
    base.resize((size, size), Image.LANCZOS).save(f"{OUT}/icon-{size}.png", optimize=True)
    print(f"wrote {OUT}/icon-{size}.png")
