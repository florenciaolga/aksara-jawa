import csv
import hashlib
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
D1_DIR = ROOT / "dataset" / "dataset_raw" / "phiard aksara jawa" / "v3" / "v3"
D2_DIR = ROOT / "dataset" / "dataset_raw" / "dataset2" / "dataset"
OUT = ROOT / "dataset" / "data_clean"

AUG_SUFFIXES = {"b", "r5", "r10", "rm5", "rm10"}
LABELS = ["ha", "na", "ca", "ra", "ka", "da", "ta", "sa", "wa", "la", "pa", "dha", "ja", "ya", "nya", "ma", "ga", "ba", "tha", "nga"]
NEAR_DUP_MAX_DIST = 4

SEED = 42
SIZES = {"digital": (66, 66), "paper": (75, 75)}  # (n_val, n_test) per source


def is_augmented(path):
    parts = path.stem.split(".")
    return len(parts) >= 2 and parts[-1] in AUG_SUFFIXES


def writer_tag(path):
    parts = path.stem.split(".")
    return parts[1] if len(parts) >= 2 else "unknown"


def dhash(img, size=8):
    g = img.convert("L").resize((size + 1, size), Image.BILINEAR)
    a = np.asarray(g, dtype=np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    return np.packbits(bits) 


def collect():
    rows = []
    for split in ("train", "val"):
        for label_dir in sorted((D1_DIR / split).iterdir()):
            if not label_dir.is_dir():
                continue
            for f in sorted(label_dir.iterdir()):
                if f.is_file() and not is_augmented(f):
                    rows.append({"src": f, "label": label_dir.name,
                                 "source": "digital", "d1_split": split,
                                 "writer_tag": writer_tag(f),
                                 "out_name": "d1_" + f.name})
    for label_dir in sorted(D2_DIR.iterdir()):
        if not label_dir.is_dir():
            continue
        for f in sorted(label_dir.iterdir()):
            if f.is_file():
                rows.append({"src": f, "label": label_dir.name,
                             "source": "paper", "d1_split": "",
                             "writer_tag": "unknown",
                             "out_name": "d2_" + f.name})
    return rows


def audit_and_copy():
    rows = collect()
    report = []
    broken, hashes = [], []

    unknown_labels = sorted({r["label"] for r in rows} - set(LABELS))
    seen = Counter((r["label"], r["out_name"]) for r in rows)
    collisions = [k for k, v in seen.items() if v > 1]

    for r in rows:
        data = r["src"].read_bytes()
        r["md5"] = hashlib.md5(data).hexdigest()
        try:
            with Image.open(r["src"]) as im:
                im.load()
                r["width"], r["height"], r["mode"] = im.width, im.height, im.mode
                hashes.append(dhash(im))
        except Exception as e:  
            broken.append((r["src"], repr(e)))
            r["width"] = r["height"] = r["mode"] = ""
            hashes.append(None)

    by_md5 = defaultdict(list)
    for r in rows:
        by_md5[r["md5"]].append(r)
    exact_dups = [g for g in by_md5.values() if len(g) > 1]

    ok = [i for i, h in enumerate(hashes) if h is not None]
    H = np.unpackbits(np.stack([hashes[i] for i in ok]), axis=1).astype(np.uint8)
    near = []
    for a in range(len(ok)):
        d = (H[a + 1:] != H[a]).sum(axis=1)
        for off in np.nonzero(d <= NEAR_DUP_MAX_DIST)[0]:
            i, j = ok[a], ok[a + 1 + off]
            if rows[i]["md5"] != rows[j]["md5"]:
                near.append((rows[i], rows[j], int(d[off])))

    for r in rows:
        dst = OUT / "images" / r["label"] / r["out_name"]
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(r["src"], dst)
        r["filepath"] = dst.relative_to(OUT).as_posix()
        r["original_path"] = r["src"].relative_to(ROOT).as_posix()

    cols = ["filepath", "label", "source", "writer_tag", "d1_split",
            "width", "height", "mode", "md5", "original_path"]
    with open(OUT / "metadata.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)

    with open(OUT / "near_duplicates.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["file_a", "label_a", "file_b", "label_b", "dhash_distance"])
        for a, b, d in near:
            w.writerow([a["filepath"], a["label"], b["filepath"], b["label"], d])

    src_count = Counter(r["source"] for r in rows)
    report.append("Total images: %d" % len(rows))
    report.append("  digital (D1): %d" % src_count["digital"])
    report.append("  paper   (D2): %d" % src_count["paper"])
    report.append("")
    report.append("Per class (digital / paper / total):")
    per = Counter((r["label"], r["source"]) for r in rows)
    for lab in LABELS:
        dg, pp = per[(lab, "digital")], per[(lab, "paper")]
        report.append("  %-4s %3d / %3d / %3d" % (lab, dg, pp, dg + pp))
    report.append("")
    report.append("D1 writer tags (from file names):")
    for tag, n in Counter(r["writer_tag"] for r in rows
                          if r["source"] == "digital").most_common():
        report.append("  %-10s %d" % (tag, n))
    report.append("")
    report.append("Unknown label folders: %s" % (unknown_labels or "none"))
    report.append("File name collisions: %s" % (collisions or "none"))
    report.append("Broken files: %d" % len(broken))
    for p, e in broken:
        report.append("  %s  %s" % (p, e))
    report.append("Exact duplicate groups (same bytes): %d" % len(exact_dups))
    for g in exact_dups:
        report.append("  " + " | ".join(r["filepath"] for r in g))
    report.append("Near-duplicate pairs (dHash distance <= %d): %d  -> near_duplicates.csv"
                  % (NEAR_DUP_MAX_DIST, len(near)))
    cross = sum(1 for a, b, _ in near if a["source"] != b["source"])
    diff_label = sum(1 for a, b, _ in near if a["label"] != b["label"])
    report.append("  of which across sources: %d, with different labels: %d"
                  % (cross, diff_label))

    text = "\n".join(report)
    (OUT / "audit_report.txt").write_text(text + "\n", encoding="utf-8")
    print(text)


def make_splits(meta_path, out_path):
    meta = pd.read_csv(meta_path)
    parts = []
    for source, (n_val, n_test) in SIZES.items():
        df = meta[meta["source"] == source]
        rest, test = train_test_split(df, test_size=n_test, stratify=df["label"],
                                      random_state=SEED)
        train, val = train_test_split(rest, test_size=n_val, stratify=rest["label"],
                                      random_state=SEED)
        parts += [train.assign(split="train"), val.assign(split="val"),
                  test.assign(split="test")]

    out = pd.concat(parts).sort_values(["split", "label", "source", "filepath"])
    assert out["filepath"].is_unique and len(out) == len(meta)
    out.to_csv(out_path, index=False)

    print(pd.crosstab(out["split"], out["source"], margins=True), "\n")
    print(pd.crosstab(out["label"], out["split"]).T, "\n")
    print("OK: no image in more than one split ->", out_path)
    return out


def main():
    if OUT.exists():
        print("data_clean/ already exists: skipping audit and copy, only making splits.")
    else:
        audit_and_copy()
    make_splits(OUT / "metadata.csv", OUT / "splits.csv")


if __name__ == "__main__":
    main()
