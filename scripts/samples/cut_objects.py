"""Cuts the Object tool's paper pieces out of their grey ground and writes public/objects/<name>.png.

pip install onnxruntime pymatting pillow scipy, and the BiRefNet-general-lite model of github.com/danielgatis/rembg.
python cut_objects.py <model.onnx> <folder of photos> <out folder>
"""

import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image
from pymatting import estimate_alpha_cf, estimate_foreground_ml
from scipy import ndimage as nd

LONG_SIDE = 900


def cut(session, path):
    image = Image.open(path).convert("RGB")
    photo = np.asarray(image) / 255.0
    small = np.asarray(image.resize((1024, 1024), Image.LANCZOS)) / 255.0
    small = ((small - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None].astype("float32")
    found = 1 / (1 + np.exp(-session.run(None, {session.get_inputs()[0].name: small})[-1][0, 0]))
    found = np.asarray(Image.fromarray((found * 255).astype("uint8")).resize(image.size, Image.LANCZOS)) / 255.0
    trimap = np.full(found.shape, 0.5)
    trimap[nd.binary_erosion(found > 0.9, iterations=4)] = 1
    trimap[nd.binary_erosion(found < 0.1, iterations=4)] = 0
    alpha = estimate_alpha_cf(photo, trimap)
    colour = estimate_foreground_ml(photo, alpha)
    alpha = ((alpha - 0.12) / (0.97 - 0.12)).clip(0, 1)
    pixels = (np.dstack([colour * (alpha > 0)[..., None], alpha]).clip(0, 1) * 255).round().astype("uint8")
    ys, xs = np.where(alpha > 0.02)
    piece = Image.fromarray(pixels).crop((xs.min() - 1, ys.min() - 1, xs.max() + 2, ys.max() + 2))
    scale = min(1, LONG_SIDE / max(piece.size))
    size = (round(piece.width * scale), round(piece.height * scale))
    # Premultiplied while it is resized, so no dark rim comes in.
    return piece.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


if __name__ == "__main__":
    model, photos, out = sys.argv[1:]
    session = ort.InferenceSession(model)
    for path in sorted(Path(photos).glob("*.jpg")):
        cut(session, path).save(Path(out) / f"{path.stem}.png", optimize=True)
