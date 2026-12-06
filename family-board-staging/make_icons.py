from PIL import Image, ImageDraw

S = 1024
SS = 3
W = S * SS

coral = (255, 122, 89, 255)
ivory = (255, 248, 242, 255)
teal = (31, 157, 146, 255)
peach = (255, 214, 197, 255)

def make():
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # rounded background
    d.rounded_rectangle((0, 0, W, W), radius=int(W * 0.235), fill=coral)

    cx = W // 2
    # roof: wide triangle
    apex = (cx, int(W * 0.225))
    left = (int(W * 0.145), int(W * 0.492))
    right = (int(W * 0.855), int(W * 0.492))
    d.polygon([apex, left, right], fill=ivory)

    # house body
    body = (int(W * 0.245), int(W * 0.470), int(W * 0.755), int(W * 0.760))
    d.rounded_rectangle(body, radius=int(W * 0.055), fill=ivory)

    # door
    door_w, door_top, door_bottom = int(W * 0.130), int(W * 0.640), int(W * 0.760)
    d.rounded_rectangle((cx - door_w // 2, door_top, cx + door_w // 2, door_bottom),
                        radius=int(door_w * 0.45), fill=coral)

    # heart (left of door)
    def heart(draw, x, y, size, fill):
        draw.ellipse((x, y, x + size / 2 + 2, y + size / 2), fill=fill)
        draw.ellipse((x + size / 2 - 2, y, x + size, y + size / 2), fill=fill)
        draw.polygon([(x + size * 0.02, y + size * 0.30), (x + size * 0.98, y + size * 0.30), (x + size / 2, y + size)], fill=fill)

    heart(d, int(W * 0.330), int(W * 0.545), int(W * 0.115), teal)

    # window (right of door)
    d.rounded_rectangle((int(W * 0.615), int(W * 0.560), int(W * 0.700), int(W * 0.645)),
                        radius=int(W * 0.018), fill=peach)

    return img.resize((S, S), Image.LANCZOS)

icon = make()
icon.save("icons/icon-512.png")
icon.resize((192, 192), Image.LANCZOS).save("icons/icon-192.png")
icon.resize((180, 180), Image.LANCZOS).save("icons/apple-touch-icon.png")

mask = Image.new("RGBA", (S, S), coral)
inner = icon.resize((int(S * 0.78), int(S * 0.78)), Image.LANCZOS)
mask.paste(inner, ((S - inner.width) // 2, (S - inner.height) // 2), inner)
mask.save("icons/maskable-512.png")
print("ok")
