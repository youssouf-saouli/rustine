"""Downloads part of RDD2022 and writes train, val, test and test_czech indexes. Can be stopped and started again.

python training/prepare_road.py datasets/road
Photos and splits: dronefreak/RDD2022. Labels: original XML files, from FelipeS09/urmind-rdd2022, because the first
source files other marks under "pothole". Czech photos are kept for testing only; photos from the United States
(Google Street View mark) and drone photos are left out.
"""
import collections
import io
import json
import random
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from PIL import Image

HUB = "https://huggingface.co/datasets/"
PHOTOS = HUB + "dronefreak/RDD2022/resolve/main/data/images/"
LABELS = HUB + "FelipeS09/urmind-rdd2022/resolve/main/data/RDD2022/"
CLASSES = {"D00": 0, "D10": 1, "D20": 2, "D40": 3}
SEEN = {"Japan", "India", "Norway", "China_MotorBike"}
out = Path(sys.argv[1])
http = requests.Session()


def get(url):
    for _ in range(8):
        try:
            r = http.get(url, timeout=60)
        except requests.RequestException:
            time.sleep(5)
            continue
        if r.status_code == 429:  # asked to slow down: wait as told
            time.sleep(int(r.headers.get("retry-after", 60)))
            continue
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.content
    raise RuntimeError(url)


def cached(path, url):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get(url) or b"")
    return path.read_bytes()


def listing(split, shards):
    for i in range(shards):
        folder = f"{split}/shard_{i:03d}/"
        for line in cached(out / "lists" / f"{split}_{i}.jsonl", PHOTOS + folder + "metadata.jsonl").decode().splitlines():
            row = json.loads(line)
            yield {"name": row["file_name"], "from": row["subset"], "url": PHOTOS + folder + row["file_name"]}


def labels(row):
    xml = cached(out / "xml" / (row["name"][:-4] + ".xml"), f"{LABELS}{row['from']}/train/annotations/xmls/{row['name'][:-4]}.xml").decode()
    if not xml:
        return None  # photo absent from the label source
    value = lambda tag, part: float(re.search(rf"<{tag}>\s*([\d.\-]+)", part).group(1))
    found = []
    for part in re.findall(r"<object>(.*?)</object>", xml, re.S):
        name = re.search(r"<name>(.*?)</name>", part).group(1)
        x0, y0, x1, y1 = (value(t, part) for t in ("xmin", "ymin", "xmax", "ymax"))
        if name in CLASSES and x1 > x0 and y1 > y0:
            found.append([CLASSES[name], x0, y0, x1 - x0, y1 - y0])
    return found


def store(split, row):
    path = out / "img" / split / row["name"]
    if path.exists():
        with Image.open(path) as image:
            size = image.size
        k = float(path.with_suffix(".scale").read_text())
    else:
        image = Image.open(io.BytesIO(get(row["url"]))).convert("RGB")
        k = min(1, 1000 / max(image.size))
        size = (round(image.width * k), round(image.height * k))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.with_suffix(".scale").write_text(str(k))
        image.resize(size, Image.LANCZOS).save(path, quality=92)
    return {"f": f"{split}/{row['name']}", "c": row["from"], "w": size[0], "h": size[1],
            "b": [[b[0]] + [round(v * k, 1) for v in b[1:]] for b in row["b"]]}


def save(split, rows):
    with ThreadPoolExecutor(6) as pool:
        done = list(pool.map(lambda r: store(split, r), rows))
    (out / f"{split}.json").write_text(json.dumps(done))
    print(split, len(done), collections.Counter(b[0] for r in done for b in r["b"]), flush=True)


def labelled(rows):
    with ThreadPoolExecutor(6) as pool:
        for row, b in zip(rows, pool.map(labels, rows)):
            if b is not None:
                yield {**row, "b": b}


pick = random.Random(7)
for split, source, shards, wanted, count in (("val", "valid", 2, SEEN, 300), ("test", "test", 2, SEEN, 850), ("test_czech", "test", 2, {"Czech"}, 436)):
    rows = [r for r in listing(source, shards) if r["from"] in wanted]
    pick.shuffle(rows)
    save(split, list(labelled(rows[:count])))
rows = list(labelled([r for r in listing("train", 9) if r["from"] in SEEN]))
pick.shuffle(rows)
chosen = {}
for kind, count in ((3, 2700), (2, 1300), (1, 900), (0, 1000), (None, 700)):  # the rarest types first
    fits = [r for r in rows if r["name"] not in chosen and ((not r["b"]) if kind is None else any(b[0] == kind for b in r["b"]))]
    chosen.update({r["name"]: r for r in fits[:count]})
save("train", list(chosen.values()))
