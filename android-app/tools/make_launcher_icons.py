#!/usr/bin/env python3
"""가족보드 아이콘(family-board/icons)에서 Android 런처 아이콘을 만든다.

- mipmap-*/ic_launcher.png        : 기존 방식(둥근 사각형) 아이콘
- mipmap-*/ic_launcher_round.png  : 둥근 아이콘
- mipmap-*/ic_launcher_foreground.png + mipmap-anydpi-v26/*.xml : 적응형 아이콘
  (배경은 res/values/colors.xml 의 ic_launcher_background 단색)

사용: python3 tools/make_launcher_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
RES = HERE.parent / "app" / "src" / "main" / "res"
SOURCE = HERE.parent.parent / "family-board" / "icons" / "icon-512.png"

BG = (255, 122, 89)          # #ff7a59
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
LEGACY_DP = 48               # 레거시 런처 아이콘 48dp
FOREGROUND_DP = 108          # 적응형 아이콘 캔버스 108dp
HOUSE_RATIO = 0.60           # 캔버스 대비 집 그림 비율
CONTENT_BOX = (74, 112, 438, 388)  # icon.svg 안에서 집 그림이 차지하는 영역


def house_layer(src: Image.Image) -> Image.Image:
    """배경색(#ff7a59)을 투명하게 만든 '집' 그림."""
    src = src.convert("RGBA")
    px = src.load()
    out = Image.new("RGBA", src.size, (0, 0, 0, 0))
    out_px = out.load()
    w, h = src.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if abs(r - BG[0]) <= 8 and abs(g - BG[1]) <= 8 and abs(b - BG[2]) <= 8:
                continue  # 배경(또는 문) → 투명
            out_px[x, y] = (r, g, b, a)
    return out


def crop_to_content(img: Image.Image) -> Image.Image:
    box = img.getbbox()
    return img.crop(box) if box else img



def paste_center(canvas: Image.Image, art: Image.Image, ratio: float) -> None:
    size = int(canvas.width * ratio)
    art = art.resize((size, int(size * art.height / art.width)), Image.LANCZOS)
    canvas.alpha_composite(
        art, ((canvas.width - art.width) // 2, (canvas.height - art.height) // 2)
    )


def main() -> None:
    src = Image.open(SOURCE).convert("RGBA")
    art = house_layer(src.crop(CONTENT_BOX))

    for name, scale in DENSITIES.items():
        folder = RES / f"mipmap-{name}"
        folder.mkdir(parents=True, exist_ok=True)

        # 레거시 아이콘 (둥근 사각형 그대로)
        legacy_px = int(LEGACY_DP * scale)
        src.resize((legacy_px, legacy_px), Image.LANCZOS).save(folder / "ic_launcher.png")

        # 둥근 아이콘
        round_icon = Image.new("RGBA", (legacy_px, legacy_px), (0, 0, 0, 0))
        ImageDraw.Draw(round_icon).ellipse(
            (0, 0, legacy_px - 1, legacy_px - 1), fill=BG + (255,)
        )
        paste_center(round_icon, art, HOUSE_RATIO)
        round_icon.save(folder / "ic_launcher_round.png")

        # 적응형 아이콘 전경
        fg_px = int(FOREGROUND_DP * scale)
        fore = Image.new("RGBA", (fg_px, fg_px), (0, 0, 0, 0))
        paste_center(fore, art, HOUSE_RATIO)
        fore.save(folder / "ic_launcher_foreground.png")

        # 미리보기(둥근 마스크) — 보고용
        preview_size = fg_px
        preview = Image.new("RGBA", (preview_size, preview_size), BG + (255,))
        paste_center(preview, art, HOUSE_RATIO)
        mask = Image.new("L", (preview_size, preview_size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, preview_size - 1, preview_size - 1), fill=255)
        preview.putalpha(mask)
        if name == "xxxhdpi":
            preview.save(HERE / "preview_round.png")

    anydpi = RES / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    for file_name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        (anydpi / file_name).write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@color/ic_launcher_background" />\n'
            '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
            '</adaptive-icon>\n',
            encoding="utf-8",
        )
    print("launcher icons written to", RES)


if __name__ == "__main__":
    main()
