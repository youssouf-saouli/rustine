"""YOLOX-Tiny for a chosen list of classes. Needs a clone of the YOLOX repository (Apache-2.0)."""
import os
import sys
import types

import torch

# YOLOX imports torchvision only for its own post-processing, which is not used here.
for name in ("torchvision", "torchvision.ops"):
    sys.modules.setdefault(name, types.ModuleType(name))
sys.modules["torchvision"].ops = sys.modules["torchvision.ops"]
sys.path.insert(0, os.environ.get("YOLOX_REPO", "YOLOX"))

from yolox.models import YOLOPAFPN, YOLOX, YOLOXHead  # noqa: E402

SIZES = {"nano": (0.33, 0.25, True), "tiny": (0.33, 0.375, False)}


def build(classes, size="tiny", coco_weights=None):
    depth, width, depthwise = SIZES[size]
    channels = [256, 512, 1024]
    net = YOLOX(YOLOPAFPN(depth, width, in_channels=channels, depthwise=depthwise),
                YOLOXHead(classes, width, in_channels=channels, depthwise=depthwise))
    for m in net.modules():
        if isinstance(m, torch.nn.BatchNorm2d):
            m.eps, m.momentum = 1e-3, 0.03
    net.head.initialize_biases(1e-2)
    if coco_weights:
        state = torch.load(coco_weights, map_location="cpu", weights_only=True)["model"]
        own = net.state_dict()
        net.load_state_dict({k: v for k, v in state.items() if v.shape == own[k].shape}, strict=False)
    return net
