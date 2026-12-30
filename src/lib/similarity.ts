/**
 * Shared deterministic geospatial, vector similarity, CSV-escaping,
 * and ID generation utilities used by CivicAI server routes, client UI, and tests.
 */

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Number((dot / denom).toFixed(4));
}

export function computeHybridDuplicateScore(params: {
  textSimilarity: number;
  distanceMeters?: number;
  sameCategory: boolean;
  sameStatusOpen?: boolean;
}): { combinedScore: number; reasonParts: string[] } {
  const textPart = Math.max(0, Math.min(1, params.textSimilarity));
  const reasonParts: string[] = [];

  if (textPart >= 0.72) {
    reasonParts.push(`High text similarity (${(textPart * 100).toFixed(1)}%)`);
  } else if (textPart >= 0.55) {
    reasonParts.push(`Moderate text similarity (${(textPart * 100).toFixed(1)}%)`);
  }

  let geoScore = 0;
  if (typeof params.distanceMeters === 'number') {
    if (params.distanceMeters <= 150) {
      geoScore = 1.0;
      reasonParts.push(`Very close GPS distance (${params.distanceMeters} m)`);
    } else if (params.distanceMeters <= 500) {
      geoScore = 0.6;
      reasonParts.push(`Nearby GPS location (${params.distanceMeters} m)`);
    } else if (params.distanceMeters <= 1500) {
      geoScore = 0.25;
      reasonParts.push(`Within ${params.distanceMeters} m radius`);
    }
  }

  const categoryScore = params.sameCategory ? 1 : 0;
  if (params.sameCategory) {
    reasonParts.push('Same civic issue category');
  }

  // Weighted fusion: 55% semantic similarity + 30% geographic proximity + 15% category match
  const rawScore =
    typeof params.distanceMeters === 'number'
      ? textPart * 0.55 + geoScore * 0.3 + categoryScore * 0.15
      : textPart * 0.78 + categoryScore * 0.22;

  return {
    combinedScore: Number(Math.max(0, Math.min(1, rawScore)).toFixed(4)),
    reasonParts,
  };
}

/**
 * Neutralizes CSV spreadsheet formula injection (=, +, -, @, tab, CR)
 * and applies RFC-4180 double-quote escaping.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function isValidComplaintCode(code: string): boolean {
  return /^CIV-[0-9]{4}-[A-Z0-9]{4,8}$/.test(code);
}
