import pandas as pd, hashlib
df = pd.read_csv("dataset/data_sandhangan/splits.csv")
t = df[df.split == "test"].original_path.str.replace("\\", "/")
nama = sorted("/".join(p.split("/")[-2:]) for p in t)
print(hashlib.md5("\n".join(nama).encode()).hexdigest())