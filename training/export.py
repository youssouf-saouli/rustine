"""Writes a checkpoint as ONNX with 8-bit stored weights (four times smaller download).

python training/export.py --checkpoint runs/road/epoch8.pt --classes 4 --out web/models/road.onnx
The weights are stored on 8 bits and turned back into floats once, when the page loads the model.
"""
import argparse
import tempfile
from pathlib import Path

import numpy as np
import onnx
import torch
from onnx import TensorProto, helper, numpy_helper

from model import build


class Merged(torch.nn.Module):
    """Joins several classes into one: its score is the best score among them (car, motorcycle, bus, truck)."""

    def __init__(self, net, keep):
        super().__init__()
        self.net, self.keep = net, keep

    def forward(self, x):
        y = self.net(x)
        return torch.cat([y[..., :5], y[..., [5 + k for k in self.keep]].max(-1, keepdim=True).values], -1)


def compress(model):
    graph = model.graph
    used_by_conv = {n.input[1] for n in graph.node if n.op_type == "Conv"}
    nodes = []
    for init in list(graph.initializer):
        w = numpy_helper.to_array(init)
        if init.name not in used_by_conv or w.size < 512:
            continue
        scale = np.maximum(np.abs(w).reshape(len(w), -1).max(1), 1e-9) / 127
        shape = (-1,) + (1,) * (w.ndim - 1)
        q = np.round(w / scale.reshape(shape)).astype(np.int8)
        graph.initializer.remove(init)
        graph.initializer.extend([numpy_helper.from_array(q, init.name + "_q"),
                                  numpy_helper.from_array(scale.reshape(shape).astype(np.float32), init.name + "_s")])
        nodes += [helper.make_node("Cast", [init.name + "_q"], [init.name + "_f"], to=TensorProto.FLOAT),
                  helper.make_node("Mul", [init.name + "_f", init.name + "_s"], [init.name])]
    for node in reversed(nodes):
        graph.node.insert(0, node)
    onnx.checker.check_model(model)
    return model


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--checkpoint", required=True)
    p.add_argument("--classes", type=int, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--size", default="tiny")
    p.add_argument("--side", type=int, nargs=2, default=(640, 640), help="height width")
    p.add_argument("--merge", type=int, nargs="+", help="COCO class numbers joined into one class")
    p.add_argument("--float", action="store_true", help="keep 32-bit weights")
    a = p.parse_args()
    net = build(a.classes, a.size)
    state = torch.load(a.checkpoint, map_location="cpu", weights_only=True)
    net.load_state_dict(state.get("model", state))
    net.eval()
    if a.merge:
        net = Merged(net, a.merge).eval()
    with tempfile.TemporaryDirectory() as tmp:
        raw = f"{tmp}/m.onnx"
        torch.onnx.export(net, torch.zeros(1, 3, *a.side), raw, opset_version=17, dynamo=False,
                          input_names=["image"], output_names=["boxes"])
        model = onnx.load(raw)
    if not a.float:
        model = compress(model)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, a.out)
    print(a.out, round(a.out.stat().st_size / 1e6, 2), "MB")
