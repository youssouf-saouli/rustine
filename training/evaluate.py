"""Measures an ONNX model on held-out images: average precision, then precision and recall at one threshold.

python training/evaluate.py --model web/models/road.onnx --val data/val.json --test data/test.json --names crack ...
The threshold is chosen on the validation images only, never on the test images.
"""
import argparse
import contextlib
import io
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from pycocotools.coco import COCO
from pycocotools.cocoeval import COCOeval

from data import letterbox, load_index

IOU = 0.5


def session(path, threads=1):
    o = ort.SessionOptions()
    o.intra_op_num_threads = threads
    return ort.InferenceSession(str(path), o, providers=["CPUExecutionProvider"])


def detect(sess, image, floor=0.01, merge=None):
    """[class, score, x, y, w, h] rows in the pixels of `image`. `merge` maps model classes to ours (-1 = ignore)."""
    square, k = letterbox(image, *sess.get_inputs()[0].shape[2:])
    out = sess.run(None, {"image": square.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    out = out[out[:, 4] > floor]
    cls = out[:, 5:].argmax(1)
    score = out[:, 4] * out[np.arange(len(out)), 5 + cls]
    if merge is not None:
        cls = np.asarray(merge)[cls]
    good = (score > floor) & (cls >= 0)
    cls, score, box = cls[good], score[good], out[good, :4]
    xywh = np.concatenate([box[:, :2] - box[:, 2:] / 2, box[:, 2:]], 1)
    keep = []
    for c in np.unique(cls):
        idx = np.where(cls == c)[0]
        keep += [idx[i] for i in np.asarray(cv2.dnn.NMSBoxes(xywh[idx].tolist(), score[idx].tolist(), floor, IOU)).ravel()]
    h, w = image.shape[:2]
    lo = np.clip(xywh[keep, :2] / k, 0, [w, h]); hi = np.clip((xywh[keep, :2] + xywh[keep, 2:]) / k, 0, [w, h])
    return np.concatenate([cls[keep][:, None], score[keep][:, None], lo, hi - lo], 1) if keep else np.zeros((0, 6))


def overlap(a, b):
    lo = np.maximum(a[:, None, :2], b[None, :, :2]); hi = np.minimum(a[:, None, :2] + a[:, None, 2:], b[None, :, :2] + b[None, :, 2:])
    inter = np.clip(hi - lo, 0, None).prod(2)
    return inter / (a[:, 2:].prod(1)[:, None] + b[:, 2:].prod(1)[None] - inter + 1e-9)


def matches(det, truth):
    """For each detection, best score first: 1 if it finds a box not already found."""
    hit = np.zeros(len(det)); taken = set()
    if len(det) and len(truth):
        iou = overlap(det[:, 2:], truth[:, 1:])
        for i in np.argsort(-det[:, 1]):
            for j in np.argsort(-iou[i]):
                if iou[i, j] < IOU:
                    break
                if j not in taken and det[i, 0] == truth[j, 0]:
                    taken.add(j); hit[i] = 1
                    break
    return hit


def counts(rows, found, classes):
    s, h, c = [], [], []
    for row, det in zip(rows, found):
        truth = np.array(row["b"], float).reshape(-1, 5)
        s.append(det[:, 1]); h.append(matches(det, truth)); c.append(det[:, 0])
    total = np.bincount(np.array([b[0] for r in rows for b in r["b"]], int), minlength=classes)
    return np.concatenate(s), np.concatenate(h), np.concatenate(c), total


def at(s, h, total, t):
    n = int((s >= t).sum()); tp = int(h[s >= t].sum())
    p, r = tp / max(1, n), tp / max(1, total)
    return dict(precision=round(p, 3), recall=round(r, 3), f1=round(2 * p * r / max(1e-9, p + r), 3), found=n, correct=tp, truth=int(total))


def coco(rows, found, names):
    data = dict(info={}, images=[dict(id=i, width=r["w"], height=r["h"]) for i, r in enumerate(rows)],
                categories=[dict(id=i, name=n) for i, n in enumerate(names)], annotations=[])
    for i, r in enumerate(rows):
        for b in r["b"]:
            data["annotations"].append(dict(id=len(data["annotations"]) + 1, image_id=i, category_id=b[0], bbox=b[1:],
                                            area=b[3] * b[4], iscrowd=0))
    res = [dict(image_id=i, category_id=int(d[0]), score=float(d[1]), bbox=d[2:].tolist()) for i, f in enumerate(found) for d in f]
    if not res:
        return dict(ap50=0, ap50_95=0, per_class={})
    with contextlib.redirect_stdout(io.StringIO()):
        gt = COCO(); gt.dataset = data; gt.createIndex()
        ev = COCOeval(gt, gt.loadRes(res), "bbox"); ev.evaluate(); ev.accumulate(); ev.summarize()
    p = ev.eval["precision"][0, :, :, 0, 2]
    per = {n: round(float(p[:, i].mean()), 3) for i, n in enumerate(names) if (p[:, i] > -1).any()}
    return dict(ap50=round(float(ev.stats[1]), 3), ap50_95=round(float(ev.stats[0]), 3), per_class=per)


def image_level(rows, found, t):
    truth = np.array([bool(r["b"]) for r in rows]); said = np.array([bool((f[:, 1] >= t).any()) for f in found])
    return dict(with_objects=int(truth.sum()), flagged=round(float(said[truth].mean()), 3),
                without_objects=int((~truth).sum()), false_alarm=round(float(said[~truth].mean()), 3) if (~truth).any() else None)


def run(path, rows, merge=None):
    sess = session(path)
    return [detect(sess, cv2.imread(r["path"]), merge=merge) for r in rows]


def best_threshold(rows, found, classes):
    s, h, _, total = counts(rows, found, classes)
    return max(np.arange(.05, .9, .01), key=lambda t: at(s, h, total.sum(), t)["f1"])


def report(rows, found, names, t):
    s, h, c, total = counts(rows, found, len(names))
    out = dict(images=len(rows), **coco(rows, found, names), threshold=round(float(t), 2), overall=at(s, h, total.sum(), t),
               by_threshold={f"{x:.1f}": at(s, h, total.sum(), x) for x in np.arange(.1, .91, .1)}, photo=image_level(rows, found, t))
    if len(names) > 1:
        out["classes"] = {n: at(s[c == i], h[c == i], total[i], t) for i, n in enumerate(names)}
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True)
    p.add_argument("--val", required=True)
    p.add_argument("--test", nargs="+", required=True)
    p.add_argument("--names", nargs="+", required=True)
    p.add_argument("--merge", type=json.loads)
    p.add_argument("--out", type=Path)
    a = p.parse_args()
    val = load_index(a.val)
    t = best_threshold(val, run(a.model, val, a.merge), len(a.names))
    result = {}
    for f in a.test:
        rows = load_index(f)
        result[Path(f).stem] = report(rows, run(a.model, rows, a.merge), a.names, t)
    print(json.dumps(result, indent=1))
    if a.out:
        a.out.parent.mkdir(parents=True, exist_ok=True)
        a.out.write_text(json.dumps(result, indent=1))
