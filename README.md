# Rustine: litter, road damage and traffic

🇫🇷 [Version française](README.fr.md)

<img src="web/favicon.svg" width="72" alt="">

**[Open the site](https://youssouf-saouli.github.io/rustine/)**, nothing to install.

![Road photo with the damage marked](docs/screenshots/desktop-en-road.png)

A free website by **Youssouf SAOULI** with three tools for looking at a street:

- **Litter**: marks pieces of litter on a photo.
- **Road**: marks cracks, crazed surfaces and potholes on a photo.
- **Traffic**: counts vehicles crossing a line on a short video.

Each result comes with its confidence, a slider to be more or less strict, suggestions, and a CSV file. English and French. **Pictures never leave the visitor's device**: the models run in the browser.

## Run it on your computer

- **Windows:** double-click `scripts/run.bat`
- **macOS / Linux:** `./scripts/run.sh`

It opens http://localhost:8093. Only Python is needed, with no library to install. Beginner guide: [INSTALL.md](docs/INSTALL.md).

## How good is it?

| Mode | Test | Found | Right | Simple comparison: found / right |
|---|---|---|---|---|
| Litter | 327 TACO photos | 32% | 77% | starting model: 4% / 58% |
| Litter | 484 PlastOPol photos | 61% | 82% | starting model: 13% / 64% |
| Road (**experimental**) | 837 photos, countries seen in training | 34% | 43% | dark-line filter: 1% / 1% |
| Road (**experimental**) | 436 Czech photos, country never seen | 10% | 21% | dark-line filter: 0% / 0% |
| Traffic | 1 clip from a bridge, 51 vehicles | 46 | 46 of 46 | motion detection: 48 / 48 of 48 |
| Traffic | 1 clip facing the street, 15 vehicles | 14 | 14 of 15 | motion detection: 10 / 10 of 16 |

"Found" is the share of real objects detected, "right" the share of correct boxes. The site's Method page has the details.

**Main limits.** Small litter and thin cracks are often missed. No result does not prove that a street is clean or sound. Traffic counts were checked by hand on two clips only. This is a first look, not an inspection.

## How it works

```
web/                  the static site: HTML, CSS, plain JavaScript modules
web/js/worker.js      runs the models in the background (ONNX Runtime Web)
web/js/boxes.js       from model output to clean boxes
web/js/tracker.js     follows vehicles and counts them at the line
web/js/advice.js      fixed rules that choose the suggestions
web/models/           three YOLOX-Tiny models, 5 MB each
training/             training, export to ONNX, measurements and baselines
tests/                boxes, counting, texts, CSV, published files
```

Train again (needs [YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) and the photo collections listed in [THIRD-PARTY.md](docs/THIRD-PARTY.md)): see [training/README.md](training/README.md).

Tests: `node --test tests/*.test.mjs`

## Put it online for free

- **GitHub Pages:** every push publishes the `web/` folder (`.github/workflows/pages.yml`). In your copy, choose **Settings > Pages > Source: GitHub Actions** once.
- **Vercel:** also works; `vercel.json` sets two headers that make the models faster.

## Licence

Code: MIT, © 2026 Youssouf SAOULI ([youssouf-saouli](https://github.com/youssouf-saouli)). The road model is under CC BY-SA 4.0. Models, photos and clips: [THIRD-PARTY.md](docs/THIRD-PARTY.md).
