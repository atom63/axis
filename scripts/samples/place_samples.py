"""Sets the transparent sample pictures on their grounds and writes the photo, its cut-out and its preview.

pip install pillow numpy scipy
python place_samples.py <folder of transparent PNGs> <public folder> [<name>...]

placements.json lists each picture and holds, for a sample, its ground colour and the box (left, top, right,
bottom) it stands in, "stands" when it has a floor and "grey" when it is shown in black and white. A picture without a
box is one of the Object tool's and goes to objects/ as it is. The Drawing tool's pictures are listed apart
and go to drawings/ in 256 colours.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

SIZE = (1200, 1500)
MARGIN = 24
LONG_SIDE = 900
# How dark the shadow under a standing object is. What hangs, or was shot without a floor, has none.
SHADOW = 0.3


def subject(path):
    """The picture cropped to its subject. The model leaves a haze around it and never reaches full opacity."""
    pixels = np.asarray(Image.open(path).convert("RGBA")).copy()
    alpha = ((pixels[..., 3].astype("float32") - 12) / (248 - 12)).clip(0, 1)
    labels, count = nd.label(alpha > 0.1)
    sizes = np.bincount(labels.ravel())
    kept = np.isin(labels, 1 + np.flatnonzero(sizes[1:] >= 200)) if count else labels > 0
    alpha[~nd.binary_dilation(kept, iterations=2)] = 0
    pixels[..., 3] = (alpha * 255).round()
    ys, xs = np.where(alpha > 0.02)
    return Image.fromarray(pixels).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def resized(piece, scale):
    # Premultiplied while it is resized, so no dark rim comes in.
    size = (max(1, round(piece.width * scale)), max(1, round(piece.height * scale)))
    return piece.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def placed(piece, box):
    """As much picture as the box holds, on the same foot and centre, inside the frame."""
    left, top, right, bottom = box
    scale = ((right - left) * (bottom - top) / (piece.width * piece.height)) ** 0.5
    scale = min(scale, (SIZE[0] - 2 * MARGIN) / piece.width, (SIZE[1] - 2 * MARGIN) / piece.height)
    piece = resized(piece, scale)
    x = min(max(round((left + right - piece.width) / 2), MARGIN), SIZE[0] - MARGIN - piece.width)
    y = min(max(bottom - piece.height, MARGIN), SIZE[1] - MARGIN - piece.height)
    layer = Image.new("RGBA", SIZE)
    layer.paste(piece, (x, y))
    return layer


def ground_shadow(alpha):
    """A soft shadow where the lowest part of each column comes near the floor."""
    solid = alpha > 0.5
    foot = np.where(solid.any(0), solid.shape[0] - 1 - solid[::-1].argmax(0), -1)
    floor = foot.max()
    # Feet farther back stand a little higher in the picture and still touch the floor.
    near = np.where(foot > floor - 150, 1.0, 0.0)
    shade = np.zeros(alpha.shape, "float32")
    for x in np.flatnonzero(near):
        shade[max(0, foot[x] - 14) : foot[x] + 7, x] = 1
    return np.maximum(nd.gaussian_filter(shade, (7, 12)) * SHADOW, nd.gaussian_filter(shade, (20, 40)) * SHADOW)


def write_sample(piece, item, name, out):
    if item.get("grey"):
        light = piece.convert("RGB").convert("L")
        piece = Image.merge("RGBA", (light, light, light, piece.getchannel("A")))
    layer = placed(piece, item["box"])
    alpha = np.asarray(layer.getchannel("A")) / 255.0
    ground = np.array(item["ground"], "float32") * np.ones((SIZE[1], SIZE[0], 3), "float32")
    if item.get("stands"):
        ground *= 1 - ground_shadow(alpha)[..., None]
    photo = Image.fromarray(ground.round().astype("uint8"))
    photo.paste(layer, (0, 0), layer)
    # Baseline: the app's decoder reads nothing else.
    photo.save(out / "samples" / f"{name}.jpg", quality=88)
    layer.getchannel("A").save(out / "samples" / "cutouts" / f"{name}.jpg", quality=88)
    photo.resize((240, 300), Image.LANCZOS).save(out / "samples" / "thumbs" / f"{name}.jpg", quality=82)


if __name__ == "__main__":
    pictures, out, *names = sys.argv[1:]
    listed = json.loads((Path(__file__).parent / "placements.json").read_text())
    items = listed["pictures"]
    drawings = listed["drawings"]
    for name in names or [*items, *drawings]:
        piece = subject(Path(pictures) / f"{name}.png")
        if "box" in items.get(name, {}):
            write_sample(piece, items[name], name, Path(out))
            continue
        piece = resized(piece, LONG_SIDE / max(piece.size))
        if name in drawings:
            piece = piece.quantize(256, method=Image.Quantize.FASTOCTREE)
        piece.save(Path(out) / ("drawings" if name in drawings else "objects") / f"{name}.png", optimize=True)
