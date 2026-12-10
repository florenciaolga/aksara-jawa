from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader, Dataset

try:
    from .augment import AugmentConfig, augment
    from .preprocess import SIZE_SCRATCH, clean_character, load_gray, to_model_input
except ImportError:
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from augment import AugmentConfig, augment
    from preprocess import SIZE_SCRATCH, clean_character, load_gray, to_model_input

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "dataset" / "data_clean"

LABELS = ["ha", "na", "ca", "ra", "ka", "da", "ta", "sa", "wa", "la",
          "pa", "dha", "ja", "ya", "nya", "ma", "ga", "ba", "tha", "nga"]
LABEL_TO_IDX = {name: i for i, name in enumerate(LABELS)}


class AksaraDataset(Dataset):
    def __init__(self, split, data_dir=DATA_DIR, size=SIZE_SCRATCH,
                 pretrained=False, augment_cfg=None, sources=None, cache=True):
        data_dir = Path(data_dir)
        df = pd.read_csv(data_dir / "splits.csv")
        df = df[df["split"] == split]
        if sources is not None:
            df = df[df["source"].isin(sources)]
        if len(df) == 0:
            raise ValueError("no images for split=%r sources=%r" % (split, sources))
        unknown = set(df["label"]) - set(LABELS)
        if unknown:
            raise ValueError("unknown labels in splits.csv: %s" % sorted(unknown))

        self.df = df.reset_index(drop=True)
        self.paths = [data_dir / p for p in self.df["filepath"]]
        self.targets = self.df["label"].map(LABEL_TO_IDX).to_numpy()
        self.split, self.size, self.pretrained = split, size, pretrained
        self.augment_cfg = augment_cfg
        self.cache = {} if cache else None

    def __len__(self):
        return len(self.df)

    def _square(self, i):
        if self.cache is not None and i in self.cache:
            return self.cache[i]
        sq = clean_character(load_gray(self.paths[i]))
        if self.cache is not None:
            self.cache[i] = sq
        return sq

    def __getitem__(self, i):
        sq = self._square(i)
        if self.augment_cfg is not None and self.augment_cfg.enabled:
            rng = np.random.default_rng(int(torch.randint(0, 2**31 - 1, (1,))))
            sq = augment(sq, self.size, self.augment_cfg, rng)
        x = to_model_input(sq, self.size, self.pretrained)
        return torch.from_numpy(x), int(self.targets[i])

    def class_counts(self):
        return np.bincount(self.targets, minlength=len(LABELS))


def make_loaders(data_dir=DATA_DIR, size=SIZE_SCRATCH, pretrained=False,
                 batch_size=32, augment_cfg="default", train_sources=None,
                 num_workers=0, seed=42):
    if augment_cfg == "default":
        augment_cfg = AugmentConfig()
    common = dict(data_dir=data_dir, size=size, pretrained=pretrained)
    sets = {
        "train": AksaraDataset("train", augment_cfg=augment_cfg,
                               sources=train_sources, **common),
        "val": AksaraDataset("val", **common),
        "test": AksaraDataset("test", **common),
    }
    g = torch.Generator()
    g.manual_seed(seed)
    loaders = {}
    for name, ds in sets.items():
        loaders[name] = DataLoader(
            ds, batch_size=batch_size, shuffle=(name == "train"),
            generator=g if name == "train" else None,
            num_workers=num_workers, persistent_workers=num_workers > 0,
            pin_memory=torch.cuda.is_available())
    return loaders


if __name__ == "__main__":
    import argparse
    import time

    p = argparse.ArgumentParser(description="Sanity check for the data loaders.")
    p.add_argument("--size", type=int, default=SIZE_SCRATCH)
    p.add_argument("--pretrained", action="store_true")
    p.add_argument("--batch_size", type=int, default=32)
    p.add_argument("--train_sources", nargs="*", default=None,
                   help="e.g. --train_sources digital")
    a = p.parse_args()

    torch.manual_seed(42)
    loaders = make_loaders(size=a.size, pretrained=a.pretrained,
                           batch_size=a.batch_size, train_sources=a.train_sources)
    for name, dl in loaders.items():
        ds = dl.dataset
        src = ds.df["source"].value_counts().to_dict()
        counts = ds.class_counts()
        print("%-5s %4d images  %s  per class %d-%d  augment=%s"
              % (name, len(ds), src, counts.min(), counts.max(),
                 ds.augment_cfg is not None and ds.augment_cfg.enabled))

    x, y = next(iter(loaders["train"]))
    print("batch x", tuple(x.shape), x.dtype, "range [%.2f, %.2f]"
          % (x.min().item(), x.max().item()), "| y", tuple(y.shape), y.dtype)
    print("labels in batch:", [LABELS[i] for i in y[:8].tolist()], "...")

    for epoch in (1, 2):
        t = time.time()
        for _ in loaders["train"]:
            pass
        print("train epoch %d: %.1f s" % (epoch, time.time() - t))
