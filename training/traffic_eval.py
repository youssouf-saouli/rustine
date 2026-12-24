"""Boxes for each analysed frame of a clip, from the model or from plain motion detection (the baseline).

python training/traffic_eval.py --video web/examples/avenue.mp4 --model web/models/traffic.onnx --out runs/model.json
python training/traffic_eval.py --video web/examples/avenue.mp4 --out runs/motion.json
Then: node training/count.mjs runs/model.json
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from evaluate import detect, session

FPS = 8
p = argparse.ArgumentParser()
p.add_argument("--video", required=True)
p.add_argument("--model")
p.add_argument("--out", type=Path, required=True)
a = p.parse_args()
sess = a.model and session(a.model)
clip = cv2.VideoCapture(a.video)
rate, frames, n, k = clip.get(cv2.CAP_PROP_FPS), [], 0, 0
moving = cv2.createBackgroundSubtractorMOG2(history=80, varThreshold=40, detectShadows=True)
while True:
    ok, image = clip.read()
    if not ok:
        break
    if n / rate >= k / FPS - 1e-6:
        if sess:
            boxes = [[float(v) for v in d[1:]] for d in detect(sess, image, floor=0.2)]
        else:
            mask = (moving.apply(image) == 255).astype(np.uint8)
            mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3))), cv2.MORPH_CLOSE, np.ones((25, 25)))
            _, _, stats, _ = cv2.connectedComponentsWithStats(mask)
            boxes = [[1.0, *map(float, s[:4])] for s in stats[1:] if s[4] > 0.004 * mask.size]
        frames.append({"time": k / FPS, "boxes": boxes})
        k += 1
    n += 1
a.out.parent.mkdir(parents=True, exist_ok=True)
a.out.write_text(json.dumps({"width": image.shape[1] if ok else int(clip.get(3)), "height": int(clip.get(4)), "frames": frames}))
