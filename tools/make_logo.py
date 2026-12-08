"""Améliore le logo source et produit les icônes BludCord.
Usage : python tools/make_logo.py <image_source> [--ring]
- recadrage sur le cercle, agrandissement 1024 px, netteté, couleurs plus vives
- bord parfaitement rond et lissé (anticrénelage)
- anneau dégradé rouge BludCord + ombre douce
Sorties : assets/logo-1024.png, assets/icon.png (512), assets/logo-256.png, assets/logo-64.png
"""
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops

src = Image.open(sys.argv[1]).convert("RGBA")
out_dir = os.path.join(os.path.dirname(__file__), "..", "assets")
os.makedirs(out_dir, exist_ok=True)

# 1. Recadrage serré sur le disque (alpha > 0)
bbox = src.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
x0, y0, x1, y1 = bbox
side = max(x1 - x0, y1 - y0)
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
crop = src.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))

# 2. Agrandissement + netteté + couleurs
S = 1024
SS = 4  # suréchantillonnage pour les bords
art = crop.resize((S, S), Image.LANCZOS)
rgb = art.convert("RGB")
rgb = ImageEnhance.Color(rgb).enhance(1.18)
rgb = ImageEnhance.Contrast(rgb).enhance(1.08)
rgb = rgb.filter(ImageFilter.UnsharpMask(radius=2.2, percent=120, threshold=2))
art = Image.merge("RGBA", (*rgb.split(), art.getchannel("A")))

# 3. Masque rond net (anticrénelé) pour l'illustration, légèrement à l'intérieur
ring_w = 34
inner_r = S // 2 - ring_w - 18
mask_big = Image.new("L", (S * SS, S * SS), 0)
ImageDraw.Draw(mask_big).ellipse(((S // 2 - inner_r) * SS, (S // 2 - inner_r) * SS, (S // 2 + inner_r) * SS, (S // 2 + inner_r) * SS), fill=255)
mask = mask_big.resize((S, S), Image.LANCZOS)
scale = (inner_r * 2) / S * 1.035  # léger zoom pour remplir le cercle sans bord sombre
inner = art.resize((int(S * scale), int(S * scale)), Image.LANCZOS)
canvas_art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
canvas_art.paste(inner, ((S - inner.width) // 2, (S - inner.height) // 2), inner)
canvas_art.putalpha(ImageChops.multiply(canvas_art.getchannel("A"), mask))

# 4. Anneau dégradé rouge BludCord
def gradient(size, c1, c2):
    g = Image.new("RGB", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(a + (b - a) * t) for a, b in zip(c1, c2))
    return g

grad = gradient(256, (255, 92, 118), (160, 12, 40)).resize((S, S), Image.BICUBIC)
outer_r = S // 2 - 14
ring_big = Image.new("L", (S * SS, S * SS), 0)
d = ImageDraw.Draw(ring_big)
d.ellipse(((S // 2 - outer_r) * SS, (S // 2 - outer_r) * SS, (S // 2 + outer_r) * SS, (S // 2 + outer_r) * SS), fill=255)
r_in = inner_r - 2
d.ellipse(((S // 2 - r_in) * SS, (S // 2 - r_in) * SS, (S // 2 + r_in) * SS, (S // 2 + r_in) * SS), fill=0)
ring_mask = ring_big.resize((S, S), Image.LANCZOS)
ring = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ring.paste(grad, (0, 0), ring_mask)

# reflet discret en haut de l'anneau
shine_big = Image.new("L", (S * SS, S * SS), 0)
ImageDraw.Draw(shine_big).arc(((S // 2 - outer_r + 10) * SS, (S // 2 - outer_r + 10) * SS, (S // 2 + outer_r - 10) * SS, (S // 2 + outer_r - 10) * SS), 200, 300, fill=150, width=8 * SS)
shine = Image.new("RGBA", (S, S), (255, 255, 255, 0))
shine.putalpha(shine_big.resize((S, S), Image.LANCZOS))

# 5. Ombre douce
shadow_mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(shadow_mask).ellipse((S // 2 - outer_r, S // 2 - outer_r + 10, S // 2 + outer_r, S // 2 + outer_r + 10), fill=120)
shadow = Image.new("RGBA", (S, S), (20, 0, 8, 0))
shadow.putalpha(shadow_mask.filter(ImageFilter.GaussianBlur(14)))

RING = "--ring" in sys.argv
if not RING:
    # Version sans anneau : le rond bleu d'origine occupe tout le cercle.
    full_r = S // 2 - 10
    mb = Image.new("L", (S * SS, S * SS), 0)
    ImageDraw.Draw(mb).ellipse(((S // 2 - full_r) * SS, (S // 2 - full_r) * SS, (S // 2 + full_r) * SS, (S // 2 + full_r) * SS), fill=255)
    m2 = mb.resize((S, S), Image.LANCZOS)
    big = art.resize((int(S * (full_r * 2) / S * 1.012),) * 2, Image.LANCZOS)
    canvas_art = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    canvas_art.paste(big, ((S - big.width) // 2, (S - big.height) // 2), big)
    canvas_art.putalpha(ImageChops.multiply(canvas_art.getchannel("A"), m2))
    # fin liseré sombre net autour du rond (remplace le contour irrégulier d'origine)
    ob = Image.new("L", (S * SS, S * SS), 0)
    dd = ImageDraw.Draw(ob)
    dd.ellipse(((S // 2 - full_r) * SS, (S // 2 - full_r) * SS, (S // 2 + full_r) * SS, (S // 2 + full_r) * SS), outline=255, width=9 * SS)
    outline = Image.new("RGBA", (S, S), (10, 12, 40, 0)); outline.putalpha(ob.resize((S, S), Image.LANCZOS))
    shine_b = Image.new("L", (S * SS, S * SS), 0)
    ImageDraw.Draw(shine_b).arc(((S // 2 - full_r + 26) * SS, (S // 2 - full_r + 26) * SS, (S // 2 + full_r - 26) * SS, (S // 2 + full_r - 26) * SS), 205, 295, fill=90, width=10 * SS)
    shine = Image.new("RGBA", (S, S), (255, 255, 255, 0)); shine.putalpha(shine_b.resize((S, S), Image.LANCZOS))
    layers = (shadow, canvas_art, outline, shine)
else:
    layers = (shadow, ring, canvas_art, shine)

final = Image.new("RGBA", (S, S), (0, 0, 0, 0))
for layer in layers:
    final = Image.alpha_composite(final, layer)

final.save(os.path.join(out_dir, "logo-1024.png"))
final.resize((512, 512), Image.LANCZOS).save(os.path.join(out_dir, "icon.png"))
final.resize((256, 256), Image.LANCZOS).save(os.path.join(out_dir, "logo-256.png"))
final.resize((64, 64), Image.LANCZOS).save(os.path.join(out_dir, "logo-64.png"))
print("ok", bbox)
