"""存檔燈正式圖：壁燈的燈籠＋燭台的燈柱＋月牙頂飾，亮／暗兩張（assets/hd94/props/savelamp-*.webp）。
用法：python3 tools/savelamp-art.py（需要 Pillow、numpy；在專案根目錄跑）"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P = "assets/hd94/props/"
W, H = 112, 272
lantern = Image.open(P + "wall-lantern.webp").convert("RGBA").crop((74, 84, 163, 222))
stem = Image.open(P + "candelabra.webp").convert("RGBA").crop((0, 128, 106, 264))
CX = W // 2


def moon():
    k = 8
    im = Image.new("L", (28 * k, 28 * k), 0)
    d = ImageDraw.Draw(im)
    d.ellipse((3 * k, 3 * k, 25 * k, 25 * k), fill=255)
    d.ellipse((9 * k, 1 * k, 28 * k, 20 * k), fill=0)
    im = im.resize((28, 28), Image.LANCZOS)
    edge = im.filter(ImageFilter.MaxFilter(3))
    y = np.linspace(0, 1, 28)[:, None, None]
    gold = np.array([246, 222, 150]) * (1 - y) + np.array([140, 98, 44]) * y
    gold = np.broadcast_to(gold, (28, 28, 3)).astype("uint8")
    out = Image.new("RGBA", (28, 28), (22, 16, 14, 0))
    out.putalpha(edge)
    out.paste(Image.fromarray(gold), (0, 0), im)
    return out


def glass(im, lit):
    """火焰與玻璃（偏暖、偏亮的像素）換成月光；沒點亮就是暗藍玻璃"""
    a = np.asarray(im).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = (.35 * r + .5 * g + .15 * b) / 255
    warm = np.clip((np.maximum(r, g) - b - 34) / 40, 0, 1)
    rows = np.zeros(lum.shape)
    rows[34:112] = 1
    core = np.zeros(lum.shape)
    core[60:108, 32:56] = 1  # 火心接近白色，不算暖色，要另外圈進來
    warm = np.maximum(warm, core * (lum > .62))
    m = (warm * rows)[..., None]
    t = lum[..., None]
    if lit:
        to = np.where(t < .5, np.array([44, 104, 170]) + (np.array([150, 214, 250]) - np.array([44, 104, 170])) * t * 2,
                      np.array([150, 214, 250]) + (np.array([255, 255, 255]) - np.array([150, 214, 250])) * (t - .5) * 2)
    else:
        to = np.array([18, 24, 48]) + np.array([46, 60, 92]) * t
    a[..., :3] = a[..., :3] * (1 - m) + to * m
    if not lit:
        a[..., :3] *= .86
    return Image.fromarray(a.clip(0, 255).astype("uint8"))


for name, lit in (("on", True), ("off", False)):
    o = Image.new("RGBA", (W, H))
    o.alpha_composite(stem, (CX - 54, H - stem.height))
    lx, ly = CX - 43, H - stem.height - lantern.height + 24
    o.alpha_composite(glass(lantern, lit), (lx, ly))
    o.alpha_composite(moon(), (CX - 14, max(0, ly - 20)))
    o.save(P + "savelamp-%s.webp" % name, quality=90, method=6)
    print(name, o.size, "燈心 y =", ly + 72)
