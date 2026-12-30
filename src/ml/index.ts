import type { ComplaintCategory, ComplaintSeverity } from '../types/civic';
import { calculateHaversineDistanceMeters } from '../lib/similarity';

export { calculateHaversineDistanceMeters };

export interface MLModuleMetadata {
  id: 'cv-detection' | 'severity-prediction' | 'duplicate-detection' | 'before-after-verification';
  title: string;
  implementationStatus: 'live_api' | 'hybrid_live' | 'not_implemented';
  statusLabel: string;
  purpose: string;
  recommendedModels: string[];
  recommendedDatasets: string[];
  requiredApisOrInfra: string[];
  expectedEndpoint: string;
  modulePath: string;
  notes: string;
}

export interface CVDetectionResult {
  status: 'not_implemented';
  detectedIssues: Array<{
    label: ComplaintCategory;
    confidence: number;
    boundingBox?: [number, number, number, number];
  }>;
  modelVersion: null;
  reason: string;
}

export interface SeverityPredictionResult {
  status: 'not_implemented';
  predictedSeverity: ComplaintSeverity | null;
  confidence: number | null;
  featureContributions: Record<string, number>;
  reason: string;
}

export interface DuplicateCheckResult {
  status: 'not_implemented';
  candidates: Array<{
    complaintId: string;
    distanceMeters: number;
    textSimilarity: number | null;
    imageSimilarity: number | null;
    combinedScore: number | null;
  }>;
  reason: string;
}

export interface BeforeAfterComparisonResult {
  status: 'not_implemented';
  apparentResolutionScore: number | null;
  changeDetected: boolean | null;
  ssimScore: number | null;
  reason: string;
}

/**
 * Integration Stub 1: Custom Trained Object-Detection Service (YOLOv11n)
 * - Live multimodal image classification runs via Gemini (`POST /api/ai/analyze-image`).
 * - Real YOLOv11 bounding-box inference runs via Python FastAPI (`yolo-service/app.py`)
 *   proxied securely by Express (`POST /api/ml/detect-road-damage`) once `best.pt` is
 *   uploaded and `YOLO_SERVICE_URL` is configured server-side.
 */
export async function detectCivicIssueFromImage(_imageDataUrl: string): Promise<CVDetectionResult> {
  return {
    status: 'not_implemented',
    detectedIssues: [],
    modelVersion: null,
    reason:
      'Use POST /api/ml/detect-road-damage for the YOLOv11 FastAPI proxy (requires best.pt + YOLO_SERVICE_URL), or POST /api/ai/analyze-image for live Gemini multimodal classification.',
  };
}

/**
 * Integration Stub 2: Supervised Tabular/NLP Complaint Severity Prediction
 * Distinct from Gemini natural-language category/urgency suggestions.
 */
export async function predictComplaintSeverity(_input: {
  category: ComplaintCategory;
  description: string;
  locationText: string;
  ward?: string;
}): Promise<SeverityPredictionResult> {
  return {
    status: 'not_implemented',
    predictedSeverity: null,
    confidence: null,
    featureContributions: {},
    reason:
      'Supervised tabular/NLP severity classifier (XGBoost/LightGBM/DistilBERT) awaits historical municipal SLA resolution dataset training.',
  };
}

/**
 * Local Geospatial Pre-Filter Utility (also called server-side before gemini-embedding-2).
 * Full live semantic + GPS hybrid duplicate detection runs at `POST /api/ai/check-duplicates`.
 */
export async function checkDuplicateComplaints(
  target: { latitude?: number; longitude?: number; title: string; description: string },
  existing: Array<{ id: string; latitude?: number; longitude?: number; title: string }>,
): Promise<DuplicateCheckResult> {
  const geoNearby = existing
    .filter((item) => {
      if (
        typeof target.latitude !== 'number' ||
        typeof target.longitude !== 'number' ||
        typeof item.latitude !== 'number' ||
        typeof item.longitude !== 'number'
      ) {
        return false;
      }
      return (
        calculateHaversineDistanceMeters(
          target.latitude,
          target.longitude,
          item.latitude,
          item.longitude,
        ) <= 150
      );
    })
    .map((item) => ({
      complaintId: item.id,
      distanceMeters: calculateHaversineDistanceMeters(
        target.latitude!,
        target.longitude!,
        item.latitude!,
        item.longitude!,
      ),
      textSimilarity: null,
      imageSimilarity: null,
      combinedScore: null,
    }));

  return {
    status: 'not_implemented',
    candidates: geoNearby,
    reason:
      'Local stub only performs Haversine <= 150m filtering. Live semantic text + GPS duplicate scoring uses POST /api/ai/check-duplicates with gemini-embedding-2. Visual CLIP image-embedding matching remains planned.',
  };
}

/**
 * Integration Stub 4: AI-Assisted Before-and-After Resolution Comparison (SSIM / Siamese CNN)
 */
export async function compareBeforeAndAfterImages(
  _beforeImageUrl: string,
  _afterImageUrl: string,
): Promise<BeforeAfterComparisonResult> {
  return {
    status: 'not_implemented',
    apparentResolutionScore: null,
    changeDetected: null,
    ssimScore: null,
    reason:
      'Automated SSIM / Siamese CNN before-and-after verification pipeline is not deployed yet. Authorities upload repair photos for side-by-side human inspection.',
  };
}

export const ML_MODULES_REGISTRY: MLModuleMetadata[] = [
  {
    id: 'cv-detection',
    title: '01. Computer Vision Issue Detection',
    implementationStatus: 'hybrid_live',
    statusLabel: 'Live: Gemini Vision · YOLOv11n Service Ready (Awaiting best.pt)',
    purpose:
      'Analyze citizen photographs to identify civic defects across 7 categories, flag blurry or non-civic images, and suggest complaint drafts. Live classification runs via Gemini multimodal vision. A dedicated Python FastAPI YOLOv11n service (10-class Roboflow road damage model) and Express proxy are built and ready to connect once best.pt is uploaded and deployed.',
    recommendedModels: [
      'LIVE: Gemini Multimodal Vision (server-side proxy)',
      'READY: Custom YOLOv11n (best.pt, 640×640, 28 epochs, 10 classes) via FastAPI',
      'PLANNED: EfficientNet-B3 or MobileNetV3 (edge/CPU fallback)',
    ],
    recommendedDatasets: [
      'Roboflow Road Damage Dataset (10 classes; reported val mAP50 30.8%, pothole 51.1%)',
      'RDD2022 (Road Damage Dataset — India, Japan, Czechia)',
      'TACO (Trash Annotations in Context)',
      'Locally collected ward-level validation set (500–1,000 labeled frames)',
    ],
    requiredApisOrInfra: [
      'LIVE: POST /api/ai/analyze-image (Gemini Vision, no fake confidence scores)',
      'READY: yolo-service/ (FastAPI + Ultralytics) behind POST /api/ml/detect-road-damage',
      'Server env vars: YOLO_SERVICE_URL and optional YOLO_SERVICE_API_KEY',
    ],
    expectedEndpoint: 'LIVE: POST /api/ai/analyze-image · PROXY: POST /api/ml/detect-road-damage',
    modulePath: 'yolo-service/app.py, server.ts & src/components/YoloDetectionViewer.tsx',
    notes:
      'YOLOv11n loads class names dynamically from best.pt and never fabricates detections when the model is absent. Gemini Vision stays independent of YOLO.',
  },
  {
    id: 'severity-prediction',
    title: '02. ML Complaint Severity Prediction',
    implementationStatus: 'not_implemented',
    statusLabel: 'Architecture Ready · Model Training Pending',
    purpose:
      'Predict objective priority levels (Low, Medium, High, Critical) using complaint text, road hierarchy, proximity to schools/hospitals, detected defect area ratio, and seasonal rainfall.',
    recommendedModels: [
      'LightGBM / XGBoost gradient-boosted tabular classifier',
      'DistilBERT / IndicBERT (English & Telugu complaint text embeddings)',
      'Logistic Calibration / Temperature Scaling for trustworthy probabilities',
    ],
    recommendedDatasets: [
      'Historical municipal grievance logs with true SLA resolution times (e.g., GHMC / Swachhata / 311 open datasets)',
      'Synthetic labeled rubric verified by civil engineering domain mentors',
      'OpenStreetMap POI tags for sensitive-zone proximity features',
    ],
    requiredApisOrInfra: [
      'Scikit-learn / XGBoost training pipeline exported to joblib or ONNX',
      'Feature store joining complaint ward metadata and rainfall API readings',
      'Human-in-the-loop authority feedback loop logging overridden severity',
    ],
    expectedEndpoint: 'POST /ml/v1/predict-severity',
    modulePath: 'src/ml/index.ts · predictComplaintSeverity()',
    notes:
      'Distinct from the live Gemini assistant, which only drafts preliminary suggestions based on citizen prose and photos without calibrated SLA probability training.',
  },
  {
    id: 'duplicate-detection',
    title: '03. Hybrid Duplicate Complaint Detection',
    implementationStatus: 'live_api',
    statusLabel: 'Live: gemini-embedding-2 + Haversine · Visual CLIP Planned',
    purpose:
      'Detect whether a new complaint likely refers to an already-logged nearby civic issue using real Haversine GPS pre-filtering (<= 2.5 km), Gemini semantic text embeddings cosine similarity, and category matching.',
    recommendedModels: [
      'LIVE: gemini-embedding-2 multilingual English/Telugu text embeddings',
      'LIVE: Weighted fusion (55% semantic cosine + 30% GPS decay + 15% category match)',
      'PLANNED: OpenAI CLIP (ViT-B/32) or SigLIP for visual image-to-image embeddings',
    ],
    recommendedDatasets: [
      'Pairwise duplicate/non-duplicate civic complaint pairs (min 2,000 labeled pairs)',
      'Hard-negative dataset of distinct defects along the same street corridor',
    ],
    requiredApisOrInfra: [
      'LIVE: POST /api/ai/check-duplicates + Firestore duplicate_candidates review queue',
      'LIVE: Shared deterministic math utilities in src/lib/similarity.ts',
      'PLANNED: Vector index (pgvector / Qdrant / Vertex AI Vector Search) at city scale',
    ],
    expectedEndpoint: 'LIVE: POST /api/ai/check-duplicates',
    modulePath: 'server.ts, src/lib/similarity.ts & src/ml/index.ts',
    notes:
      'Never auto-reject citizen complaints. Potential matches are persisted for non-blocking citizen awareness and formal Authority Duplicate Review (Confirm / Dismiss with audit log).',
  },
  {
    id: 'before-after-verification',
    title: '04. AI-Assisted Before-and-After Comparison',
    implementationStatus: 'not_implemented',
    statusLabel: 'Manual Side-by-Side Live · Automated SSIM Planned',
    purpose:
      'Compare the citizen’s initial defect photograph against the municipal crew’s repair completion photo to assess apparent resolution before closing a ticket.',
    recommendedModels: [
      'SIFT / SuperPoint + LightGlue homography alignment for camera-angle matching',
      'SSIM + LPIPS perceptual difference scoring inside the defect mask',
      'Siamese CNN classifier or grounded multimodal vision evaluation',
    ],
    recommendedDatasets: [
      'Paired pre-repair / post-repair street maintenance photos',
      'Adversarial spoof pairs (different angle, lighting change, or unrelated road)',
    ],
    requiredApisOrInfra: [
      'LIVE: Authority resolution photo upload & side-by-side Before/After viewer',
      'PLANNED: Background verification job emitting confidence flags to inspectors',
      'Mandatory human engineer sign-off before marking Resolved',
    ],
    expectedEndpoint: 'POST /ml/v1/verify-resolution',
    modulePath: 'src/ml/index.ts · compareBeforeAndAfterImages()',
    notes:
      'Visual similarity alone can be fooled by night lighting or camera shifts; frame future automated scores strictly as decision support for municipal engineers.',
  },
];
