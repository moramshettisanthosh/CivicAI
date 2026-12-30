import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LocateFixed,
  Scan,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { CivicMap } from '../components/CivicMap';
import { YoloDetectionViewer } from '../components/YoloDetectionViewer';
import { useAuth } from '../context/AuthContext';
import {
  compressImageForFirestore,
  createComplaint,
  listAllComplaints,
  listMyComplaints,
  prepareImageForYolo,
  type AiImageAnalysisPayload,
  type DuplicateMatchInput,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { dataUrlToBlob, tryUploadToFirebaseStorage } from '../lib/storageService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  VALIDATION_LIMITS,
  type ComplaintCategory,
  type ComplaintSeverity,
  type YoloDetectionResponse,
} from '../types/civic';

export interface ComplaintDraftPrefill {
  title?: string;
  category?: ComplaintCategory;
  severity?: ComplaintSeverity;
  description?: string;
}

interface SubmitComplaintPageProps {
  onNavigate: (path: string) => void;
  prefill?: ComplaintDraftPrefill | null;
  onConsumePrefill?: () => void;
}

interface DuplicateWarningItem extends DuplicateMatchInput {
  candidateTitle?: string;
  candidateStatus?: string;
}

export function SubmitComplaintPage({
  onNavigate,
  prefill,
  onConsumePrefill,
}: SubmitComplaintPageProps) {
  const { user, profile, isAdmin, language, refreshUnreadCount } = useAuth();

  const [title, setTitle] = useState(prefill?.title || '');
  const [category, setCategory] = useState<ComplaintCategory>(prefill?.category || 'Road Potholes');
  const [severity, setSeverity] = useState<ComplaintSeverity>(prefill?.severity || 'Medium');
  const [description, setDescription] = useState(prefill?.description || '');
  const [locationText, setLocationText] = useState('');
  const [landmark, setLandmark] = useState('');
  const [ward, setWard] = useState(profile?.ward || '');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [aiSuggestedCategory, setAiSuggestedCategory] = useState<string | undefined>(
    prefill?.category,
  );

  // Compressed image state
  const [media, setMedia] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    fileName: string;
  } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  // Gemini multimodal image analysis
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [imageAnalysis, setImageAnalysis] = useState<
    (AiImageAnalysisPayload & { analyzedAt?: string; confidenceNote?: string }) | null
  >(null);
  const [imageAnalysisError, setImageAnalysisError] = useState<string | null>(null);

  // YOLOv11n road damage detection (independent of Gemini)
  const [yoloImageDataUrl, setYoloImageDataUrl] = useState<string | null>(null);
  const [detectingYolo, setDetectingYolo] = useState(false);
  const [yoloConfThreshold, setYoloConfThreshold] = useState(0.25);
  const [yoloResult, setYoloResult] = useState<YoloDetectionResponse | null>(null);
  const [yoloError, setYoloError] = useState<string | null>(null);

  // Gemini writing helper
  const [aiNotes, setAiNotes] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Real hybrid duplicate detection
  const [checkingDupes, setCheckingDupes] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateWarningItem[]>([]);
  const [dupeChecked, setDupeChecked] = useState(false);
  const [dupeError, setDupeError] = useState<string | null>(null);

  // Geolocation & reverse geocoding
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geocodeNote, setGeocodeNote] = useState<string | null>(null);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    id: string;
    complaintCode: string;
  } | null>(null);

  const tryReverseGeocode = async (lat: number, lng: number) => {
    setGeocodeNote(null);
    try {
      const res = await fetch(`/api/maps/reverse-geocode?lat=${lat}&lng=${lng}`);
      if (!res.ok) return;
      const data = (await res.json()) as { configured?: boolean; address?: string | null };
      if (data.configured && data.address) {
        setLocationText(data.address.slice(0, VALIDATION_LIMITS.locationMax));
        setGeocodeNote('Address populated via Google Maps Geocoding.');
      } else if (!locationText.trim()) {
        setLocationText(`GPS Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        setGeocodeNote('Coordinates pinned. Enter the nearest street address if known.');
      }
    } catch {
      if (!locationText.trim()) {
        setLocationText(`GPS Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
    }
  };

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError(null);
    setImageAnalysis(null);
    setImageAnalysisError(null);
    setYoloResult(null);
    setYoloError(null);
    setYoloImageDataUrl(null);
    setCompressing(true);
    try {
      const [compressed, yoloReadyUrl] = await Promise.all([
        compressImageForFirestore(file),
        prepareImageForYolo(file).catch(() => null),
      ]);
      setMedia(compressed);
      setYoloImageDataUrl(yoloReadyUrl || compressed.dataUrl);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleAnalyzeImage = async () => {
    if (!media) return;
    setAnalyzingImage(true);
    setImageAnalysisError(null);
    try {
      const res = await fetch('/api/ai/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: media.dataUrl,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Image analysis failed.');
      }
      setImageAnalysis(data);
    } catch (err) {
      setImageAnalysisError(err instanceof Error ? err.message : 'Unable to analyze photograph.');
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleDetectYolo = async () => {
    const payloadUrl = yoloImageDataUrl || media?.dataUrl;
    if (!payloadUrl) return;
    setDetectingYolo(true);
    setYoloError(null);
    try {
      const res = await fetch('/api/ml/detect-road-damage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: payloadUrl,
          confidenceThreshold: yoloConfThreshold,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'YOLOv11 road damage service is unavailable.');
      }
      setYoloResult(data as YoloDetectionResponse);
    } catch (err) {
      setYoloResult(null);
      setYoloError(
        err instanceof Error
          ? err.message
          : 'Unable to reach YOLOv11 detection service. Gemini AI analysis remains available.',
      );
    } finally {
      setDetectingYolo(false);
    }
  };

  const applyImageSuggestions = () => {
    if (!imageAnalysis) return;
    if (imageAnalysis.suggestedTitle) setTitle(imageAnalysis.suggestedTitle);
    if (
      COMPLAINT_CATEGORIES.includes(imageAnalysis.predictedCategory as ComplaintCategory)
    ) {
      setCategory(imageAnalysis.predictedCategory as ComplaintCategory);
      setAiSuggestedCategory(imageAnalysis.predictedCategory);
    }
    if (COMPLAINT_SEVERITIES.includes(imageAnalysis.suggestedUrgency)) {
      setSeverity(imageAnalysis.suggestedUrgency);
    }
    if (imageAnalysis.suggestedDescription) setDescription(imageAnalysis.suggestedDescription);
  };

  const handleCheckDuplicates = async () => {
    if (!user) return;
    setDupeError(null);
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < 3 || cleanDesc.length < 5) {
      setDupeError('Enter a complaint title and short description before checking duplicates.');
      return;
    }

    setCheckingDupes(true);
    try {
      // Respect RBAC: admins can scan all complaints; regular citizens check against their own history.
      const existing = isAdmin ? await listAllComplaints() : await listMyComplaints(user.uid);
      const candidates = existing.slice(0, 25).map((c) => ({
        id: c.id,
        complaintCode: c.complaintCode,
        title: c.title,
        description: c.description,
        category: c.category,
        locationText: c.locationText,
        status: c.status,
        latitude: c.latitude,
        longitude: c.longitude,
      }));

      const res = await fetch('/api/ai/check-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          description: cleanDesc,
          category,
          latitude: latitude ?? undefined,
          longitude: longitude ?? undefined,
          candidates,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Duplicate check failed.');
      }

      const enriched: DuplicateWarningItem[] = (data.matches || []).map(
        (m: {
          candidateComplaintId: string;
          candidateComplaintCode: string;
          candidateTitle?: string;
          candidateCategory: string;
          candidateLocation: string;
          candidateStatus?: string;
          distanceMeters?: number;
          textSimilarity: number;
          combinedScore: number;
          reason: string;
        }) => ({
          ...m,
          modelName: data.modelName || 'gemini-embedding-2',
        }),
      );
      setDuplicateMatches(enriched);
      setDupeChecked(true);
    } catch (err) {
      setDupeError(err instanceof Error ? err.message : 'Unable to run duplicate check.');
    } finally {
      setCheckingDupes(false);
    }
  };

  const handleLocateMe = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setLocating(false);
        void tryReverseGeocode(lat, lng);
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Please enter the street address or click on the map.'
            : 'Unable to fetch current GPS coordinates. You can still pin manually on the map.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleAiAssist = async () => {
    setAiError(null);
    setAiMessage(null);
    const seedNotes = (aiNotes.trim() || description.trim() || title.trim()).trim();
    if (seedNotes.length < 5) {
      setAiError('Type a brief note about the problem first (at least 5 characters).');
      return;
    }

    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: seedNotes,
          language,
          locationText: locationText.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini assistant failed.');
      }
      setTitle(data.title || '');
      if (COMPLAINT_CATEGORIES.includes(data.category)) {
        setCategory(data.category);
        setAiSuggestedCategory(data.category);
      }
      if (COMPLAINT_SEVERITIES.includes(data.severity)) {
        setSeverity(data.severity);
      }
      setDescription(data.description || '');
      setAiMessage(data.rationale || 'Draft populated using Gemini text assistance.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI helper.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    setStorageWarning(null);

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanLoc = locationText.trim();

    if (cleanTitle.length < VALIDATION_LIMITS.titleMin || cleanTitle.length > VALIDATION_LIMITS.titleMax) {
      setFormError(`Title must be between ${VALIDATION_LIMITS.titleMin} and ${VALIDATION_LIMITS.titleMax} characters.`);
      return;
    }
    if (
      cleanDesc.length < VALIDATION_LIMITS.descriptionMin ||
      cleanDesc.length > VALIDATION_LIMITS.descriptionMax
    ) {
      setFormError(
        `Description must be between ${VALIDATION_LIMITS.descriptionMin} and ${VALIDATION_LIMITS.descriptionMax} characters.`,
      );
      return;
    }
    if (
      cleanLoc.length < VALIDATION_LIMITS.locationMin ||
      cleanLoc.length > VALIDATION_LIMITS.locationMax
    ) {
      setFormError(`Location address must be between ${VALIDATION_LIMITS.locationMin} and ${VALIDATION_LIMITS.locationMax} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | undefined;
      if (media) {
        const blob = dataUrlToBlob(media.dataUrl);
        const uploadRes = await tryUploadToFirebaseStorage({
          file: blob,
          mimeType: media.mimeType,
          ownerId: user.uid,
          complaintId: `upload_${Date.now()}`,
          fileName: media.fileName,
        });
        if (uploadRes.backend === 'firebase_storage' && uploadRes.url) {
          imageUrl = uploadRes.url;
        } else if (uploadRes.warning) {
          setStorageWarning(uploadRes.warning);
        }
      }

      const result = await createComplaint({
        ownerId: user.uid,
        ownerName: profile?.displayName || user.displayName || 'Citizen',
        title: cleanTitle,
        category,
        description: cleanDesc,
        severity,
        locationText: cleanLoc,
        landmark: landmark.trim() || undefined,
        ward: ward.trim() || undefined,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        imageUrl,
        aiSuggestedCategory,
        aiExplanation: imageAnalysis?.explanation,
        aiModel: imageAnalysis?.modelName,
        aiAnalysis: imageAnalysis
          ? {
              isCivicIssue: imageAnalysis.isCivicIssue,
              isBlurryOrUnclear: imageAnalysis.isBlurryOrUnclear,
              predictedCategory: imageAnalysis.predictedCategory,
              suggestedUrgency: imageAnalysis.suggestedUrgency,
              explanation: imageAnalysis.explanation,
              suggestedTitle: imageAnalysis.suggestedTitle,
              suggestedDescription: imageAnalysis.suggestedDescription,
              modelName: imageAnalysis.modelName,
            }
          : null,
        duplicateMatches: duplicateMatches.map((m) => ({
          candidateComplaintId: m.candidateComplaintId,
          candidateComplaintCode: m.candidateComplaintCode,
          candidateCategory: m.candidateCategory,
          candidateLocation: m.candidateLocation,
          distanceMeters: m.distanceMeters,
          textSimilarity: m.textSimilarity,
          combinedScore: m.combinedScore,
          reason: m.reason,
          modelName: m.modelName,
        })),
        media,
      });
      await refreshUnreadCount();
      onConsumePrefill?.();
      setSubmittedResult(result);
    } catch (err) {
      setFormError(parseFirestoreErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <WorkspaceShell
        route={{ page: 'submit' }}
        onNavigate={onNavigate}
        breadcrumb="Citizen Portal / Complaint Registered"
        title="Submission Confirmed"
      >
        <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-lg p-8 text-center">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Your complaint has been saved</h2>
          <p className="text-sm text-slate-600 mt-2">
            Use the tracking ID below to monitor progress and official municipal remarks.
          </p>
          <div className="mt-6 py-4 px-6 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-xs text-slate-500">Unique Complaint ID</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-blue-800 mt-1">
              {submittedResult.complaintCode}
            </p>
          </div>
          {storageWarning && (
            <p className="mt-4 text-[11px] text-slate-500 leading-relaxed">{storageWarning}</p>
          )}
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate(`/complaints/${submittedResult.id}`)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              Track Complaint
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/complaints')}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Go to My Complaints
            </button>
          </div>
        </div>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      route={{ page: 'submit' }}
      onNavigate={onNavigate}
      breadcrumb="Citizen Portal / New Report"
      title="Submit Civic Complaint"
    >
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          {/* Optional Gemini Draft Assistant */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-900">
                  Draft with Gemini Assistant ({language === 'te' ? 'Telugu / English' : 'English'})
                </span>
              </div>
              <span className="text-[11px] text-slate-500">Optional text helper</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiNotes}
                onChange={(e) => setAiNotes(e.target.value)}
                placeholder={
                  language === 'te'
                    ? 'ఉదా: మా వీధిలో నీటి పైప్ పగిలింది, రోడ్డంతా నీళ్లు వస్తున్నాయి'
                    : 'e.g., Streetlight pole not working near bus stop for 3 nights'
                }
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleAiAssist}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{aiLoading ? 'Drafting...' : 'Suggest Details'}</span>
              </button>
            </div>
            {aiMessage && <p className="text-xs text-emerald-800">{aiMessage}</p>}
            {aiError && <p className="text-xs text-red-700">{aiError}</p>}
          </div>

          {/* Image Upload + Independent Gemini Vision & YOLOv11 Road Damage Analysis */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Photograph evidence &amp; AI inspection (optional)
            </label>
            {media ? (
              <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                <img
                  src={media.dataUrl}
                  alt="Uploaded complaint evidence preview"
                  className="w-full max-h-56 object-cover"
                />
                <div className="px-4 py-3 space-y-2.5 text-xs text-slate-600 border-t border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-mono">
                      {media.fileName} · {(media.sizeBytes / 1024).toFixed(1)} KB
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMedia(null);
                        setImageAnalysis(null);
                        setImageAnalysisError(null);
                        setYoloImageDataUrl(null);
                        setYoloResult(null);
                        setYoloError(null);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={analyzingImage}
                      onClick={handleAnalyzeImage}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                    >
                      {analyzingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{analyzingImage ? 'Analyzing...' : 'Analyze Photo with Gemini AI'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={detectingYolo}
                      onClick={handleDetectYolo}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      {detectingYolo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Scan className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {detectingYolo ? 'Detecting...' : 'Detect Road Damage with YOLOv11'}
                      </span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 ml-auto">
                      <span>Min conf</span>
                      <select
                        value={yoloConfThreshold}
                        onChange={(e) => setYoloConfThreshold(Number(e.target.value))}
                        aria-label="YOLOv11 minimum confidence threshold"
                        className="px-2 py-1 text-[11px] font-mono tabular-nums border border-slate-300 rounded-md bg-white text-slate-800 focus:border-blue-700 focus:outline-none"
                      >
                        <option value={0.15}>15%</option>
                        <option value={0.25}>25%</option>
                        <option value={0.35}>35%</option>
                        <option value={0.5}>50%</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-slate-300 rounded-lg p-6 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer">
                {compressing ? (
                  <Loader2 className="w-5 h-5 animate-spin text-blue-700" aria-hidden="true" />
                ) : (
                  <Upload className="w-5 h-5 text-slate-500" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold text-slate-700">
                  {compressing ? 'Compressing photograph...' : 'Click to attach a JPG, PNG, or WebP photo'}
                </span>
                <span className="text-[11px] text-slate-500">
                  Run Gemini multimodal analysis or YOLOv11 road damage detection after upload
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="sr-only"
                />
              </label>
            )}
            {imageError && <p className="text-xs text-red-700">{imageError}</p>}
            {imageAnalysisError && <p className="text-xs text-red-700">{imageAnalysisError}</p>}
            {yoloError && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-950 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold">YOLOv11 road damage detector unavailable</p>
                  <p className="leading-relaxed text-amber-900">{yoloError}</p>
                </div>
              </div>
            )}

            {imageAnalysis && (
              <div
                className={`p-4 rounded-lg border text-xs space-y-2 ${
                  !imageAnalysis.isCivicIssue || imageAnalysis.isBlurryOrUnclear
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-blue-50 border-blue-200 text-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {!imageAnalysis.isCivicIssue
                      ? 'Non-civic image detected'
                      : imageAnalysis.isBlurryOrUnclear
                        ? 'Image appears blurry or unclear'
                        : `AI Category Suggestion: ${imageAnalysis.predictedCategory}`}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600">
                    {imageAnalysis.modelName}
                  </span>
                </div>
                <p className="leading-relaxed text-slate-700">{imageAnalysis.explanation}</p>
                {imageAnalysis.confidenceNote && (
                  <p className="text-[11px] text-slate-500 italic">{imageAnalysis.confidenceNote}</p>
                )}
                {imageAnalysis.isCivicIssue && !imageAnalysis.isBlurryOrUnclear && (
                  <button
                    type="button"
                    onClick={applyImageSuggestions}
                    className="mt-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                  >
                    Apply Suggestions to Form
                  </button>
                )}
              </div>
            )}

            {yoloResult && media && (
              <YoloDetectionViewer
                imageSrc={yoloImageDataUrl || media.dataUrl}
                result={yoloResult}
                onApplyCategory={(suggestedCat) => {
                  setCategory(suggestedCat);
                  setAiSuggestedCategory(suggestedCat);
                  setDupeChecked(false);
                }}
              />
            )}
          </div>

          <div>
            <label htmlFor="cmp-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Complaint title *
            </label>
            <input
              id="cmp-title"
              type="text"
              required
              minLength={VALIDATION_LIMITS.titleMin}
              maxLength={VALIDATION_LIMITS.titleMax}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDupeChecked(false);
              }}
              placeholder="e.g., Deep pothole near railway flyover ramp"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1 text-right font-mono tabular-nums">
              {title.length} / {VALIDATION_LIMITS.titleMax}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cmp-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Complaint category *
              </label>
              <select
                id="cmp-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as ComplaintCategory);
                  setDupeChecked(false);
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cmp-sev" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Citizen-reported urgency *
              </label>
              <select
                id="cmp-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ComplaintSeverity)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {COMPLAINT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cmp-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Detailed description *
            </label>
            <textarea
              id="cmp-desc"
              rows={4}
              required
              minLength={VALIDATION_LIMITS.descriptionMin}
              maxLength={VALIDATION_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDupeChecked(false);
              }}
              placeholder="Describe the hazard, how long it has been present, landmarks nearby, and safety risks for pedestrians or vehicles."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none resize-y"
            />
            <p className="text-[11px] text-slate-500 mt-1 text-right font-mono tabular-nums">
              {description.length} / {VALIDATION_LIMITS.descriptionMax}
            </p>
          </div>

          {/* Location Fields */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="cmp-loc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Street address / area *
              </label>
              <input
                id="cmp-loc"
                type="text"
                required
                minLength={VALIDATION_LIMITS.locationMin}
                maxLength={VALIDATION_LIMITS.locationMax}
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder="e.g., MG Road near Benz Circle Bus Stop"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cmp-landmark" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nearby landmark (optional)
              </label>
              <input
                id="cmp-landmark"
                type="text"
                maxLength={VALIDATION_LIMITS.landmarkMax}
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g., Opposite City Library"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cmp-ward" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ward (optional)
              </label>
              <input
                id="cmp-ward"
                type="text"
                maxLength={VALIDATION_LIMITS.wardMax}
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="e.g., Ward 18"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {/* Non-blocking Duplicate Detection */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900">Duplicate Issue Check</p>
                <p className="text-[11px] text-slate-500">
                  Uses gemini-embedding-2 cosine similarity + Haversine GPS distance against{' '}
                  {isAdmin ? 'existing municipal records' : 'your submitted reports'}.
                </p>
              </div>
              <button
                type="button"
                disabled={checkingDupes}
                onClick={handleCheckDuplicates}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {checkingDupes && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{checkingDupes ? 'Checking...' : 'Check Similar Issues'}</span>
              </button>
            </div>
            {dupeError && <p className="text-xs text-red-700">{dupeError}</p>}
            {dupeChecked && duplicateMatches.length === 0 && (
              <p className="text-xs text-emerald-800">
                No likely duplicates detected above threshold. You can proceed to submit.
              </p>
            )}
            {duplicateMatches.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Potential duplicate(s) found — submission is still allowed for authority review
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-amber-950">
                  {duplicateMatches.map((m) => (
                    <li key={m.candidateComplaintId} className="border-t border-amber-200/70 pt-1.5">
                      <span className="font-mono font-semibold">{m.candidateComplaintCode}</span> ·{' '}
                      {m.candidateCategory} · {m.candidateLocation}
                      <p className="text-[11px] text-amber-900 mt-0.5">
                        Score {(m.combinedScore * 100).toFixed(0)}% · {m.reason}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {formError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || compressing}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? 'Submitting...' : 'Submit Complaint'}</span>
            </button>
          </div>
        </form>

        {/* Map Picker Panel */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Pin Exact Location</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click anywhere on the map or use your device GPS
                </p>
              </div>
              <button
                type="button"
                disabled={locating}
                onClick={handleLocateMe}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Use GPS</span>
              </button>
            </div>

            <CivicMap
              mode="picker"
              latitude={latitude}
              longitude={longitude}
              onSelectLocation={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
                setDupeChecked(false);
                void tryReverseGeocode(lat, lng);
              }}
              heightClass="h-[340px]"
            />

            {geoError && <p className="text-xs text-amber-800">{geoError}</p>}
            {geocodeNote && <p className="text-[11px] text-slate-600">{geocodeNote}</p>}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>Selected coordinates</span>
              <span className="font-mono tabular-nums text-slate-900">
                {latitude !== null && longitude !== null
                  ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
                  : 'Not pinned yet'}
              </span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 text-xs text-slate-600 leading-relaxed space-y-1.5">
            <p className="font-semibold text-slate-900">AI Verification Transparency</p>
            <p>
              Image inspection uses live Gemini multimodal vision via our backend proxy without
              fabricated confidence percentages. Duplicate checks use real{' '}
              <span className="font-mono">gemini-embedding-2</span> semantic vectors combined with
              Haversine GPS distance.
            </p>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
