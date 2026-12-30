import { Scan } from 'lucide-react';
import {
  bboxToRect,
  getYoloBoxColor,
  suggestCategoryFromDetections,
} from '../lib/yoloUtils';
import type { ComplaintCategory, YoloDetectionResponse } from '../types/civic';

interface YoloDetectionViewerProps {
  imageSrc: string;
  result: YoloDetectionResponse;
  onApplyCategory?: (category: ComplaintCategory) => void;
}

export function YoloDetectionViewer({
  imageSrc,
  result,
  onApplyCategory,
}: YoloDetectionViewerProps) {
  const { image_width: imgW, image_height: imgH, detections, model_info: modelInfo } = result;
  const strokeScale = Math.max(1.5, Math.min(imgW, imgH) / 240);
  const fontSize = Math.max(12, Math.min(imgW, imgH) / 30);
  const suggested = suggestCategoryFromDetections(detections);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white space-y-0">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Scan className="w-4 h-4 text-slate-700" aria-hidden="true" />
          <span>YOLOv11n Road Damage Detections</span>
        </div>
        <span className="font-mono tabular-nums text-[11px] text-slate-600">
          {modelInfo.model_file} · {modelInfo.image_size}×{modelInfo.image_size} ·{' '}
          {result.inference_time_ms.toFixed(0)} ms
        </span>
      </div>

      {/* Exact-aspect image with SVG bounding box overlay */}
      <div className="bg-slate-900 flex items-center justify-center p-2">
        <div className="relative inline-block max-w-full">
          <img
            src={imageSrc}
            alt="Uploaded road photograph with YOLOv11 bounding boxes"
            className="block max-w-full max-h-[420px] w-auto h-auto rounded"
          />
          {detections.length > 0 && (
            <svg
              viewBox={`0 0 ${imgW} ${imgH}`}
              className="absolute inset-0 w-full h-full pointer-events-none"
              role="img"
              aria-label={`${detections.length} YOLOv11 bounding box detection(s)`}
            >
              {detections.map((det, idx) => {
                const rect = bboxToRect(det.bbox);
                const color = getYoloBoxColor(det.class_id);
                const label = `${det.class_name} ${(det.confidence * 100).toFixed(0)}%`;
                const labelWidth = Math.max(fontSize * 4, label.length * fontSize * 0.56 + 10);
                const labelHeight = fontSize + 8;
                const labelY = rect.y - labelHeight > 0 ? rect.y - labelHeight : rect.y;

                return (
                  <g key={`${det.class_id}-${idx}`}>
                    <rect
                      x={rect.x}
                      y={rect.y}
                      width={rect.width}
                      height={rect.height}
                      fill={color}
                      fillOpacity={0.12}
                      stroke={color}
                      strokeWidth={strokeScale}
                    />
                    <rect
                      x={rect.x}
                      y={labelY}
                      width={Math.min(labelWidth, imgW - rect.x)}
                      height={labelHeight}
                      fill={color}
                      rx={2}
                    />
                    <text
                      x={rect.x + 5}
                      y={labelY + fontSize}
                      fill="#ffffff"
                      fontSize={fontSize}
                      fontWeight="600"
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* Results Breakdown */}
      <div className="p-4 space-y-3 text-xs">
        {detections.length === 0 ? (
          <p className="text-slate-600 leading-relaxed">
            No road damage classes were detected above the{' '}
            <span className="font-mono tabular-nums">
              {(result.confidence_threshold * 100).toFixed(0)}%
            </span>{' '}
            confidence threshold. You can lower the threshold and retry, or rely on Gemini AI
            analysis and your written description.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
            {detections.map((det, idx) => {
              const color = getYoloBoxColor(det.class_id);
              return (
                <li
                  key={`${det.class_id}-${idx}`}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-slate-900 truncate">{det.class_name}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {(det.confidence * 100).toFixed(1)}%
                    </span>
                    <span>
                      [{Math.round(det.bbox.x1)}, {Math.round(det.bbox.y1)},{' '}
                      {Math.round(det.bbox.x2)}, {Math.round(det.bbox.y2)}]
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {suggested && onApplyCategory && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-slate-600">
              Top mapped category: <strong className="text-slate-900">{suggested.category}</strong>{' '}
              (from <span className="font-mono">{suggested.sourceLabel}</span>)
            </span>
            <button
              type="button"
              onClick={() => onApplyCategory(suggested.category)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              Use Category
            </button>
          </div>
        )}

        {/* Model Info Footer */}
        <div className="pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>
            {modelInfo.architecture} · {modelInfo.num_classes ?? '—'} classes loaded from{' '}
            <span className="font-mono">{modelInfo.model_file}</span>
          </span>
          {modelInfo.training_metadata?.reported_val_map50 !== undefined && (
            <span className="font-mono tabular-nums">
              Reported val mAP50: {(modelInfo.training_metadata.reported_val_map50 * 100).toFixed(1)}%
              {modelInfo.training_metadata.reported_pothole_val_map50 !== undefined &&
                ` · Pothole: ${(modelInfo.training_metadata.reported_pothole_val_map50 * 100).toFixed(1)}%`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
