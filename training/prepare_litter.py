"""Turns the TACO and PlastOPol downloads into indexes with one class, "litter".

The test index is called taco.json or plastopol.json, so that the results keep the name of the collection.

python training/prepare_litter.py taco TACO.zip datasets/taco
python training/prepare_litter.py plastopol PlastOpol_oneclass datasets/plastopol   (the folder made by unzipping it once)
"""
import collections
import io
import json
import random
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageOps

kind, source, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
(out / "img").mkdir(parents=True, exist_ok=True)


def store(data, info, boxes, name):
    path, k = out / "img" / name, min(1, 1280 / max(info["width"], info["height"]))
    size = (round(info["width"] * k), round(info["height"] * k))
    if not path.exists():
        image = ImageOps.exif_transpose(Image.open(io.BytesIO(data()))).convert("RGB")
        if (image.width > image.height) != (info["width"] > info["height"]):
            return None  # photo turned differently from its labels
        image.resize(size, Image.LANCZOS).save(path, quality=92)
    return {"f": name, "w": size[0], "h": size[1], "b": [[0] + [round(v * k, 1) for v in b] for b in boxes]}


def boxes_of(d):
    by = collections.defaultdict(list)
    for a in d["annotations"]:
        by[a["image_id"]].append(a["bbox"])
    return by


def write(split, rows):
    rows = [r for r in rows if r]
    (out / f"{kind if split == 'test' else split}.json").write_text(json.dumps(rows))
    print(split, len(rows), sum(len(r["b"]) for r in rows))


if kind == "taco":
    z = zipfile.ZipFile(source)
    d = json.loads(z.read("TACO/data/annotations.json"))
    by, groups = boxes_of(d), collections.defaultdict(list)
    for i in d["images"]:
        name = i["file_name"].replace("/", "_").rsplit(".", 1)[0] + ".jpg"
        groups[i["file_name"].split("/")[0]].append(store(lambda i=i: z.read("TACO/data/" + i["file_name"]), i, by[i["id"]], name))
    order = sorted(groups)
    random.Random(7).shuffle(order)  # whole batches stay together: photos taken in a row are nearly the same
    for split, names in (("test", order[:3]), ("val", order[3:4]), ("train", order[4:])):
        write(split, [r for n in names for r in groups[n]])
else:
    labels, photos = zipfile.ZipFile(source / "plastopol-annotations_folds.zip"), zipfile.ZipFile(source / "images.zip")
    for split, name in (("train", "plastopol_train_val"), ("test", "plastopol_test")):
        d = json.loads(labels.read(f"annotations/{name}.json"))
        by = boxes_of(d)
        write(split, [store(lambda i=i: photos.read("images/" + i["file_name"]), i, by[i["id"]], i["file_name"]) for i in d["images"]])
