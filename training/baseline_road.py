"""What a simple method without learning finds on the same road photos, for comparison.

Cracks and holes are darker than the road around them: keep the dark, thin details of the lower part of the
photo (black-hat filter), join them, and name each patch from its shape. The threshold is chosen on the validation photos.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from data import load_index
from evaluate import best_threshold, report

NAMES = ["lengthwise", "crosswise", "crazed", "pothole"]


def detect(path):
    image = cv2.imread(path)
    h, w = image.shape[:2]
    k = 640 / max(h, w)
    grey = cv2.cvtColor(cv2.resize(image, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    top = grey.shape[0] // 2  # above: sky, buildings, cars
    dark = cv2.morphologyEx(cv2.GaussianBlur(grey[top:], (3, 3), 0), cv2.MORPH_BLACKHAT, np.ones((17, 17), np.uint8))
    mask = (dark > max(12, dark.mean() + 2 * dark.std())).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    out = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if area < 150:
            continue
        ratio = bw / bh
        cls = 0 if ratio < 0.6 else 1 if ratio > 3.5 else 3 if area / (bw * bh) > 0.6 else 2
        score = float(dark[labels == i].mean()) / 255 * min(1, area / 3000) ** 0.5
        out.append([cls, min(0.99, 0.02 + 3 * score), x / k, (y + top) / k, bw / k, bh / k])
    return np.array(out).reshape(-1, 6)


p = argparse.ArgumentParser()
p.add_argument("--val", required=True)
p.add_argument("--test", nargs="+", required=True)
p.add_argument("--out", type=Path, required=True)
a = p.parse_args()
val = load_index(a.val)
t = best_threshold(val, [detect(r["path"]) for r in val], 4)
a.out.write_text(json.dumps({Path(f).stem: report(rows, [detect(r["path"]) for r in rows], NAMES, t)
                             for f in a.test for rows in [load_index(f)]}, indent=1))
print(a.out.read_text()[:900])
