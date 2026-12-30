"""CivicAI YOLOv11n Road Damage Detection Microservice (FastAPI).

Loads the user's real trained Ultralytics YOLOv11 weights (`best.pt`) and performs
real inference on uploaded road photographs. Never fabricates or simulates detections,
and never falls back to a generic pretrained model when `best.pt` is missing.
"""

from __future__ import annotations

import io
import os
import secrets
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError

# ---- Configuration (from environment variables) ----
MODEL_PATH = Path(os.getenv("YOLO_MODEL_PATH", "./models/best.pt")).resolve()
API_KEY = os.getenv("YOLO_API_KEY", "").strip()
DEFAULT_CONF = float(os.getenv("YOLO_CONF_THRESHOLD", "0.25"))
DEFAULT_IOU = float(os.getenv("YOLO_IOU_THRESHOLD", "0.45"))
IMAGE_SIZE = int(os.getenv("YOLO_IMAGE_SIZE", "640"))
MAX_UPLOAD_BYTES = int(os.getenv("YOLO_MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}

# Reported training metadata from the model author (informational only).
TRAINING_METADATA: Dict[str, Any] = {
    "architecture": "YOLOv11n",
    "trained_image_size": 640,
    "epochs": 28,
    "early_stopping": True,
    "dataset": "Roboflow Road Damage Dataset (10 classes)",
    "reported_val_map50": 0.308,
    "reported_val_map50_95": 0.146,
    "reported_pothole_val_map50": 0.511,
}

# ---- Lazy/Startup Model State ----
_model = None
_model_error: Optional[str] = None
_class_names: Dict[int, str] = {}


def load_model() -> None:
    """Attempt to load the trained YOLOv11 best.pt weights from disk."""
    global _model, _model_error, _class_names

    _model = None
    _class_names = {}

    if not MODEL_PATH.exists():
        _model_error = (
            f"Model file not found at '{MODEL_PATH}'. "
            "Upload your trained best.pt file to yolo-service/models/best.pt "
            "(or set YOLO_MODEL_PATH) and restart the service."
        )
        return

    if not MODEL_PATH.is_file():
        _model_error = f"Configured YOLO_MODEL_PATH '{MODEL_PATH}' is not a regular file."
        return

    try:
        from ultralytics import YOLO  # Imported here so /health works even during diagnostics

        loaded = YOLO(str(MODEL_PATH))
        raw_names = getattr(loaded, "names", {})
        if isinstance(raw_names, dict):
            _class_names = {int(k): str(v) for k, v in raw_names.items()}
        elif isinstance(raw_names, list):
            _class_names = {idx: str(name) for idx, name in enumerate(raw_names)}
        else:
            _class_names = {}

        _model = loaded
        _model_error = None
    except Exception as exc:  # pragma: no cover - runtime dependency/file errors
        _model = None
        _class_names = {}
        _model_error = f"Failed to load YOLOv11 weights from '{MODEL_PATH}': {exc}"


def verify_api_key(x_api_key: Optional[str]) -> None:
    """Enforce optional shared secret header using constant-time comparison."""
    if not API_KEY:
        return
    if not x_api_key or not secrets.compare_digest(x_api_key.strip(), API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")


def get_model_info() -> Dict[str, Any]:
    return {
        "model_file": MODEL_PATH.name,
        "architecture": TRAINING_METADATA["architecture"],
        "image_size": IMAGE_SIZE,
        "num_classes": len(_class_names) if _model is not None else None,
        "classes": [
            {"id": cid, "name": cname} for cid, cname in sorted(_class_names.items())
        ],
        "training_metadata": TRAINING_METADATA,
    }


app = FastAPI(
    title="CivicAI YOLOv11 Road Damage Detection Service",
    description="Real Ultralytics YOLOv11n inference API for CivicAI road damage reporting.",
    version="1.0.0",
)

# Restrict CORS strictly to explicitly configured origins (server-to-server Express calls need none).
cors_origins_env = os.getenv("YOLO_ALLOWED_ORIGINS", "").strip()
if cors_origins_env:
    origins = [origin.strip() for origin in cors_origins_env.split(",") if origin.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-API-Key"],
    )


@app.on_event("startup")
def on_startup() -> None:
    load_model()


@app.get("/")
def root() -> Dict[str, Any]:
    return {
        "service": "civicai-yolo11",
        "model_loaded": _model is not None,
        "model_file": MODEL_PATH.name,
        "docs": "/docs",
        "health": "/health",
        "classes": "/classes",
        "predict": "/predict",
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok" if _model is not None else "model_missing",
        "service": "civicai-yolo11",
        "model_loaded": _model is not None,
        "model_file": MODEL_PATH.name,
        "num_classes": len(_class_names) if _model is not None else None,
        "classes": [name for _, name in sorted(_class_names.items())],
        "image_size": IMAGE_SIZE,
        "error": _model_error,
    }


@app.get("/classes")
def list_classes() -> Dict[str, Any]:
    if _model is None:
        raise HTTPException(
            status_code=503,
            detail=_model_error or "YOLOv11 model is not loaded yet.",
        )
    return {
        "model_loaded": True,
        "model_file": MODEL_PATH.name,
        "num_classes": len(_class_names),
        "classes": [
            {"id": cid, "name": cname} for cid, cname in sorted(_class_names.items())
        ],
    }


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    conf: Optional[float] = Query(default=None, ge=0.05, le=0.95),
    iou: Optional[float] = Query(default=None, ge=0.1, le=0.95),
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
) -> Dict[str, Any]:
    verify_api_key(x_api_key)

    if _model is None:
        raise HTTPException(
            status_code=503,
            detail=_model_error or "YOLOv11 model is not loaded. Upload best.pt and restart.",
        )

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type '{content_type}'. Use JPG, PNG, or WebP.",
        )

    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Image exceeds maximum upload limit of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )

    try:
        pil_image = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="Could not decode uploaded image file.")

    img_w, img_h = pil_image.size
    conf_val = max(0.05, min(0.95, conf if conf is not None else DEFAULT_CONF))
    iou_val = max(0.1, min(0.95, iou if iou is not None else DEFAULT_IOU))

    started = time.perf_counter()
    try:
        results = _model.predict(
            source=pil_image,
            imgsz=IMAGE_SIZE,
            conf=conf_val,
            iou=iou_val,
            verbose=False,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"YOLOv11 inference failed: {exc}")

    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)

    detections: List[Dict[str, Any]] = []
    if results and len(results) > 0:
        boxes = results[0].boxes
        if boxes is not None and len(boxes) > 0:
            xyxy_list = boxes.xyxy.tolist()
            conf_list = boxes.conf.tolist()
            cls_list = boxes.cls.tolist()
            for coords, score, cls_idx in zip(xyxy_list, conf_list, cls_list):
                cid = int(cls_idx)
                cname = _class_names.get(cid, f"class_{cid}")
                x1, y1, x2, y2 = [float(v) for v in coords]
                x1_clamped = max(0.0, min(float(img_w), x1))
                y1_clamped = max(0.0, min(float(img_h), y1))
                x2_clamped = max(0.0, min(float(img_w), x2))
                y2_clamped = max(0.0, min(float(img_h), y2))

                detections.append(
                    {
                        "class_id": cid,
                        "class_name": cname,
                        "confidence": round(float(score), 4),
                        "bbox": {
                            "x1": round(x1_clamped, 1),
                            "y1": round(y1_clamped, 1),
                            "x2": round(x2_clamped, 1),
                            "y2": round(y2_clamped, 1),
                        },
                        "bbox_normalized": {
                            "x1": round(x1_clamped / img_w, 4) if img_w else 0.0,
                            "y1": round(y1_clamped / img_h, 4) if img_h else 0.0,
                            "x2": round(x2_clamped / img_w, 4) if img_w else 0.0,
                            "y2": round(y2_clamped / img_h, 4) if img_h else 0.0,
                        },
                    }
                )

    detections.sort(key=lambda item: item["confidence"], reverse=True)

    return {
        "status": "ok",
        "image_width": img_w,
        "image_height": img_h,
        "inference_time_ms": elapsed_ms,
        "confidence_threshold": conf_val,
        "iou_threshold": iou_val,
        "detection_count": len(detections),
        "detections": detections,
        "model_info": get_model_info(),
    }
