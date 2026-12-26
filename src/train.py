import copy
import json
import random
import time
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.metrics import f1_score

try:
    from .augment import AugmentConfig
    from .dataset import LABELS, make_loaders
    from .models import build_model, count_params, expected_input, freeze_bn_stats, model_size_mb
except ImportError:
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from augment import AugmentConfig
    from dataset import LABELS, make_loaders
    from models import build_model, count_params, expected_input, freeze_bn_stats, model_size_mb


def set_seed(seed=42):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


def get_device():
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def make_optimizer(model, name="adam", lr=1e-3, weight_decay=0.0):
    params = [p for p in model.parameters() if p.requires_grad]
    name = name.lower()
    if name == "adam":
        return torch.optim.Adam(params, lr=lr, weight_decay=weight_decay)
    if name == "adamw":
        return torch.optim.AdamW(params, lr=lr, weight_decay=weight_decay)
    if name == "sgd":
        return torch.optim.SGD(params, lr=lr, momentum=0.9, weight_decay=weight_decay)
    raise ValueError("optimizer must be adam, adamw or sgd, got %r" % name)


def make_scheduler(optimizer, name, epochs, monitor):
    if name is None:
        return None
    if name == "plateau":
        mode = "min" if monitor == "val_loss" else "max"
        return torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer, mode=mode,
                                                          factor=0.5, patience=3)
    if name == "cosine":
        return torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    raise ValueError("scheduler must be None, 'plateau' or 'cosine', got %r" % name)


def run_epoch(model, loader, criterion, device, optimizer=None):
    training = optimizer is not None
    if training:
        model.train()
        freeze_bn_stats(model)
    else:
        model.eval()
    total_loss, preds, targets = 0.0, [], []
    with torch.set_grad_enabled(training):
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            logits = model(x)
            loss = criterion(logits, y)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            total_loss += loss.item() * len(y)
            preds.append(logits.argmax(1).cpu())
            targets.append(y.cpu())
    preds, targets = torch.cat(preds).numpy(), torch.cat(targets).numpy()
    n = len(targets)
    return (total_loss / n, float((preds == targets).mean()),
            float(f1_score(targets, preds, average="macro", zero_division=0)))


def _in_notebook():
    try:
        from IPython import get_ipython
        return get_ipython() is not None and "IPKernelApp" in get_ipython().config
    except Exception:
        return False


def _pyplot():
    import matplotlib
    if not _in_notebook():
        matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    return plt


def show_figure(fig, save_path=None):
    plt = _pyplot()
    if save_path is not None:
        Path(save_path).parent.mkdir(parents=True, exist_ok=True)
        fig.savefig(save_path, dpi=150, bbox_inches="tight")
    if _in_notebook():
        from IPython.display import display
        display(fig)
    plt.close(fig)


def plot_history(history, title=""):
    plt = _pyplot()
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4))
    ep = history["epoch"]
    ax1.plot(ep, history["train_loss"], label="train")
    ax1.plot(ep, history["val_loss"], label="val")
    ax1.set(xlabel="epoch", ylabel="cross-entropy loss", title="Loss")
    ax2.plot(ep, history["train_acc"], label="train")
    ax2.plot(ep, history["val_acc"], label="val")
    ax2.set(xlabel="epoch", ylabel="accuracy", title="Accuracy", ylim=(0, 1.02))
    best = history.attrs.get("best_epoch")
    for ax in (ax1, ax2):
        if best:
            ax.axvline(best, color="grey", ls="--", lw=1, label="best epoch")
        ax.grid(alpha=0.3)
        ax.legend()
    fig.suptitle(title)
    fig.tight_layout()
    return fig


MONITORS = ("val_f1", "val_acc", "val_loss")


def _is_better(row, best_row, monitor):
    if best_row is None:
        return True
    if monitor == "val_loss":
        return row["val_loss"] < best_row["val_loss"]
    if row[monitor] != best_row[monitor]:
        return row[monitor] > best_row[monitor]
    return row["val_loss"] < best_row["val_loss"]


def train_model(model, loaders, lr=1e-3, epochs=50, optimizer="adam",
                weight_decay=0.0, scheduler=None, monitor="val_f1",
                patience=10, label_smoothing=0.0, device=None, title="",
                verbose=True):
    if monitor not in MONITORS:
        raise ValueError("monitor must be one of %s" % (MONITORS,))
    device = device or get_device()
    model.to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=label_smoothing)
    opt = make_optimizer(model, optimizer, lr, weight_decay)
    sched = make_scheduler(opt, scheduler, epochs, monitor)

    rows, best_row, best_epoch, best_state, bad_epochs = [], None, 0, None, 0
    t_start = time.time()
    for epoch in range(1, epochs + 1):
        t0 = time.time()
        lr_now = opt.param_groups[0]["lr"]
        tr_loss, tr_acc, tr_f1 = run_epoch(model, loaders["train"], criterion, device, opt)
        va_loss, va_acc, va_f1 = run_epoch(model, loaders["val"], criterion, device)
        row = dict(epoch=epoch, train_loss=tr_loss, train_acc=tr_acc, train_f1=tr_f1,
                   val_loss=va_loss, val_acc=va_acc, val_f1=va_f1, lr=lr_now,
                   epoch_time_s=time.time() - t0)
        rows.append(row)

        value = row[monitor]
        improved = _is_better(row, best_row, monitor)
        if improved:
            best_row, best_epoch, bad_epochs = row, epoch, 0
            best_state = copy.deepcopy(model.state_dict())
        else:
            bad_epochs += 1
        if verbose:
            print("epoch %3d | train loss %.4f acc %.3f | val loss %.4f acc %.3f f1 %.3f"
                  " | lr %.1e | %.1fs%s" % (epoch, tr_loss, tr_acc, va_loss, va_acc,
                                             va_f1, lr_now, row["epoch_time_s"],
                                             "  *best" if improved else ""))
        if sched is not None:
            sched.step(value) if scheduler == "plateau" else sched.step()
        if patience is not None and bad_epochs >= patience:
            if verbose:
                print("early stopping: no improvement in %s for %d epochs" % (monitor, patience))
            break

    history = pd.DataFrame(rows)
    history.attrs["best_epoch"] = best_epoch
    model.load_state_dict(best_state)
    if verbose:
        show_figure(plot_history(history, title))

    best = history[history["epoch"] == best_epoch].iloc[0]
    info = dict(best_epoch=int(best_epoch), epochs_run=len(history),
                stopped_early=len(history) < epochs,
                best_val_loss=float(best["val_loss"]), best_val_acc=float(best["val_acc"]),
                best_val_f1=float(best["val_f1"]),
                train_acc_at_best=float(best["train_acc"]),
                total_time_s=time.time() - t_start,
                mean_epoch_time_s=float(history["epoch_time_s"].mean()),
                device=str(device))
    return history, info


def run_experiment(model_name, run_name=None, *, pretrained=True, freeze_backbone=False,
                   dropout=0.3, augment=False, train_sources=None, batch_size=32,
                   lr=1e-3, epochs=50, optimizer="adam", weight_decay=0.0,
                   scheduler=None, monitor="val_f1", patience=10,
                   label_smoothing=0.0, seed=42, data_dir=None, notes="",
                   verbose=True):
    set_seed(seed)
    size, channels, imagenet_norm = expected_input(model_name)
    if augment is True:
        aug_cfg = AugmentConfig()
    elif augment is False or augment is None:
        aug_cfg = None
    else:
        aug_cfg = augment

    loader_kwargs = dict(size=size, pretrained=imagenet_norm, batch_size=batch_size,
                         augment_cfg=aug_cfg, train_sources=train_sources, seed=seed)
    if data_dir is not None:
        loader_kwargs["data_dir"] = data_dir
    loaders = make_loaders(**loader_kwargs)
    model = build_model(model_name, num_classes=len(LABELS), pretrained=pretrained,
                        freeze_backbone=freeze_backbone, dropout=dropout)

    name = run_name or model_name
    total, trainable = count_params(model)
    config = dict(
        run_name=name, model_name=model_name, notes=notes,
        pretrained=pretrained if model_name != "baseline_cnn" else False,
        freeze_backbone=freeze_backbone if model_name != "baseline_cnn" else False,
        dropout=dropout, input_size=size, input_channels=channels,
        imagenet_norm=imagenet_norm,
        augment=None if aug_cfg is None else vars(aug_cfg),
        train_sources=train_sources, batch_size=batch_size, lr=lr, epochs=epochs,
        optimizer=optimizer, weight_decay=weight_decay, scheduler=scheduler,
        monitor=monitor, patience=patience, label_smoothing=label_smoothing,
        seed=seed, labels=LABELS,
        n_train=len(loaders["train"].dataset), n_val=len(loaders["val"].dataset),
        params_total=total, params_trainable=trainable,
        model_size_mb=round(model_size_mb(model), 2),
        torch_version=torch.__version__,
        started=datetime.now().isoformat(timespec="seconds"),
    )
    if verbose:
        print("run: %s | model %s | params %s (trainable %s) | train %d, val %d images"
              % (name, model_name, format(total, ","), format(trainable, ","),
                 config["n_train"], config["n_val"]))

    history, info = train_model(model, loaders, lr=lr, epochs=epochs,
                                optimizer=optimizer, weight_decay=weight_decay,
                                scheduler=scheduler, monitor=monitor, patience=patience,
                                label_smoothing=label_smoothing, title=name,
                                verbose=verbose)
    summary = dict(run_name=name, model_name=model_name, **info,
                   params_total=total, params_trainable=trainable,
                   model_size_mb=config["model_size_mb"])
    if verbose:
        print("best epoch %d: val loss %.4f, val acc %.3f, val F1 %.3f | %.0f s total"
              % (info["best_epoch"], info["best_val_loss"], info["best_val_acc"],
                 info["best_val_f1"], info["total_time_s"]))
    return dict(history=history, summary=summary, config=config, model=model)


def summarize_runs(runs):
    rows = []
    for r in runs:
        s, c = r["summary"], r["config"]
        rows.append(dict(run=s["run_name"], changed=c.get("notes", ""),
                         model=s["model_name"], lr=c["lr"],
                         augment=c["augment"] is not None,
                         frozen=c["freeze_backbone"], train_sources=c["train_sources"],
                         best_epoch=s["best_epoch"], epochs_run=s["epochs_run"],
                         train_acc=s["train_acc_at_best"], val_acc=s["best_val_acc"],
                         val_f1=s["best_val_f1"], val_loss=s["best_val_loss"],
                         gap=s["train_acc_at_best"] - s["best_val_acc"],
                         params_trainable=s["params_trainable"],
                         time_min=s["total_time_s"] / 60))
    return pd.DataFrame(rows)


def best_run(runs, by="val_f1"):
    key = {"val_f1": "best_val_f1", "val_acc": "best_val_acc"}[by]
    return max(runs, key=lambda r: (r["summary"][key], -r["summary"]["best_val_loss"]))


def plot_compare(runs, metrics=("val_loss", "val_f1"), title=""):
    plt = _pyplot()
    fig, axes = plt.subplots(1, len(metrics), figsize=(5.5 * len(metrics), 4), squeeze=False)
    for ax, metric in zip(axes[0], metrics):
        for r in runs:
            h = r["history"]
            ax.plot(h["epoch"], h[metric], label=r["summary"]["run_name"])
        ax.set(xlabel="epoch", ylabel=metric, title=metric)
        ax.grid(alpha=0.3)
        ax.legend()
    fig.suptitle(title)
    fig.tight_layout()
    show_figure(fig)
    return fig


def save_model(res, path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    torch.save(dict(state_dict={k: v.cpu() for k, v in res["model"].state_dict().items()},
                    config=res["config"], summary=res.get("summary"),
                    history=res["history"].to_dict("list") if "history" in res else None),
               path)
    print("saved", path)
    return path


def load_model(path, device=None):
    device = device or get_device()
    bundle = torch.load(path, map_location=device, weights_only=False)
    cfg = bundle["config"]
    model = build_model(cfg["model_name"], num_classes=len(cfg["labels"]),
                        pretrained=False, dropout=cfg.get("dropout", 0.3))
    model.load_state_dict(bundle["state_dict"])
    return model.to(device).eval(), bundle
