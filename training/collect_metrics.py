"""Joins the measurement files into web/data/metrics.json, read by the Method page.

python training/collect_metrics.py runs web/data/metrics.json
The traffic numbers were established by hand, by comparing the times printed by count.mjs with the true passages.
"""
import json
import sys
from pathlib import Path

runs, out = Path(sys.argv[1]), Path(sys.argv[2])
read = lambda name: json.loads((runs / f"{name}.json").read_text())
clip = lambda truth, model, motion: {"truth": truth, "model": dict(zip(("found", "wrong"), model)), "motion": dict(zip(("found", "wrong"), motion))}
out.write_text(json.dumps({
    "litter": {"model": read("litter"), "baseline": read("litter_base")},
    "road": {"model": read("road"), "baseline": read("road_base")},
    "traffic": {"avenue": clip(51, (46, 0), (48, 0)), "street": clip(15, (14, 1), (10, 6)), "badline": clip(15, (4, 1), (4, 3))},
}, indent=1))
