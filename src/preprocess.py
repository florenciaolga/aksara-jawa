import cv2
import numpy as np
from PIL import Image, ImageOps

SIZE_SCRATCH = 128
SIZE_PRETRAINED = 224
MARGIN = 0.10
MIN_SPECK_AREA = 0.0005
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def load_gray(src):
    img = src if isinstance(src, Image.Image) else Image.open(src)
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    return np.asarray(img.convert("L"), dtype=np.uint8)


def binarize(gray):
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)
    _, binary = cv2.threshold(blurred, 0, 255,
                              cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    if binary.mean() > 127:
        binary = 255 - binary
    return binary


def remove_specks(binary):
    min_area = max(4, int(MIN_SPECK_AREA * binary.size))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    keep = np.zeros(n, dtype=bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= min_area
    return np.where(keep[labels], 255, 0).astype(np.uint8)


def crop_pad_square(binary, margin=MARGIN):
    ys, xs = np.nonzero(binary)
    if len(xs) == 0:
        crop = binary
    else:
        crop = binary[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = crop.shape
    side = int(round(max(h, w) * (1 + 2 * margin)))
    side = max(side, 1)
    square = np.zeros((side, side), dtype=np.uint8)
    top, left = (side - h) // 2, (side - w) // 2
    square[top:top + h, left:left + w] = crop
    return square


def clean_character(gray):
    return crop_pad_square(remove_specks(binarize(gray)))


def to_model_input(square, size=SIZE_SCRATCH, pretrained=False):
    interp = cv2.INTER_AREA if square.shape[0] > size else cv2.INTER_LINEAR
    x = cv2.resize(square, (size, size), interpolation=interp)
    x = x.astype(np.float32) / 255.0
    if pretrained:
        x = np.repeat(x[None], 3, axis=0)
        x = (x - IMAGENET_MEAN[:, None, None]) / IMAGENET_STD[:, None, None]
    else:
        x = ((x - 0.5) / 0.5)[None]
    return x.astype(np.float32)


def preprocess(src, size=SIZE_SCRATCH, pretrained=False):
    return to_model_input(clean_character(load_gray(src)), size, pretrained)


def _save_examples(data_dir, out, per_source=10, seed=0):
    import pandas as pd
    from pathlib import Path

    data_dir = Path(data_dir)
    meta = pd.read_csv(data_dir / "metadata.csv")
    rows = pd.concat([g.sample(per_source, random_state=seed)
                      for _, g in meta.groupby("source")])
    cell = 160
    grid = np.full((cell * len(rows), cell * 2), 128, dtype=np.uint8)
    for i, r in enumerate(rows.itertuples()):
        gray = load_gray(data_dir / r.filepath)
        h, w = gray.shape
        s = cell / max(h, w)
        small = cv2.resize(gray, (max(1, int(w * s)), max(1, int(h * s))))
        grid[i * cell:i * cell + small.shape[0], :small.shape[1]] = small
        proc = to_model_input(clean_character(gray), cell)[0]
        grid[i * cell:(i + 1) * cell, cell:] = ((proc + 1) * 127.5).astype(np.uint8)
        cv2.putText(grid, "%s %s" % (r.source, r.label), (4, i * cell + 14),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, 0, 1)
    cv2.imwrite(str(out), grid)
    print("saved", out)


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    p = argparse.ArgumentParser(description="Save before/after preprocessing examples.")
    p.add_argument("--data_dir", default=root / "dataset" / "data_clean",
                   help="folder with metadata.csv and images/ (default: dataset/data_clean)")
    p.add_argument("--out", default=root / "report" / "figures" / "preprocess_examples.png",
                   help="output PNG (default: report/figures/preprocess_examples.png)")
    p.add_argument("--n", type=int, default=10, help="images per source")
    p.add_argument("--seed", type=int, default=0)
    a = p.parse_args()
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    _save_examples(a.data_dir, a.out, a.n, a.seed)
