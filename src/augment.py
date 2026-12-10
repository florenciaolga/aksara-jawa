from dataclasses import dataclass

import cv2
import numpy as np

try:
    from .preprocess import SIZE_SCRATCH, clean_character, load_gray, to_model_input
except ImportError:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from preprocess import SIZE_SCRATCH, clean_character, load_gray, to_model_input


@dataclass
class AugmentConfig:
    enabled: bool = True
    rotation_deg: float = 10.0
    scale_range: tuple = (0.9, 1.1)
    shift_frac: float = 0.08
    thickness_p: float = 0.5
    blur_p: float = 0.3
    blur_sigma: tuple = (0.4, 1.0)


def change_thickness(img, rng, size):
    k = 3 if size <= 160 else 5
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    if rng.random() < 0.5:
        return cv2.dilate(img, kernel)
    thinner = cv2.erode(img, kernel)
    if np.count_nonzero(thinner > 127) < 0.6 * np.count_nonzero(img > 127):
        return img
    return thinner


def random_affine(img, rng, cfg):
    size = img.shape[0]
    angle = rng.uniform(-cfg.rotation_deg, cfg.rotation_deg)
    scale = rng.uniform(*cfg.scale_range)
    m = cv2.getRotationMatrix2D((size / 2, size / 2), angle, scale)

    ys, xs = np.nonzero(img)
    if len(xs):
        pts = np.stack([xs, ys, np.ones_like(xs)]).astype(np.float32)
        tx, ty = m @ pts
        max_shift = cfg.shift_frac * size
        for axis, coords in ((0, tx), (1, ty)):
            lo = max(-max_shift, -coords.min())
            hi = min(max_shift, (size - 1) - coords.max())
            m[axis, 2] += rng.uniform(lo, hi) if lo < hi else 0.0
    return cv2.warpAffine(img, m, (size, size), flags=cv2.INTER_LINEAR,
                          borderMode=cv2.BORDER_CONSTANT, borderValue=0)


def augment(square, size=SIZE_SCRATCH, cfg=None, rng=None):
    cfg = cfg or AugmentConfig()
    rng = rng if rng is not None else np.random.default_rng()
    interp = cv2.INTER_AREA if square.shape[0] > size else cv2.INTER_LINEAR
    img = cv2.resize(square, (size, size), interpolation=interp)
    if not cfg.enabled:
        return img
    if rng.random() < cfg.thickness_p:
        img = change_thickness(img, rng, size)
    img = random_affine(img, rng, cfg)
    if rng.random() < cfg.blur_p:
        sigma = rng.uniform(*cfg.blur_sigma) * size / 128
        img = cv2.GaussianBlur(img, (0, 0), sigma)
    return img


def _save_examples(data_dir, out, n_images=6, n_aug=7, size=SIZE_SCRATCH, seed=0):
    import pandas as pd
    from pathlib import Path

    data_dir = Path(data_dir)
    splits = pd.read_csv(data_dir / "splits.csv")
    train = splits[splits["split"] == "train"]
    rows = pd.concat([g.sample(n_images // 2, random_state=seed)
                      for _, g in train.groupby("source")])
    rng = np.random.default_rng(seed)
    cfg = AugmentConfig()
    grid = np.full((size * len(rows), size * (n_aug + 1)), 80, dtype=np.uint8)
    for i, r in enumerate(rows.itertuples()):
        square = clean_character(load_gray(data_dir / r.filepath))
        tiles = [augment(square, size, AugmentConfig(enabled=False))]
        tiles += [augment(square, size, cfg, rng) for _ in range(n_aug)]
        for j, t in enumerate(tiles):
            x = to_model_input(t, size)[0]
            grid[i * size:(i + 1) * size, j * size:(j + 1) * size] = \
                ((x + 1) * 127.5).astype(np.uint8)
        cv2.putText(grid, "%s %s" % (r.source, r.label), (3, i * size + 12),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.4, 160, 1)
    grid[:, ::size] = 80
    grid[::size, :] = 80
    cv2.imwrite(str(out), grid)
    print("saved", out)


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    p = argparse.ArgumentParser(description="Save augmentation examples (train images only).")
    p.add_argument("--data_dir", default=root / "dataset" / "data_clean",
                   help="folder with splits.csv and images/ (default: dataset/data_clean)")
    p.add_argument("--out", default=root / "report" / "figures" / "augment_examples.png",
                   help="output PNG (default: report/figures/augment_examples.png)")
    p.add_argument("--size", type=int, default=SIZE_SCRATCH)
    p.add_argument("--seed", type=int, default=0)
    a = p.parse_args()
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    _save_examples(a.data_dir, a.out, size=a.size, seed=a.seed)
