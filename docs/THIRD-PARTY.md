# Third-party models, photos, clips and code / Éléments de tiers

The MIT licence of this repository covers the author's code only. / La licence MIT ne couvre que le code de l'auteur.

| Files | Comes from | Licence | Changes |
|---|---|---|---|
| `web/models/traffic.onnx` | [YOLOX-Tiny](https://github.com/Megvii-BaseDetection/YOLOX) COCO weights, © Megvii Inc. | Apache 2.0 | Exported to ONNX, 8-bit storage, car, motorcycle, bus and truck joined into one class |
| `web/models/litter.onnx` | YOLOX-Tiny (above), trained further on [TACO](https://doi.org/10.5281/zenodo.3587843) (Proença & Simões) and [PlastOPol](https://doi.org/10.5281/zenodo.5829156) (Córdova et al.) | Apache 2.0 for the starting weights, CC BY 4.0 for both collections | New weights, one class |
| `web/models/road.onnx` | YOLOX-Tiny (above), trained further on [RDD2022](https://doi.org/10.6084/m9.figshare.21431547) (Arya, Maeda, Ghosh, Toshniwal, Sekimoto) | Released here under **CC BY-SA 4.0**, like the photos | New weights, four classes |
| `web/examples/gutter-bag`, `verge`, `box`, `cigarettes` | PlastOPol, test photos | CC BY 4.0 | Resized |
| `web/examples/crossing`, `patched-lane`, `suburb`, `cobbles` | RDD2022, test photos | CC BY-SA 4.0 | Re-encoded, thumbnails cropped |
| `web/examples/avenue.mp4` | [Frogger Highway](https://archive.org/details/FroggerHighway), Jeffrey Beach (Beachfront Productions) | CC BY 3.0 | Resized to 854 x 480, sound removed |
| `web/vendor/ort/` | [ONNX Runtime Web 1.31.1](https://github.com/microsoft/onnxruntime), © Microsoft | MIT | None |
| `web/fonts/` | Sofia Sans, Sofia Sans Extra Condensed | SIL OFL 1.1 (`web/fonts/OFL.txt`) | None |

Used for measurement only, not redistributed: [Traffic in São Paulo](https://archive.org/details/2014103130), Thomaz Kravezuk, CC BY 4.0.

## Points to know

- **RDD2022 mirrors.** The official archive could not be downloaded, so the photos come from [dronefreak/RDD2022](https://huggingface.co/datasets/dronefreak/RDD2022) and the labels from the original XML files in [FelipeS09/urmind-rdd2022](https://huggingface.co/datasets/FelipeS09/urmind-rdd2022). In the first mirror, the class named "pothole" holds other marks (worn paint, repairs, manholes) and the real potholes are missing. Its labels were not used.
- **United States photos** of RDD2022 carry a Google Street View mark. They were left out of training, tests and examples.
- **TACO**: the collection is published as CC BY 4.0. Its own file notes that 466 photos come from OpenLitterMap (ODbL).
- **No AGPL code or weights** are used (Ultralytics YOLO models are AGPL).
