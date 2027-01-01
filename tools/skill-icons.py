#!/usr/bin/env python3
"""把整張技能圖（一張七格）裁成按鍵用的圓徽，輸出 assets/hd97/skill/*.webp。
用法：skill-icons.py <七格圖> <四格圖>。每格寫 (名稱, 第幾張, 中心x, 中心y, 邊長, 提亮)：主體放中間（大絕底下要放魔力數字，主體往上擺），縮到 40px 還認得出來。"""
import os, sys
from PIL import Image, ImageEnhance
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets/hd97/skill')
CELLS = [('jump', 1, 400, 390, 680, 1.05), ('builder-skill', 1, 1200, 410, 760, 1.15), ('mechanic-skill', 1, 505, 1240, 580, 1.35), ('appraiser-skill', 0, 1565, 385, 424, 1.15),
         ('builder-magic', 1, 1185, 1235, 700, 1.25), ('mechanic-magic', 0, 850, 1020, 470, 1.1), ('appraiser-magic', 0, 1400, 1040, 480, 1.2)]
sheets = [Image.open(f).convert('RGB') for f in sys.argv[1:3]]
for name, n, x, y, size, light in CELLS:
    src = sheets[n]
    h = size // 2
    im = src.crop((x - h, y - h, x + h, y + h)).resize((160, 160), Image.LANCZOS)
    im = ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(light)).enhance(1.1)
    im.save(os.path.join(OUT, name + '.webp'), quality=84, method=6)
    print(name, os.path.getsize(os.path.join(OUT, name + '.webp')))
