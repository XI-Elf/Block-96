# v87: make captured Meshy images into seamless 512 px tiles for assets/painted/, with the mean light of the old tile of the same name.
# Usage: python3 tools/painted_textures.py <folder with the captured images, named as in PICK>   (needs Pillow and numpy; not part of the build)
import os, sys, numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1] if len(sys.argv) > 1 else 'captures'
REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PICK = {  # game texture name -> chosen capture
  'wall_panel_grey': 'panel_a', 'wall_brick': 'brick_a', 'wall_stucco': 'stucco_a', 'wall': 'shed_a',
  'concrete': 'concrete_a', 'rust': 'rust_b', 'roof': 'roof_a', 'floor': 'floor_b',
  'floor_linoleum': 'linoleum_b', 'floor_parquet': 'parquet_a', 'floor_tile': 'tile_b'}
LUM = np.array([0.2126, 0.7152, 0.0722])
def lin(a): a = a / 255.0; return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def srgb(a): return np.clip(np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.clip(a, 0, None), 1 / 2.4) - 0.055), 0, 1) * 255
def blur1d(v, r):  # wrapped box blur along axis 0 of an (N,3) array
  k = 2 * r + 1; c = np.cumsum(np.concatenate([v[-r:], v, v[:r + 1]]), axis=0)
  return (c[k:] - c[:-k])[:len(v)] / k
def seam_fix(a, w):  # spread the colour step across the wrapped edges over w pixels each side
  for _ in range(2):
    d = a[:, 0] - a[:, -1]; d = 0.7 * blur1d(d, 6) + 0.3 * d
    t = np.clip(1 - np.arange(w) / w, 0, 1) ** 1.5
    a[:, :w] -= 0.5 * d[:, None, :] * t[None, :, None]
    a[:, -w:] += 0.5 * d[:, None, :] * t[::-1][None, :, None]
    a = a.transpose(1, 0, 2).copy()
  return a
def wrap_resize(im, n):
  W = im.width; big = Image.new('RGB', (3 * W, 3 * W))
  for i in range(3):
    for j in range(3): big.paste(im, (i * W, j * W))
  big = big.resize((3 * n, 3 * n), Image.LANCZOS); return big.crop((n, n, 2 * n, 2 * n))
out = os.path.join(REPO, 'assets', 'painted'); os.makedirs(out, exist_ok=True)
for name, cap in PICK.items():
  a = np.asarray(Image.open(f'{SRC}/{cap}.png').convert('RGB')).astype(float)
  a = a[:958, :958]  # drop the last row/column, which may hold a partly covered pixel
  a = seam_fix(a, 24)
  old = np.asarray(Image.open(f'{REPO}/assets/{name}.png').convert('RGB')).astype(float)
  la = lin(np.clip(a, 0, 255)); lo = lin(old)
  k = (lo @ LUM).mean() / max((la @ LUM).mean(), 1e-6)  # same mean light as the old tile
  a = srgb(la * k)
  im = wrap_resize(Image.fromarray(a.astype(np.uint8)), 512)
  im.save(f'{out}/{name}.png', optimize=True)
  b = np.asarray(im).astype(float)
  print(f'{name:16s} from {cap:11s} gain={k:.2f} seamX={np.abs(b[:,0]-b[:,-1]).mean():.1f} seamY={np.abs(b[0]-b[-1]).mean():.1f} inner={np.abs(np.diff(b,axis=1)).mean():.1f} size={os.path.getsize(out+"/"+name+".png")//1024}KB')
