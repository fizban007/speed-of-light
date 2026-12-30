"""Turn CC0 photoscans from ambientCG into the game's spectral detail maps.

    python3 -m venv venv && venv/bin/pip install numpy pillow
    venv/bin/python -I scripts/pack-textures.py DOWNLOADS public/textures [LAYER ...]

DOWNLOADS holds one directory per asset (the unzipped 1K-JPG downloads named
in LAYERS). An RGB photo cannot be Doppler shifted, so its colour is replaced by
two of the game's reflectance spectra plus

  tone  luminance relative to the local mix of the two (1 = average, stored / 2)
  mask  how much of the second spectrum: mortar in brick, moss between setts ...

Each output is a greyscale 2x2 mosaic: normal x | normal y / tone | mask.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 1024
# How the mask separates two spectra, from linear r, g, b fractions of the total.
UNRED = lambda r, g, b: b - r
GREEN = lambda r, g, b: g - 0.5 * (r + b)
DRY = lambda r, g, b: r - g
# name -> asset, mask feature, how much of the large-scale unevenness to remove
LAYERS = {
    "plaster": ("Plaster001", None, 0.5),
    "brick": ("Bricks085", UNRED, 0.6),
    "ashlar": ("Tiles143", None, 0.3),
    "asphalt": ("Asphalt031", None, 0.8),
    "setts": ("PavingStones070", GREEN, 0.7),
    "slabs": ("PavingStones128", None, 0.3),
    "fans": ("PavingStones147", None, 0.6),
    "rooftile": ("RoofingTiles012A", None, 0.5),
    "bark": ("Bark014", GREEN, 0.7),
    "grass": ("Grass004", DRY, 0.8),
    "concrete": ("Concrete034", None, 0.3),
}
LEAVES = "LeafSet024"


def load(root, asset, kind, mode):
    im = Image.open(root / asset / f"{asset}_1K-JPG_{kind}.jpg").convert(mode)
    a = np.asarray(im, np.float32) / 255
    return np.concatenate([a, a]) if a.shape[0] * 2 == a.shape[1] else a  # 2:1 scans tile vertically


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def luminance(rgb):
    return rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def blur_periodic(a, sigma):
    f = np.fft.rfft2(a)
    ky, kx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * sigma) ** 2 * (kx**2 + ky**2)), a.shape)


def two_means(x):
    lo, hi = np.percentile(x, [10, 98])
    for _ in range(20):
        upper = x > (lo + hi) / 2
        lo, hi = x[~upper].mean(), x[upper].mean()
    return lo, hi


def surface(root, asset, feature, flatten):
    rgb = linear(load(root, asset, "Color", "RGB"))
    lum = luminance(rgb)
    mask = np.zeros_like(lum)
    if feature:
        x = feature(*np.moveaxis(rgb / (rgb.sum(-1, keepdims=True) + 1e-4), -1, 0))
        lo, hi = two_means(x)
        mask = np.clip((x - lo) / (hi - lo), 0, 1)
    a = (lum * (1 - mask)).sum() / (1 - mask).sum()
    b = (lum * mask).sum() / max(mask.sum(), 1)
    tone = lum / (a * (1 - mask) + b * mask)
    tone /= blur_periodic(tone, 90) ** flatten
    normal = load(root, asset, "NormalGL", "RGB")
    return normal[..., 0], normal[..., 1], tone / tone.mean() / 2, mask


def spray(root):
    """A leafy twig growing upwards from the bottom centre; mask is coverage."""
    rng = np.random.default_rng(5)
    colour = Image.fromarray((np.clip(luminance(linear(load(root, LEAVES, "Color", "RGB"))), 0, 1) ** 0.5 * 255).astype(np.uint8))
    cover = Image.open(root / LEAVES / f"{LEAVES}_1K-JPG_Opacity.jpg").convert("L")
    cell = SIZE // 3
    leaves = [tuple(im.crop((i * cell, j * cell, (i + 1) * cell, (j + 1) * cell)) for im in (colour, cover)) for j in range(3) for i in range(3)]
    planes = [Image.new("L", (SIZE, SIZE), v) for v in (128, 128, 90, 0)]

    def put(x, y, angle, size, shade):
        c, o = leaves[rng.integers(9)]
        c, o = (im.resize((size, size), Image.LANCZOS).rotate(angle, Image.BICUBIC, expand=True) for im in (c, o))
        # The stalk is at the bottom of each leaf image: offset the centre along the leaf.
        a = np.radians(angle)
        at = (int(x - np.sin(a) * size * 0.45 - c.width / 2), int(y - np.cos(a) * size * 0.45 - c.height / 2))
        tilt = rng.normal(0, 38, 2)
        planes[0].paste(int(np.clip(128 + tilt[0], 20, 235)), (*at, at[0] + o.width, at[1] + o.height), o)
        planes[1].paste(int(np.clip(128 + tilt[1], 20, 235)), (*at, at[0] + o.width, at[1] + o.height), o)
        planes[2].paste(c.point(lambda v: int(min(v * shade, 255))), at, o)
        planes[3].paste(255, (*at, at[0] + o.width, at[1] + o.height), o)

    stems = [(0.5, 1.0, 0.0, 0.78)] + [(0.5, 0.98 - 0.13 * k, s * (52 - 5 * k), 0.52 - 0.05 * k) for k in range(5) for s in (-1, 1)]
    for x0, y0, heading, length in stems:
        h = np.radians(heading)
        for t in np.linspace(0.12, 1, max(4, int(length * 20))):
            x, y = x0 - np.sin(h) * length * t, y0 - np.cos(h) * length * t
            for side in (-1, 1):
                put(x * SIZE, y * SIZE, heading + side * rng.uniform(20, 75), int(rng.uniform(68, 112)), rng.uniform(0.6, 1.35))
    nx, ny, root_tone, mask = (np.asarray(p, np.float32) / 255 for p in planes)
    tone = root_tone**2
    return nx, ny, tone / tone[mask > 0.5].mean() / 2, mask


def main(root, out):
    out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[3:]
    for name in [n for n in (*LAYERS, "leaves") if not only or n in only]:
        nx, ny, tone, mask = spray(root) if name == "leaves" else surface(root, *LAYERS[name])
        mosaic = np.block([[nx, ny], [np.clip(tone, 0, 1), mask]])
        Image.fromarray((mosaic * 255 + 0.5).astype(np.uint8)).save(out / f"{name}.webp", quality=86, method=4)
        print(f"{name:9} {(out / f'{name}.webp').stat().st_size / 1024:6.0f} kB   second spectrum {mask.mean():.0%}")


main(Path(sys.argv[1]), Path(sys.argv[2]))
