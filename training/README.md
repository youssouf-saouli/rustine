# Training and measuring

Nothing here is needed to use the website.

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r training/requirements.txt
git clone --depth 1 https://github.com/Megvii-BaseDetection/YOLOX
curl -LO https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.pth
export YOLOX_REPO=YOLOX

# photos (TACO.zip and PlastOpol_oneclass.zip come from Zenodo, see THIRD-PARTY.md)
python training/prepare_road.py datasets/road
python training/prepare_litter.py taco TACO.zip datasets/taco
python training/prepare_litter.py plastopol PlastOpol_oneclass datasets/plastopol

# train: stop with Ctrl+C, run the same line again to resume
python training/train.py --index datasets/road/train.json --classes 4 --weights yolox_tiny.pth --out runs/road --epochs 8 --lr 0.008
python training/train.py --index datasets/taco/train.json datasets/plastopol/train.json --classes 1 --weights yolox_tiny.pth --out runs/litter --epochs 6 --lr 0.008

# export and measure
python training/export.py --checkpoint runs/road/epoch8.pt --classes 4 --out web/models/road.onnx
python training/evaluate.py --model web/models/road.onnx --val datasets/road/val.json --test datasets/road/test.json datasets/road/test_czech.json --names lengthwise crosswise crazed pothole --out runs/road.json
python training/baseline_road.py --val datasets/road/val.json --test datasets/road/test.json datasets/road/test_czech.json --out runs/road_base.json
python training/export.py --checkpoint runs/litter/epoch6.pt --classes 1 --out web/models/litter.onnx
python training/evaluate.py --model web/models/litter.onnx --val datasets/taco/val.json --test datasets/taco/taco.json datasets/plastopol/plastopol.json --names litter --out runs/litter.json
python training/export.py --checkpoint yolox_tiny.pth --classes 80 --side 256 448 --merge 2 3 5 7 --out web/models/traffic.onnx
python training/collect_metrics.py runs web/data/metrics.json
```

The litter baseline is the same `evaluate.py` on the untouched model, with `--merge` sending its bottle, glass, cup, cutlery and bowl classes to 0 and all others to -1.

## A longer run on a Mac with an Apple chip

The published models saw each photo 6 to 8 times. More passes should help. On a Mac, add `--device mps --epochs 30`, and start in a **new** `--out` folder, because the learning rate follows the planned number of passes. This option is written but has not been tried yet: check that the loss goes down during the first 100 steps, and compare the new model with the old one using `evaluate.py` before replacing it.
