import time
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import (accuracy_score, confusion_matrix,
                             precision_recall_fscore_support)

try:
    from .dataset import AksaraDataset, DATA_DIR
    from .preprocess import clean_character, load_gray, to_model_input
    from .train import _pyplot, get_device, load_model, show_figure
except ImportError:
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from dataset import AksaraDataset, DATA_DIR
    from preprocess import clean_character, load_gray, to_model_input
    from train import _pyplot, get_device, load_model, show_figure


def predict(model, loader, device=None):
    device = device or next(model.parameters()).device
    model.eval()
    probs, targets = [], []
    with torch.no_grad():
        for x, y in loader:
            probs.append(torch.softmax(model(x.to(device)), dim=1).cpu())
            targets.append(y)
    probs = torch.cat(probs).numpy()
    return probs, probs.argmax(1), torch.cat(targets).numpy()


def compute_metrics(y_true, y_pred, n_classes):
    p, r, f, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=list(range(n_classes)), average="macro", zero_division=0)
    return dict(n=int(len(y_true)), accuracy=float(accuracy_score(y_true, y_pred)),
                precision_macro=float(p), recall_macro=float(r), f1_macro=float(f))


def per_class_table(y_true, y_pred, labels):
    p, r, f, s = precision_recall_fscore_support(
        y_true, y_pred, labels=list(range(len(labels))), zero_division=0)
    return pd.DataFrame(dict(label=labels, precision=p, recall=r, f1=f, support=s))


def top_confusions(cm, labels, k=10):
    off = cm.copy()
    np.fill_diagonal(off, 0)
    pairs = [(labels[i], labels[j], int(off[i, j]))
             for i, j in zip(*np.nonzero(off))]
    df = pd.DataFrame(pairs, columns=["true", "predicted", "count"])
    return df.sort_values("count", ascending=False).head(k).reset_index(drop=True)


def measure_inference_time(model, dataset, n=50, device="cpu"):
    import copy
    device = torch.device(device)
    model = copy.deepcopy(model).to(device).eval()
    idx = list(range(min(n, len(dataset))))
    t = time.perf_counter()
    xs = [to_model_input(clean_character(load_gray(dataset.paths[i])),
                         dataset.size, dataset.pretrained) for i in idx]
    pre_ms = (time.perf_counter() - t) / len(idx) * 1000
    with torch.no_grad():
        for x in xs[:5]:
            model(torch.from_numpy(x)[None].to(device))
        if device.type == "cuda":
            torch.cuda.synchronize()
        t = time.perf_counter()
        for x in xs:
            model(torch.from_numpy(x)[None].to(device))
        if device.type == "cuda":
            torch.cuda.synchronize()
    model_ms = (time.perf_counter() - t) / len(xs) * 1000
    return dict(preprocess_ms=pre_ms, model_ms=model_ms, total_ms=pre_ms + model_ms,
                device=str(device), n_images=len(idx))


def plot_confusion(cm, labels, title="", normalize=False):
    plt = _pyplot()
    data = cm.astype(float)
    if normalize:
        data = data / np.maximum(data.sum(1, keepdims=True), 1)
    fig, ax = plt.subplots(figsize=(9, 8))
    im = ax.imshow(data, cmap="Blues")
    ax.set_xticks(range(len(labels)), labels, rotation=90)
    ax.set_yticks(range(len(labels)), labels)
    ax.set(xlabel="predicted", ylabel="true", title=title)
    thresh = data.max() / 2 if data.max() > 0 else 1
    for i in range(len(labels)):
        for j in range(len(labels)):
            if cm[i, j]:
                txt = "%.2f" % data[i, j] if normalize else str(cm[i, j])
                ax.text(j, i, txt, ha="center", va="center", fontsize=7,
                        color="white" if data[i, j] > thresh else "black")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    fig.tight_layout()
    return fig


def _resolve(source, device):
    if isinstance(source, dict) and "model" in source:
        return source["model"].to(device).eval(), source["config"], source.get("summary")
    model, bundle = load_model(source, device)
    return model, bundle["config"], bundle.get("summary")


def evaluate(source, split="test", data_dir=DATA_DIR, show=True, device=None,
             n_timing=50):
    device = device or get_device()
    model, cfg, summary = _resolve(source, device)
    labels = cfg["labels"]
    ds = AksaraDataset(split, data_dir=data_dir, size=cfg["input_size"],
                       pretrained=cfg["imagenet_norm"])
    loader = torch.utils.data.DataLoader(ds, batch_size=64, shuffle=False)
    probs, preds, targets = predict(model, loader, device)

    top3 = np.argsort(-probs, axis=1)[:, :3]
    pred_df = ds.df[["filepath", "source"]].copy()
    pred_df["true"] = [labels[i] for i in targets]
    pred_df["predicted"] = [labels[i] for i in preds]
    pred_df["correct"] = preds == targets
    pred_df["confidence"] = probs.max(1)
    pred_df["top3"] = [" ".join("%s:%.2f" % (labels[j], probs[i, j]) for j in row)
                       for i, row in enumerate(top3)]

    n_cls = len(labels)
    metrics = {"overall": compute_metrics(targets, preds, n_cls)}
    cm_by_source = {}
    for src in ("digital", "paper"):
        mask = (pred_df["source"] == src).to_numpy()
        if mask.any():
            metrics[src] = compute_metrics(targets[mask], preds[mask], n_cls)
            cm_by_source[src] = confusion_matrix(targets[mask], preds[mask],
                                                 labels=list(range(n_cls)))
    cm = confusion_matrix(targets, preds, labels=list(range(n_cls)))
    timing = measure_inference_time(model, ds, n_timing, "cpu")

    log = cfg.setdefault("evaluations", [])
    log.append(dict(split=split, time=datetime.now().isoformat(timespec="seconds")))
    n_test = sum(1 for e in log if e["split"] == "test")
    if split == "test" and n_test > 1:
        print("note: the test set of '%s' has now been evaluated %d times"
              % (cfg["run_name"], n_test))

    ev = dict(run_name=cfg["run_name"], model_name=cfg["model_name"], split=split,
              metrics=metrics, per_class=per_class_table(targets, preds, labels),
              confusion=cm, confusion_by_source=cm_by_source,
              top_confusions=top_confusions(cm, labels), predictions=pred_df,
              timing=timing, labels=labels, dataset=ds, config=cfg, summary=summary)

    if show:
        title = "%s - %s (acc %.3f, macro-F1 %.3f)" % (
            cfg["run_name"], split, metrics["overall"]["accuracy"],
            metrics["overall"]["f1_macro"])
        print(title)
        print(pd.DataFrame(metrics).T.round(3).to_string())
        print("inference per image: preprocess %.1f ms + model %.1f ms (%s)"
              % (timing["preprocess_ms"], timing["model_ms"], timing["device"]))
        # show_figure(plot_confusion(cm, labels, title))
        print(top_confusions(cm, labels, 20).to_string())
    return ev


evaluate_run = evaluate


def show_errors(ev, n=24, cols=8, source=None, save_path=None):
    plt = _pyplot()
    df = ev["predictions"]
    ds = ev["dataset"]
    wrong = df[~df["correct"]]
    if source is not None:
        wrong = wrong[wrong["source"] == source]
    wrong = wrong.sort_values("confidence", ascending=False).head(n)
    if len(wrong) == 0:
        print("no errors to show")
        return wrong
    rows = int(np.ceil(len(wrong) / cols))
    fig, axes = plt.subplots(rows, cols, figsize=(cols * 1.6, rows * 1.9), squeeze=False)
    for ax in axes.flat:
        ax.axis("off")
    for ax, (i, r) in zip(axes.flat, wrong.iterrows()):
        img = clean_character(load_gray(ds.paths[i]))
        ax.imshow(255 - img, cmap="gray")
        ax.set_title("%s -> %s\n%.2f %s" % (r["true"], r["predicted"], r["confidence"],
                                            r["source"][0]), fontsize=8)
    fig.suptitle("Misclassified (%s, %s), sorted by confidence" % (ev["run_name"], ev["split"]))
    fig.tight_layout()
    show_figure(fig, save_path)
    return wrong


def compare_runs(evals):
    rows = []
    for ev in evals:
        m, s = ev["metrics"], ev.get("summary") or {}
        row = dict(run=ev["run_name"], model=ev["model_name"], split=ev["split"],
                   acc=m["overall"]["accuracy"], f1_macro=m["overall"]["f1_macro"])
        for src in ("digital", "paper"):
            if src in m:
                row["acc_" + src] = m[src]["accuracy"]
                row["f1_" + src] = m[src]["f1_macro"]
        row.update(params=s.get("params_total"), size_mb=s.get("model_size_mb"),
                   best_epoch=s.get("best_epoch"),
                   train_time_min=(s["total_time_s"] / 60) if "total_time_s" in s else None,
                   infer_ms=ev["timing"]["total_ms"])
        rows.append(row)
    return pd.DataFrame(rows)
