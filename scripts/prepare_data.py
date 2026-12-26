import shutil
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "dataset" / "dataset_raw" / "sandhangan" / "aksara_jawa_kombinasi_sandangan"
OUT = ROOT / "dataset" / "data_sandhangan"

rows = []
for f in sorted(RAW.rglob("*")):
    if f.suffix.lower() in {".png", ".jpg", ".jpeg"}:
        label = f.parent.name
        rel = Path("images") / label / f"{len(rows):06d}{f.suffix.lower()}"
        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, OUT / rel)
        rows.append({"filepath": rel.as_posix(), "label": label,
                     "source": "sandhangan", "original_path": str(f)})

df = pd.DataFrame(rows)
print(len(df), "gambar,", df["label"].nunique(), "kelas")

train, rest = train_test_split(df, test_size=0.2, stratify=df["label"], random_state=42)
val, test = train_test_split(rest, test_size=0.5, stratify=rest["label"], random_state=42)
out = pd.concat([train.assign(split="train"), val.assign(split="val"), test.assign(split="test")])
out.to_csv(OUT / "metadata.csv", index=False)
out.to_csv(OUT / "splits.csv", index=False)