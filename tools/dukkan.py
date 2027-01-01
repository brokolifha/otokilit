# Arka plan fotoğrafını hazırlar: python3 tools/dukkan.py autoshop_01.jpg  (Poly Haven "autoshop_01" 8K tonemapped JPG, CC0)
import sys, numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
OUT = __file__.rsplit('/', 2)[0] + '/web/public/'
f = Image.open(sys.argv[1]).convert('RGB'); W, H = f.size; D = W / 360; row = lambda el: round((90 - el) * D)
a = np.asarray(f, float).copy(); src = a.copy()
# Fotoğrafçıya çok yakın üç ayağın tabanı yukarı alınır (10 derece altında cisim kalmaz); altı yandaki zeminle doldurulur
for x0, x1, top, bot, up, side in ((6200, 6398, -11.5, -18.2, 7.4, -215), (7772, 7962, -10, -15.9, 4.9, -230), (262, 522, -7.0, -15.6, 4.0, 275)):
    w = x1 - x0; m = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / 14, 0, 1)[None, :, None]
    t, b, d = row(top), row(bot), round(up * D); cols = slice(x0, x1)
    fill = src[b - d:b + 20, x0 + side:x1 + side]; v = np.clip(np.arange(fill.shape[0])[::-1] / 20, 0, 1)[:, None, None]
    a[b - d:b + 20, cols] = fill * m * v + a[b - d:b + 20, cols] * (1 - m * v)
    a[t - d:b - d, cols] = src[t:b, cols] * m + a[t - d:b - d, cols] * (1 - m)
c = Image.fromarray(a.clip(0, 255).astype('uint8')).crop((0, int(H * 54 / 180), W, int(H * 162 / 180)))
for w, n in ((6144, 'dukkan'), (4096, 'dukkan-m')):
    o = c.resize((w, round(w * .3)), Image.LANCZOS); h = o.height; p = Image.new('RGB', (w + 200, h)); p.paste(o.crop((w - 100, 0, w, h)), (0, 0)); p.paste(o, (100, 0)); p.paste(o.crop((0, 0, 100, h)), (w + 100, 0))
    far = np.asarray(p.filter(ImageFilter.GaussianBlur(3.6 * w / 6144)).crop((100, 0, w + 100, h)), float); near = np.asarray(o, float)
    el = 36 - np.arange(h) / h * 108; k = np.clip((el + 13) / 5, 0, 1)[:, None, None]; x = (near * (1 - k) + far * k) / 255 # uzak taraf hafif bulanık
    g = x.mean(2, keepdims=True); x = (g + (x - g) * 1.08) * [1.03, 1, 1.035]; x = 1 - (1 - x.clip(0, 1)) ** 1.35
    Image.fromarray((x.clip(0, 1) * 255).astype('uint8')).save(OUT + n + '.webp', quality=70, method=6)
