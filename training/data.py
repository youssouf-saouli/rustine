"""Images and boxes for training and evaluation.

An index is a JSON list of {"f": file, "w": width, "h": height, "b": [[class, x, y, w, h], ...]}.
"""
import json
import random
from pathlib import Path

import cv2
import numpy as np

SIDE = 640  # images are analysed letterboxed in a 640 x 640 square, in the browser too
GREY = 114


def load_index(path):
    root = Path(path).parent / "img"
    return [{**row, "path": str(root / row["f"])} for row in json.loads(Path(path).read_text())]


def letterbox(image, height=SIDE, width=SIDE):
    h, w = image.shape[:2]
    k = min(height / h, width / w)
    small = cv2.resize(image, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    out = np.full((height, width, 3), GREY, np.uint8)
    out[:small.shape[0], :small.shape[1]] = small
    return out, k


def random_crop(row, rng, crop, scales, keep=0.3):
    """Random zoom, crop, mirror and colour shift. Returns the picture and [class, cx, cy, w, h] rows."""
    image = cv2.imread(row["path"])
    h, w = image.shape[:2]
    k = SIDE / max(h, w) * rng.uniform(*scales)
    image = cv2.resize(image, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    h, w = image.shape[:2]
    boxes = np.array(row["b"], np.float32).reshape(-1, 5)
    boxes[:, 1:] *= k
    # Three crops out of four are placed around an object, when there is one.
    if len(boxes) and rng.random() < 0.75:
        b = boxes[rng.randrange(len(boxes))]
        cx, cy = b[1] + b[3] * rng.random(), b[2] + b[4] * rng.random()
    else:
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
    x0 = int(np.clip(cx - crop * rng.uniform(.2, .8), min(0, w - crop), max(0, w - crop)))
    y0 = int(np.clip(cy - crop * rng.uniform(.2, .8), min(0, h - crop), max(0, h - crop)))
    out = np.full((crop, crop, 3), GREY, np.uint8)
    sx, sy = max(0, x0), max(0, y0)
    part = image[sy:y0 + crop, sx:x0 + crop]
    out[sy - y0:sy - y0 + part.shape[0], sx - x0:sx - x0 + part.shape[1]] = part
    lo = np.clip(boxes[:, 1:3] - [x0, y0], 0, crop)
    hi = np.clip(boxes[:, 1:3] + boxes[:, 3:5] - [x0, y0], 0, crop)
    size = hi - lo
    good = (size.min(1, initial=1e9) > 3) & (size.prod(1) > keep * boxes[:, 3:5].prod(1))
    boxes = np.concatenate([boxes[:, :1], (lo + hi) / 2, size], 1)[good]
    if rng.random() < 0.5:
        out = out[:, ::-1]
        boxes[:, 1] = crop - boxes[:, 1]
    hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.int16)
    hsv[..., 0] = (hsv[..., 0] + rng.randint(-6, 6)) % 180
    hsv[..., 1] = np.clip(hsv[..., 1] * rng.uniform(.6, 1.4), 0, 255)
    hsv[..., 2] = np.clip(hsv[..., 2] * rng.uniform(.65, 1.35), 0, 255)
    return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR), boxes


def batches(rows, size, crop, scales, seed, skip=0):
    rng = random.Random(seed)
    order = list(range(len(rows)))
    rng.shuffle(order)
    for i in range(skip * size, len(order) - size + 1, size):
        x = np.empty((size, 3, crop, crop), np.float32)
        y = np.zeros((size, 60, 5), np.float32)
        for j, n in enumerate(order[i:i + size]):
            image, boxes = random_crop(rows[n], rng, crop, scales)
            x[j] = image.transpose(2, 0, 1)
            y[j, :min(60, len(boxes))] = boxes[:60]
        yield x, y
