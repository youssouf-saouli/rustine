"""Fine-tunes YOLOX-Tiny (COCO weights) on a small dataset.

python training/train.py --index data/train.json --classes 4 --weights yolox_tiny.pth --out runs/road
A checkpoint is written every 100 steps; the same command resumes from it.
The published models were trained on two processor cores, without graphics card. `--device mps` (Apple chips) and
`--device cuda` are there for longer runs; they have not been tried by the author yet.
"""
import argparse
import copy
import math
import os
import time
import warnings
from pathlib import Path

os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")  # operations missing on Apple chips run on the processor
import torch

from data import batches, load_index
from model import build

warnings.filterwarnings("ignore")
p = argparse.ArgumentParser()
p.add_argument("--index", nargs="+", required=True)
p.add_argument("--classes", type=int, required=True)
p.add_argument("--weights", required=True)
p.add_argument("--out", type=Path, required=True)
p.add_argument("--epochs", type=int, default=10)
p.add_argument("--batch", type=int, default=16)
p.add_argument("--crop", type=int, default=416)
p.add_argument("--lr", type=float, default=0.005)
p.add_argument("--scales", type=float, nargs=2, default=(0.6, 1.4))
p.add_argument("--device", default="cpu", choices=["cpu", "mps", "cuda"])
p.add_argument("--threads", type=int, default=1)
a = p.parse_args()

torch.set_num_threads(a.threads)
torch.manual_seed(7)
a.out.mkdir(parents=True, exist_ok=True)
rows = [r for f in a.index for r in load_index(f)]
net = build(a.classes, coco_weights=a.weights).to(a.device, memory_format=torch.channels_last)
frozen = [net.backbone.backbone.stem, net.backbone.backbone.dark2]  # generic edges and textures
for part in frozen:
    part.requires_grad_(False)
fresh = {id(v) for v in net.head.cls_preds.parameters()}
groups = {"decay": [], "plain": [], "fresh": []}
for name, v in net.named_parameters():
    if v.requires_grad:
        groups["fresh" if id(v) in fresh else "decay" if v.ndim > 1 else "plain"].append(v)
opt = torch.optim.SGD([{"params": groups["decay"], "weight_decay": 5e-4, "k": 1}, {"params": groups["plain"], "k": 1},
                       {"params": groups["fresh"], "k": 3}], lr=a.lr, momentum=0.9, nesterov=True)
ema = copy.deepcopy(net).eval()
steps = len(rows) // a.batch
total, step = steps * a.epochs, 0
last = a.out / "last.pt"
if last.exists():
    s = torch.load(last, map_location=a.device, weights_only=True)
    net.load_state_dict(s["net"]); ema.load_state_dict(s["ema"]); opt.load_state_dict(s["opt"])
    step = s["step"]


def checkpoint():
    part = last.with_suffix(".part")
    torch.save({"net": net.state_dict(), "ema": ema.state_dict(), "opt": opt.state_dict(), "step": step}, part)
    os.replace(part, last)  # never a half-written file, even if the machine stops now


for epoch in range(step // steps, a.epochs):
    net.train()
    for part in frozen:
        part.eval()
    start, seen = time.time(), 0.0
    begin = step % steps
    for i, (x, y) in enumerate(batches(rows, a.batch, a.crop, a.scales, epoch, begin), begin):
        rate = min(1, (step + 1) / 200) * (0.05 + 0.95 * (1 + math.cos(math.pi * step / total)) / 2)
        for g in opt.param_groups:
            g["lr"] = a.lr * rate * g["k"]
        x = torch.from_numpy(x).to(a.device, memory_format=torch.channels_last)
        with torch.autocast("cpu", torch.bfloat16, enabled=a.device == "cpu"):
            features = net.backbone(x)
        loss = net.head([f.float() for f in features], torch.from_numpy(y).to(a.device), x)[0]
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 20)
        opt.step()
        step += 1
        d = 0.998 * (1 - math.exp(-step / 300))
        with torch.no_grad():
            for e, v in zip(ema.state_dict().values(), net.state_dict().values()):
                if e.dtype.is_floating_point:
                    e.lerp_(v, 1 - d)
                else:
                    e.copy_(v)
        seen += float(loss)
        if i % 25 == 24:
            print(f"epoch {epoch + 1} step {i + 1}/{steps} loss {seen / (i + 1 - begin):.2f} "
                  f"{(time.time() - start) / (i + 1 - begin) / a.batch:.3f} s/image", flush=True)
        if step % 100 == 0:
            checkpoint()
    checkpoint()
    torch.save(ema.state_dict(), a.out / f"epoch{epoch + 1}.pt")
