import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHaversineDistanceMeters,
  computeHybridDuplicateScore,
  cosineSimilarity,
  escapeCsvCell,
  isValidComplaintCode,
} from '../src/lib/similarity.ts';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  COMPLAINT_STATUSES,
  DEFAULT_DEPARTMENT_NAMES,
  VALIDATION_LIMITS,
} from '../src/types/civic.ts';
import {
  bboxToRect,
  clampConfidenceThreshold,
  getYoloBoxColor,
  mapYoloClassToCategory,
  suggestCategoryFromDetections,
} from '../src/lib/yoloUtils.ts';

test('isValidComplaintCode accepts valid CivicAI tracking codes and rejects malformed inputs', () => {
  assert.equal(isValidComplaintCode('CIV-2026-AB12CD'), true);
  assert.equal(isValidComplaintCode('CIV-2026-SM106'), true);
  assert.equal(isValidComplaintCode('CIV-26-AB12'), false);
  assert.equal(isValidComplaintCode('INVALID-2026-1234'), false);
  assert.equal(isValidComplaintCode('civ-2026-abcd'), false);
});

test('calculateHaversineDistanceMeters computes accurate geodesic distances', () => {
  const zeroDist = calculateHaversineDistanceMeters(16.5062, 80.648, 16.5062, 80.648);
  assert.equal(zeroDist, 0);

  // ~1.1 km north
  const nearby = calculateHaversineDistanceMeters(16.5062, 80.648, 16.5162, 80.648);
  assert.ok(nearby > 1050 && nearby < 1180, `Expected ~1112m, got ${nearby}`);

  // Hyderabad to Vijayawada (~250 km)
  const intercity = calculateHaversineDistanceMeters(17.385, 78.4867, 16.5062, 80.648);
  assert.ok(intercity > 240_000 && intercity < 265_000, `Expected ~250km, got ${intercity}`);
});

test('cosineSimilarity handles identical, orthogonal, opposite, and empty vectors safely', () => {
  assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
});

test('computeHybridDuplicateScore weights text similarity, GPS proximity, and category match', () => {
  const highMatch = computeHybridDuplicateScore({
    textSimilarity: 0.9,
    distanceMeters: 40,
    sameCategory: true,
    sameStatusOpen: true,
  });
  assert.ok(highMatch.combinedScore >= 0.9, `Expected >= 0.9, got ${highMatch.combinedScore}`);
  assert.ok(highMatch.reasonParts.length >= 2);

  const farMismatch = computeHybridDuplicateScore({
    textSimilarity: 0.2,
    distanceMeters: 2200,
    sameCategory: false,
    sameStatusOpen: true,
  });
  assert.ok(farMismatch.combinedScore < 0.2, `Expected < 0.2, got ${farMismatch.combinedScore}`);

  const noGps = computeHybridDuplicateScore({
    textSimilarity: 0.85,
    sameCategory: true,
  });
  assert.ok(noGps.combinedScore > 0.8 && noGps.combinedScore <= 1);
});

test('escapeCsvCell neutralizes spreadsheet formula injection and escapes double quotes', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(escapeCsvCell('-2*3'), `"'-2*3"`);
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('Normal "quoted" text'), `"Normal ""quoted"" text"`);
  assert.equal(escapeCsvCell(null), `""`);
});

test('domain enums and validation limits stay synchronized with expected schema', () => {
  assert.equal(COMPLAINT_CATEGORIES.length, 7);
  assert.ok(COMPLAINT_CATEGORIES.includes('Street Lighting'));
  assert.equal(COMPLAINT_STATUSES.length, 7);
  assert.ok(COMPLAINT_STATUSES.includes('Verified'));
  assert.deepEqual([...COMPLAINT_SEVERITIES], ['Low', 'Medium', 'High', 'Critical']);
  assert.ok(DEFAULT_DEPARTMENT_NAMES.includes('Electricity and Street Lighting'));
  assert.ok(VALIDATION_LIMITS.complaintCodePattern.test('CIV-2026-ZZ99'));
});

test('getYoloBoxColor deterministically wraps across the 10-class palette', () => {
  assert.equal(getYoloBoxColor(0), getYoloBoxColor(10));
  assert.notEqual(getYoloBoxColor(0), getYoloBoxColor(1));
  assert.equal(getYoloBoxColor(-1), getYoloBoxColor(1));
  assert.match(getYoloBoxColor(4), /^#[0-9a-f]{6}$/);
});

test('clampConfidenceThreshold clamps out-of-range and non-finite thresholds safely', () => {
  assert.equal(clampConfidenceThreshold(0.01), 0.05);
  assert.equal(clampConfidenceThreshold(1.5), 0.95);
  assert.equal(clampConfidenceThreshold(0.356), 0.36);
  assert.equal(clampConfidenceThreshold(Number.NaN), 0.25);
});

test('mapYoloClassToCategory maps road damage classes conservatively and returns null when unknown', () => {
  assert.equal(mapYoloClassToCategory('Pothole'), 'Road Potholes');
  assert.equal(mapYoloClassToCategory('Longitudinal Crack'), 'Damaged Roads');
  assert.equal(mapYoloClassToCategory('Alligator Cracking'), 'Damaged Roads');
  assert.equal(mapYoloClassToCategory('Damaged Manhole'), 'Drainage Problems');
  assert.equal(mapYoloClassToCategory('Unknown_Class_9'), null);
  assert.equal(mapYoloClassToCategory('   '), null);
});

test('suggestCategoryFromDetections picks highest-confidence mappable detection', () => {
  const suggestion = suggestCategoryFromDetections([
    {
      class_id: 9,
      class_name: 'Unmapped Marker',
      confidence: 0.96,
      bbox: { x1: 10, y1: 10, x2: 50, y2: 50 },
      bbox_normalized: { x1: 0.01, y1: 0.01, x2: 0.05, y2: 0.05 },
    },
    {
      class_id: 1,
      class_name: 'Transverse Crack',
      confidence: 0.62,
      bbox: { x1: 20, y1: 20, x2: 120, y2: 40 },
      bbox_normalized: { x1: 0.02, y1: 0.02, x2: 0.12, y2: 0.04 },
    },
    {
      class_id: 0,
      class_name: 'Pothole',
      confidence: 0.81,
      bbox: { x1: 100, y1: 100, x2: 200, y2: 200 },
      bbox_normalized: { x1: 0.1, y1: 0.1, x2: 0.2, y2: 0.2 },
    },
  ]);
  assert.deepEqual(suggestion, {
    category: 'Road Potholes',
    sourceLabel: 'Pothole',
    confidence: 0.81,
  });
  assert.equal(suggestCategoryFromDetections([]), null);
});

test('bboxToRect normalizes reversed coordinates and avoids negative sizes', () => {
  assert.deepEqual(bboxToRect({ x1: 120, y1: 80, x2: 20, y2: 30 }), {
    x: 20,
    y: 30,
    width: 100,
    height: 50,
  });
  assert.deepEqual(bboxToRect({ x1: 10, y1: 10, x2: 10, y2: 10 }), {
    x: 10,
    y: 10,
    width: 0,
    height: 0,
  });
});

