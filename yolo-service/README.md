# CivicAI YOLOv11n Road Damage Detection Service

This standalone Python **FastAPI** backend loads your real trained `best.pt` weights (YOLOv11n, `640×640`, 10 Roboflow Road Damage classes) and returns exact class names, confidence scores, and bounding box coordinates.

It reads **all 10 class names directly from `best.pt`** (`model.names`) so it always matches your actual dataset—no hardcoded or fake labels.

## Where to place `best.pt`

Copy your trained weights file to:

```text
yolo-service/models/best.pt
```

If `best.pt` is missing, `GET /health` reports `model_loaded: false` and `POST /predict` returns HTTP `503` instead of faking results.

## Option A: Run locally on your computer

1. Open a terminal inside `yolo-service/`.
2. Create a virtual environment and activate it:
   - Windows (PowerShell): `python -m venv .venv && .venv\Scripts\Activate.ps1`
   - Mac/Linux: `python3 -m venv .venv && source .venv/bin/activate`
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the server:
   ```bash
   uvicorn app:app --host 0.0.0.0 --port 8000
   ```
5. Test it in your browser:
   - Health check: `http://localhost:8000/health`
   - All 10 class names: `http://localhost:8000/classes`
   - Interactive upload tester: `http://localhost:8000/docs`

## Option B: Deploy to Render (Beginner-Friendly Cloud Option)

1. Push your project (including `yolo-service/models/best.pt`) to GitHub.
   - Note: YOLOv11n `best.pt` is usually ~5–6 MB, well under GitHub's 100 MB limit.
2. Create a free account at [render.com](https://render.com) → **New +** → **Web Service**.
3. Connect your GitHub repository.
4. Set these exact settings:
   - **Root Directory:** `yolo-service`
   - **Runtime:** `Docker`
   - **Instance Type:** Starter or Free (note: free instances sleep after inactivity, so the first prediction can take 30–60 seconds to wake up).
5. Under **Environment Variables**, add:
   - `YOLO_MODEL_PATH` = `/app/models/best.pt`
   - `YOLO_API_KEY` = *(any strong random secret you generate — copy the same value to CivicAI)*
6. Click **Create Web Service** and wait for the build to finish.
7. Copy your live URL (for example `https://civicai-yolo.onrender.com`).
8. Visit `https://civicai-yolo.onrender.com/health` in your browser and confirm `"model_loaded": true` and `"num_classes": 10`.

## Option C: Connect to CivicAI (Node.js Express backend)

In your CivicAI **Settings → Secrets** (or server `.env` file), add:

```env
YOLO_SERVICE_URL="https://civicai-yolo.onrender.com"
YOLO_SERVICE_API_KEY="the-same-secret-you-set-on-render"
```

Never put `YOLO_SERVICE_API_KEY` in any `VITE_` variable—it stays strictly on the backend!
