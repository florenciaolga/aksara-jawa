import base64
import csv
import io
import os
import sys
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import List, Optional

import cv2
import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))
from models import build_model
from preprocess import clean_character, load_gray, to_model_input

MODEL_PATH = Path(os.environ.get("MODEL_PATH", ROOT / "models" / "final_resnet18.pt"))
FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", ROOT / "app" / "frontend" / "dist"))
FEEDBACK_FILE = Path(os.environ.get("FEEDBACK_FILE", ROOT / "app" / "backend" / "feedback" / "feedback.csv"))
LOW_CONFIDENCE = float(os.environ.get("LOW_CONFIDENCE", 0.5))
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_SIDE = 1024

GLYPHS = {"ha": "ꦲ", "na": "ꦤ", "ca": "ꦕ", "ra": "ꦫ", "ka": "ꦏ", "da": "ꦢ", "ta": "ꦠ",
          "sa": "ꦱ", "wa": "ꦮ", "la": "ꦭ", "pa": "ꦥ", "dha": "ꦝ", "ja": "ꦗ", "ya": "ꦪ",
          "nya": "ꦚ", "ma": "ꦩ", "ga": "ꦒ", "ba": "ꦧ", "tha": "ꦛ", "nga": "ꦔ"}


def load_bundle(path):
    bundle = torch.load(path, map_location="cpu", weights_only=False)
    cfg = bundle["config"]
    model = build_model(cfg["model_name"], num_classes=len(cfg["labels"]),
                        pretrained=False, dropout=cfg.get("dropout", 0.3))
    model.load_state_dict(bundle["state_dict"])
    model.eval()
    return model, cfg, bundle.get("summary") or {}


MODEL, CONFIG, SUMMARY = load_bundle(MODEL_PATH)
LABELS = CONFIG["labels"]
SIZE, PRETRAINED_NORM = CONFIG["input_size"], CONFIG["imagenet_norm"]


def read_image(data: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="File is not a readable image.")
    img = ImageOps.exif_transpose(img)
    if max(img.size) > MAX_SIDE:
        img.thumbnail((MAX_SIDE, MAX_SIDE))
    return img


def png_data_url(gray: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", gray)
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()


def predict_image(img: Image.Image, k: int = 3):
    t0 = time.perf_counter()
    square = clean_character(load_gray(img))
    if not square.any():
        raise HTTPException(status_code=422, detail="No writing found in the image.")
    x = to_model_input(square, SIZE, PRETRAINED_NORM)
    t1 = time.perf_counter()
    with torch.inference_mode():
        probs = torch.softmax(MODEL(torch.from_numpy(x)[None]), dim=1)[0].numpy()
    t2 = time.perf_counter()
    order = np.argsort(-probs)[:k]
    top = [dict(label=LABELS[i], glyph=GLYPHS.get(LABELS[i], ""), prob=float(probs[i]))
           for i in order]
    view = cv2.resize(square, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    return dict(
        prediction=top[0]["label"], glyph=top[0]["glyph"], confidence=top[0]["prob"],
        low_confidence=top[0]["prob"] < LOW_CONFIDENCE, threshold=LOW_CONFIDENCE,
        top=top, processed_image=png_data_url(255 - view),
        timing_ms=dict(preprocess=round((t1 - t0) * 1000, 1),
                       model=round((t2 - t1) * 1000, 1)),
    )


app = FastAPI(title="Aksara Jawa Recognizer", version="1.0")

_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
if _origins:
    app.add_middleware(CORSMiddleware, allow_origins=_origins,
                       allow_methods=["GET", "POST"], allow_headers=["*"])


@app.get("/api/health")
def health():
    return dict(status="ok", model=CONFIG["model_name"], run=CONFIG["run_name"],
                labels=[dict(label=l, glyph=GLYPHS.get(l, "")) for l in LABELS],
                input_size=SIZE, low_confidence_threshold=LOW_CONFIDENCE)


@app.post("/api/predict")
async def predict(image: UploadFile = File(...), source: str = Form("upload")):
    data = await image.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image is larger than 10 MB.")
    if not data:
        raise HTTPException(status_code=400, detail="Empty file.")
    result = predict_image(read_image(data))
    result["source"] = source
    return result


class Feedback(BaseModel):
    source: str = Field(pattern="^(canvas|upload)$")
    prediction: str
    confidence: float = Field(ge=0, le=1)
    is_correct: bool
    correct_label: Optional[str] = None
    top: List[str] = []


_feedback_lock = threading.Lock()
FEEDBACK_COLUMNS = ["time", "source", "prediction", "confidence", "is_correct",
                    "correct_label", "top3", "model"]


@app.post("/api/feedback")
def feedback(fb: Feedback):
    for name in [fb.prediction, fb.correct_label] + fb.top:
        if name is not None and name not in LABELS:
            raise HTTPException(status_code=400, detail="Unknown label: %s" % name)
    correct_label = fb.prediction if fb.is_correct else fb.correct_label
    row = [datetime.now().isoformat(timespec="seconds"), fb.source, fb.prediction,
           round(fb.confidence, 4), fb.is_correct, correct_label or "",
           " ".join(fb.top[:3]), CONFIG["run_name"]]
    with _feedback_lock:
        FEEDBACK_FILE.parent.mkdir(parents=True, exist_ok=True)
        new = not FEEDBACK_FILE.exists()
        with open(FEEDBACK_FILE, "a", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            if new:
                w.writerow(FEEDBACK_COLUMNS)
            w.writerow(row)
    return dict(status="saved")


@app.get("/api/feedback")
def feedback_summary():
    if not FEEDBACK_FILE.exists():
        return dict(total=0, by_source={})
    with open(FEEDBACK_FILE, encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    out = {}
    for src in ("canvas", "upload"):
        r = [x for x in rows if x["source"] == src]
        ok = sum(x["is_correct"] == "True" for x in r)
        out[src] = dict(n=len(r), correct=ok, accuracy=(ok / len(r)) if r else None)
    return dict(total=len(rows), by_source=out)


if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        file = (FRONTEND_DIST / path).resolve()
        if path and file.is_file() and FRONTEND_DIST.resolve() in file.parents:
            return FileResponse(file)
        return FileResponse(FRONTEND_DIST / "index.html")
