"""可以打破的燭台（addCandle）：把 candelabra.webp 的長桿截短，做成兩格火焰搖動的橫條。
用法：python3 tools/candle-art.py  → assets/hd94/props/candle-strip.webp（兩格，每格 78×128）"""
from pathlib import Path
from PIL import Image, ImageEnhance

PROPS = Path(__file__).resolve().parent.parent / "assets/hd94/props"
W, H = 78, 128
src = Image.open(PROPS / "candelabra.webp").convert("RGBA")
top, foot = src.crop((0, 0, src.width, 128)), src.crop((0, 196, src.width, src.height))  # 去掉中段長桿
short = Image.new("RGBA", (src.width, top.height + foot.height))
short.paste(top, (0, 0))
short.paste(foot, (0, top.height))

def flicker(im, lean, tall, light):
    """火焰（每支蠟燭最上面那段）往旁邊歪一點、拉高一點、亮一點"""
    out = im.copy()
    for x1, x2, y1, y2 in ((3, 30, 24, 46), (40, 66, 0, 20), (76, 103, 24, 46)):
        flame = im.crop((x1, y1, x2, y2))
        out.paste((0, 0, 0, 0), (x1, y1, x2, y2))
        w, h = flame.size
        flame = flame.transform((w, h), Image.AFFINE, (1, lean, -lean * h, 0, 1 / tall, h - h / tall), Image.BICUBIC)
        out.alpha_composite(ImageEnhance.Brightness(flame).enhance(light), (x1, y1))
    return out

sheet = Image.new("RGBA", (W * 2, H))
for i, im in enumerate((short, flicker(short, .16, .86, 1.12))):
    w = round(im.width * (H - 2) / im.height)
    im = im.resize((w, H - 2), Image.LANCZOS)
    sheet.paste(im, (i * W + (W - w) // 2, 2))
sheet.save(PROPS / "candle-strip.webp", quality=88, method=6)
print("candle-strip.webp", sheet.size)
