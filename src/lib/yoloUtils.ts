import type { ComplaintCategory, YoloDetection } from '../types/civic';

/**
 * Pure, deterministic helpers for YOLOv11 road damage detection UI & tests.
 */

const BOX_PALETTE = [
  '#dc2626', // red-600
  '#d97706', // amber-600
  '#2563eb', // blue-600
  '#059669', // emerald-600
  '#7c3aed', // violet-600
  '#db2777', // pink-600
  '#0891b2', // cyan-600
  '#65a30d', // lime-600
  '#ea580c', // orange-600
  '#4f46e5', // indigo-600
] as const;

export function getYoloBoxColor(classId: number): string {
  const safeIndex = Math.abs(Math.trunc(classId)) % BOX_PALETTE.length;
  return BOX_PALETTE[safeIndex];
}

export function clampConfidenceThreshold(value: number): number {
  if (!Number.isFinite(value)) return 0.25;
  return Math.round(Math.max(0.05, Math.min(0.95, value)) * 100) / 100;
}

/**
 * Conservative keyword-based mapping from any Roboflow road damage class label
 * returned by best.pt to a CivicAI complaint category.
 * Returns null if the class name does not unambiguously map to a road category.
 */
export function mapYoloClassToCategory(className: string): ComplaintCategory | null {
  const label = className.trim().toLowerCase();
  if (!label) return null;
  if (label.includes('pothole')) return 'Road Potholes';
  if (label.includes('drain') || label.includes('manhole') || label.includes('flood')) {
    return 'Drainage Problems';
  }
  if (
    label.includes('crack') ||
    label.includes('alligator') ||
    label.includes('rutting') ||
    label.includes('ravelling') ||
    label.includes('raveling') ||
    label.includes('patch') ||
    label.includes('edge') ||
    label.includes('corrugat') ||
    label.includes('bump') ||
    label.includes('damage') ||
    label.includes('spall') ||
    label.includes('surface')
  ) {
    return 'Damaged Roads';
  }
  return null;
}

/**
 * Returns the highest-confidence detection that maps cleanly to a CivicAI category.
 */
export function suggestCategoryFromDetections(
  detections: YoloDetection[],
): { category: ComplaintCategory; sourceLabel: string; confidence: number } | null {
  const sorted = [...detections].sort((a, b) => b.confidence - a.confidence);
  for (const det of sorted) {
    const mapped = mapYoloClassToCategory(det.class_name);
    if (mapped) {
      return {
        category: mapped,
        sourceLabel: det.class_name,
        confidence: det.confidence,
      };
    }
  }
  return null;
}

/**
 * Format a numeric bbox into pixel dimensions for SVG rect rendering.
 */
export function bboxToRect(bbox: { x1: number; y1: number; x2: number; y2: number }): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const x = Math.min(bbox.x1, bbox.x2);
  const y = Math.min(bbox.y1, bbox.y2);
  return {
    x,
    y,
    width: Math.max(0, Math.abs(bbox.x2 - bbox.x1)),
    height: Math.max(0, Math.abs(bbox.y2 - bbox.y1)),
  };
}
