import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Cpu,
  Edit3,
  Loader2,
  MapPin,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { CivicMap } from '../components/CivicMap';
import { SafeImage } from '../components/SafeImage';
import { SeverityLabel, StatusLabel, formatDateTime } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import {
  cancelComplaintByCitizen,
  getComplaintDetail,
  updateComplaintByCitizen,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { resolveSampleImageUrl } from '../lib/sampleData';
import {
  VALIDATION_LIMITS,
  type AiAnalysisRecord,
  type Complaint,
  type ComplaintMedia,
  type ComplaintStatus,
  type ComplaintUpdate,
} from '../types/civic';

interface ComplaintDetailPageProps {
  complaintId: string;
  onNavigate: (path: string) => void;
}

const PROGRESS_STEPS: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
];

export function ComplaintDetailPage({ complaintId, onNavigate }: ComplaintDetailPageProps) {
  const { authReady, user, isAdmin, refreshUnreadCount } = useAuth();
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [updates, setUpdates] = useState<ComplaintUpdate[]>([]);
  const [media, setMedia] = useState<ComplaintMedia | null>(null);
  const [resolutionMedia, setResolutionMedia] = useState<ComplaintMedia | null>(null);
  const [aiAnalyses, setAiAnalyses] = useState<AiAnalysisRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Citizen edit/cancel state (available strictly while Submitted)
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLoc, setEditLoc] = useState('');
  const [editLandmark, setEditLandmark] = useState('');
  const [editWard, setEditWard] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getComplaintDetail(complaintId);
      setComplaint(data.complaint);
      setUpdates(data.updates);
      setMedia(data.media);
      setResolutionMedia(data.resolutionMedia);
      setAiAnalyses(data.aiAnalyses);
      if (data.complaint) {
        setEditTitle(data.complaint.title);
        setEditDesc(data.complaint.description);
        setEditLoc(data.complaint.locationText);
        setEditLandmark(data.complaint.landmark || '');
        setEditWard(data.complaint.ward || '');
      }
      await refreshUnreadCount();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [complaintId, refreshUnreadCount]);

  useEffect(() => {
    if (!authReady || !user) return;
    void loadDetail();
  }, [authReady, user, loadDetail]);

  const activeStepIdx = complaint ? PROGRESS_STEPS.indexOf(complaint.status) : -1;
  const beforeImageSrc =
    complaint?.imageUrl || media?.dataUrl || resolveSampleImageUrl(complaint?.sampleImageKey);
  const afterImageSrc = complaint?.resolutionImageUrl || resolutionMedia?.dataUrl || undefined;
  const canCitizenModify =
    Boolean(user && complaint && complaint.ownerId === user.uid && complaint.status === 'Submitted');

  const handleCitizenSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setError(null);
    setNotice(null);
    if (editTitle.trim().length < VALIDATION_LIMITS.titleMin) {
      setError(`Title must be at least ${VALIDATION_LIMITS.titleMin} characters.`);
      return;
    }
    if (editDesc.trim().length < VALIDATION_LIMITS.descriptionMin) {
      setError(`Description must be at least ${VALIDATION_LIMITS.descriptionMin} characters.`);
      return;
    }
    setSaving(true);
    try {
      await updateComplaintByCitizen({
        complaintId: complaint.id,
        title: editTitle,
        description: editDesc,
        locationText: editLoc,
        landmark: editLandmark,
        ward: editWard,
      });
      setEditing(false);
      setNotice('Complaint details updated.');
      await loadDetail();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCitizenCancel = async () => {
    if (!complaint) return;
    setCanceling(true);
    try {
      await cancelComplaintByCitizen(complaint.id);
      onNavigate('/complaints');
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
      setCanceling(false);
      setConfirmCancel(false);
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'complaint-detail', id: complaintId }}
      onNavigate={onNavigate}
      breadcrumb={isAdmin ? 'Authority Console / Complaint Tracking' : 'Citizen Portal / Complaint Tracking'}
      title={complaint?.complaintCode || 'Complaint Details'}
      actionButton={
        <button
          type="button"
          onClick={() => onNavigate(isAdmin ? '/authority/manage' : '/complaints')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to list
        </button>
      }
    >
      {notice && (
        <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-24 bg-slate-200 rounded-lg animate-pulse" />
          <div className="h-64 bg-slate-200 rounded-lg animate-pulse" />
        </div>
      ) : error && !complaint ? (
        <div className="p-6 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4">
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={loadDetail}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-900 hover:underline cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !complaint ? (
        <div className="p-12 bg-white border border-slate-200 rounded-lg text-center">
          <h2 className="text-base font-semibold text-slate-900">Complaint not found</h2>
          <p className="text-xs text-slate-500 mt-1">
            The requested record may have been removed or belongs to another citizen account.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Status Stepper */}
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {complaint.complaintCode}
                  {complaint.isSampleData && ' · Sample Demonstration Record'}
                </p>
                <h2 className="text-xl font-bold text-slate-900 mt-1">{complaint.title}</h2>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <SeverityLabel severity={complaint.severity} />
                <StatusLabel status={complaint.status} />
                {canCitizenModify && !editing && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    {confirmCancel ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={canceling}
                          onClick={handleCitizenCancel}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                        >
                          {canceling ? 'Removing...' : 'Confirm Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancel(false)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 border border-slate-300 rounded-md cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {complaint.status === 'Rejected' ? (
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                This complaint has been marked as Rejected. Review the official remarks timeline below for details.
              </div>
            ) : (
              <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {PROGRESS_STEPS.map((step, idx) => {
                  const completed = activeStepIdx >= idx;
                  const current = activeStepIdx === idx;
                  return (
                    <li
                      key={step}
                      className={`p-3 rounded-lg border text-xs ${
                        current
                          ? 'border-blue-700 bg-blue-50 text-blue-900 font-semibold'
                          : completed
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-medium'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {completed ? (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <span className="font-mono tabular-nums">{idx + 1}.</span>
                        )}
                        <span className="truncate">{step}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left Details, Before/After & Updates */}
            <div className="lg:col-span-7 space-y-6">
              {editing ? (
                <form
                  onSubmit={handleCitizenSave}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h3 className="text-base font-semibold text-slate-900">Edit Submitted Complaint</h3>
                  <p className="text-xs text-slate-500">
                    Edits are allowed while status remains Submitted.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                    <input
                      type="text"
                      required
                      maxLength={VALIDATION_LIMITS.titleMax}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                    <textarea
                      rows={4}
                      required
                      maxLength={VALIDATION_LIMITS.descriptionMax}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
                      <input
                        type="text"
                        required
                        maxLength={VALIDATION_LIMITS.locationMax}
                        value={editLoc}
                        onChange={(e) => setEditLoc(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Landmark</label>
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.landmarkMax}
                        value={editLandmark}
                        onChange={(e) => setEditLandmark(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ward</label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.wardMax}
                      value={editWard}
                      onChange={(e) => setEditWard(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                    >
                      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                  <h3 className="text-base font-semibold text-slate-900">Report Details</h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {complaint.description}
                  </p>
                  <dl className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-xs">
                    <div>
                      <dt className="text-slate-500">Category</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{complaint.category}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Assigned Department</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{complaint.department}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Assigned Officer</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {complaint.assignedOfficerName || 'Pending assignment'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Reported By</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{complaint.ownerName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Ward / Area</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{complaint.ward || 'Not specified'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Landmark</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{complaint.landmark || 'Not specified'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Submitted On</dt>
                      <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatDateTime(complaint.createdAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Last Updated</dt>
                      <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatDateTime(complaint.updatedAt)}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}

              {/* Before & After Evidence */}
              {(beforeImageSrc || afterImageSrc) && (
                <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      {afterImageSrc ? 'Before & After Photographic Evidence' : 'Attached Photograph'}
                    </h3>
                    {afterImageSrc && (
                      <span className="text-[11px] text-slate-500">
                        Manual human inspection · Automated SSIM planned
                      </span>
                    )}
                  </div>
                  <div className={`grid gap-4 ${afterImageSrc ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                    {beforeImageSrc && (
                      <figure className="space-y-1.5">
                        <div className="h-56 w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                          <SafeImage
                            src={beforeImageSrc}
                            alt={`Before photo for ${complaint.title}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <figcaption className="text-xs font-medium text-slate-600">
                          Citizen Report Evidence (Before)
                        </figcaption>
                      </figure>
                    )}
                    {afterImageSrc && (
                      <figure className="space-y-1.5">
                        <div className="h-56 w-full rounded-lg overflow-hidden border border-emerald-200 bg-slate-100">
                          <SafeImage
                            src={afterImageSrc}
                            alt={`Resolution proof for ${complaint.title}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <figcaption className="text-xs font-medium text-emerald-800">
                          Authority Resolution Evidence (After)
                        </figcaption>
                      </figure>
                    )}
                  </div>
                </section>
              )}

              {/* Updates Timeline */}
              <section className="bg-white border border-slate-200 rounded-lg p-6">
                <h3 className="text-base font-semibold text-slate-900 mb-4">Updates Timeline</h3>
                {updates.length === 0 ? (
                  <p className="text-xs text-slate-500">No timeline entries recorded yet.</p>
                ) : (
                  <ul className="space-y-4">
                    {updates.map((upd) => (
                      <li key={upd.id} className="pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-semibold text-slate-900">
                            {upd.authorName} · {upd.authorRole}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatDateTime(upd.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{upd.message}</p>
                        <div className="mt-1.5">
                          <StatusLabel status={upd.newStatus} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Right Map & AI Inspection */}
            <aside className="lg:col-span-5 space-y-6">
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Location</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{complaint.locationText}</p>
                    {complaint.landmark && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Landmark: {complaint.landmark}
                      </p>
                    )}
                  </div>
                </div>
                {typeof complaint.latitude === 'number' && typeof complaint.longitude === 'number' ? (
                  <>
                    <CivicMap
                      mode="single"
                      latitude={complaint.latitude}
                      longitude={complaint.longitude}
                      title={complaint.title}
                      severity={complaint.severity}
                      heightClass="h-[240px]"
                    />
                    <p className="text-xs font-mono tabular-nums text-slate-500 text-right">
                      {complaint.latitude.toFixed(5)}, {complaint.longitude.toFixed(5)}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 pt-1">
                    No GPS pin coordinates were provided with this complaint.
                  </p>
                )}
              </section>

              {aiAnalyses.length > 0 && (
                <section className="bg-blue-50 border border-blue-200 rounded-lg p-5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">Saved AI Image Inspection</span>
                    <span className="font-mono text-[11px] text-slate-600">
                      {aiAnalyses[0].modelName}
                    </span>
                  </div>
                  <p className="text-slate-800">
                    Predicted category:{' '}
                    <span className="font-semibold">{aiAnalyses[0].predictedCategory}</span>
                    {aiAnalyses[0].suggestedUrgency && ` · Suggested urgency: ${aiAnalyses[0].suggestedUrgency}`}
                  </p>
                  <p className="text-slate-700 leading-relaxed">{aiAnalyses[0].explanation}</p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Analyzed: {formatDateTime(aiAnalyses[0].createdAt)}
                  </p>
                </section>
              )}

              <section className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-xs font-semibold text-slate-900">AI / ML Verification Note</h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Gemini multimodal photo classification and <span className="font-mono">gemini-embedding-2</span>{' '}
                  hybrid duplicate detection run live via server APIs. Custom YOLOv11 detection,
                  XGBoost severity scoring, and automated SSIM before/after verification remain
                  modular integration points.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/assistant')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                    Ask AI about status
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/about')}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                  >
                    View ML specs
                  </button>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
