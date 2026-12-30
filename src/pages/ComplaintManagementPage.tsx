import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Loader2, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { SeverityLabel, StatusLabel, formatShortDate } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import {
  authorityUpdateComplaint,
  compressImageForFirestore,
  deleteComplaintAdmin,
  listAllComplaints,
  listDepartments,
  listOfficers,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { dataUrlToBlob, tryUploadToFirebaseStorage } from '../lib/storageService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  COMPLAINT_STATUSES,
  DEFAULT_DEPARTMENT_NAMES,
  VALIDATION_LIMITS,
  type Complaint,
  type ComplaintCategory,
  type ComplaintSeverity,
  type ComplaintStatus,
  type Department,
  type Officer,
} from '../types/civic';

interface ComplaintManagementPageProps {
  onNavigate: (path: string) => void;
}

export function ComplaintManagementPage({ onNavigate }: ComplaintManagementPageProps) {
  const { user, profile, authReady, isAdmin } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [searchLocation, setSearchLocation] = useState('');
  const [wardFilter, setWardFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ComplaintCategory>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | ComplaintSeverity>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplaintStatus>('ALL');

  // Edit modal state
  const [editing, setEditing] = useState<Complaint | null>(null);
  const [editStatus, setEditStatus] = useState<ComplaintStatus>('Under Review');
  const [editDept, setEditDept] = useState<string>('Unassigned');
  const [editOfficerId, setEditOfficerId] = useState<string>('');
  const [editSeverity, setEditSeverity] = useState<ComplaintSeverity>('Medium');
  const [editRemark, setEditRemark] = useState('');
  const [resolutionMedia, setResolutionMedia] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    fileName: string;
  } | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Inline delete confirm (avoids window.confirm)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [items, depts, offs] = await Promise.all([
        listAllComplaints(),
        listDepartments().catch(() => [] as Department[]),
        listOfficers().catch(() => [] as Officer[]),
      ]);
      setComplaints(items);
      setDepartments(depts);
      setOfficers(offs);
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    void loadData();
  }, [authReady, user, isAdmin, loadData]);

  const availableDepartmentNames = useMemo(() => {
    if (departments.length > 0) {
      return ['Unassigned', ...departments.map((d) => d.name)];
    }
    return [...DEFAULT_DEPARTMENT_NAMES];
  }, [departments]);

  const availableWards = useMemo(() => {
    const set = new Set<string>();
    for (const c of complaints) {
      if (c.ward?.trim()) set.add(c.ward.trim());
    }
    return Array.from(set).sort();
  }, [complaints]);

  const filteredOfficers = useMemo(() => {
    if (editDept === 'Unassigned') return officers;
    return officers.filter((o) => o.departmentName === editDept);
  }, [officers, editDept]);

  const filtered = useMemo(() => {
    const q = searchLocation.trim().toLowerCase();
    return complaints.filter((c) => {
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (severityFilter !== 'ALL' && c.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (wardFilter !== 'ALL' && (c.ward?.trim() || '') !== wardFilter) return false;
      if (!q) return true;
      return (
        c.complaintCode.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.locationText.toLowerCase().includes(q) ||
        (c.ward || '').toLowerCase().includes(q)
      );
    });
  }, [complaints, searchLocation, wardFilter, categoryFilter, severityFilter, statusFilter]);

  const openEditor = (complaint: Complaint) => {
    setEditing(complaint);
    setEditStatus(complaint.status);
    setEditDept(complaint.department || 'Unassigned');
    setEditOfficerId(complaint.assignedOfficerId || '');
    setEditSeverity(complaint.severity);
    setEditRemark('');
    setResolutionMedia(null);
    setSaveError(null);
  };

  const handleResolutionPhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveError(null);
    setCompressingPhoto(true);
    try {
      const compressed = await compressImageForFirestore(file);
      setResolutionMedia(compressed);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to process resolution photo.');
    } finally {
      setCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !user) return;
    setSaveError(null);
    const cleanRemark = editRemark.trim();
    if (cleanRemark.length < VALIDATION_LIMITS.remarkMin) {
      setSaveError(`Please enter an official remark (at least ${VALIDATION_LIMITS.remarkMin} characters).`);
      return;
    }

    const matchedDept = departments.find((d) => d.name === editDept);
    const matchedOfficer = officers.find((o) => o.id === editOfficerId);

    setSaving(true);
    try {
      let resolutionImageUrl: string | undefined;
      if (resolutionMedia) {
        const blob = dataUrlToBlob(resolutionMedia.dataUrl);
        const uploaded = await tryUploadToFirebaseStorage({
          file: blob,
          mimeType: resolutionMedia.mimeType,
          ownerId: editing.ownerId,
          complaintId: `${editing.id}_after`,
          fileName: resolutionMedia.fileName,
        });
        if (uploaded.backend === 'firebase_storage' && uploaded.url) {
          resolutionImageUrl = uploaded.url;
        }
      }

      await authorityUpdateComplaint({
        complaintId: editing.id,
        complaintCode: editing.complaintCode,
        ownerId: editing.ownerId,
        previousStatus: editing.status,
        authorityId: user.uid,
        authorityName: profile?.displayName || user.displayName || 'Authority Admin',
        status: editStatus,
        department: editDept,
        assignedDepartmentId: matchedDept?.id,
        assignedOfficerId: matchedOfficer?.id,
        assignedOfficerName: matchedOfficer?.fullName,
        severity: editSeverity,
        remark: cleanRemark,
        resolutionMedia,
        resolutionImageUrl,
      });
      setNotice(`Updated ${editing.complaintCode} to ${editStatus} (${editDept}). Audit log recorded.`);
      setEditing(null);
      await loadData();
    } catch (err) {
      setSaveError(parseFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, code: string) => {
    if (!user) return;
    try {
      await deleteComplaintAdmin(
        id,
        code,
        user.uid,
        profile?.displayName || user.displayName || 'Authority Admin',
      );
      setPendingDeleteId(null);
      setNotice(`Removed record ${code} from Firestore (audit logged).`);
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'authority-manage' }}
      onNavigate={onNavigate}
      breadcrumb="Authority Console / Ticket Triage"
      title="Complaint Management"
      actionButton={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/authority/duplicates')}
            className="hidden sm:inline-flex items-center px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Duplicate Review
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      }
    >
      {notice && (
        <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {error && (
        <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Multi-facet Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={searchLocation}
            onChange={(e) => setSearchLocation(e.target.value)}
            placeholder="Filter by location, ID, or title..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>
        <select
          value={wardFilter}
          onChange={(e) => setWardFilter(e.target.value)}
          aria-label="Filter by ward"
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="ALL">All wards</option>
          {availableWards.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | ComplaintCategory)}
          aria-label="Filter by category"
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="ALL">All categories</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | ComplaintSeverity)}
          aria-label="Filter by severity"
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="ALL">All severities</option>
          {COMPLAINT_SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ComplaintStatus)}
          aria-label="Filter by status"
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="ALL">All statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-600">
            No complaints match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Complaint</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Department / Officer</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-5 max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/complaints/${c.id}`)}
                        className="text-left cursor-pointer group"
                      >
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {c.complaintCode}
                          {c.ward && ` · ${c.ward}`}
                          {c.isSampleData && ' · Sample'}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 truncate">
                          {c.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{c.locationText}</p>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{c.category}</td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{c.department}</p>
                      {c.assignedOfficerName && (
                        <p className="text-[11px] text-slate-500">{c.assignedOfficerName}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <SeverityLabel severity={c.severity} />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatShortDate(c.createdAt)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditor(c)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                        >
                          Update
                        </button>
                        {pendingDeleteId === c.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id, c.complaintCode)}
                              className="px-2 py-1.5 text-[11px] font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2 py-1.5 text-[11px] font-semibold text-slate-600 border border-slate-300 rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(c.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                            aria-label={`Delete ${c.complaintCode}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Update Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => !saving && setEditing(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSave}
            className="relative z-10 w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl my-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">{editing.complaintCode}</p>
                <h2 className="text-lg font-bold text-slate-900 leading-snug mt-0.5">
                  Update Assignment &amp; Resolution
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close update dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="upd-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  New status
                </label>
                <select
                  id="upd-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {COMPLAINT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="upd-sev" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Priority / Severity
                </label>
                <select
                  id="upd-sev"
                  value={editSeverity}
                  onChange={(e) => setEditSeverity(e.target.value as ComplaintSeverity)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {COMPLAINT_SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="upd-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assign department
                </label>
                <select
                  id="upd-dept"
                  value={editDept}
                  onChange={(e) => {
                    setEditDept(e.target.value);
                    setEditOfficerId('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {availableDepartmentNames.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="upd-off" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assign officer (optional)
                </label>
                <select
                  id="upd-off"
                  value={editOfficerId}
                  onChange={(e) => setEditOfficerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="">Unassigned</option>
                  {filteredOfficers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.fullName} ({o.designation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="upd-remark" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Official timeline remark *
              </label>
              <textarea
                id="upd-remark"
                rows={3}
                required
                minLength={VALIDATION_LIMITS.remarkMin}
                maxLength={VALIDATION_LIMITS.remarkMax}
                value={editRemark}
                onChange={(e) => setEditRemark(e.target.value)}
                placeholder="e.g., Field inspection completed; repair crew patched road surface."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            {/* Resolution Photo Upload */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Resolution proof photograph (optional &ldquo;After&rdquo; photo)
              </label>
              {resolutionMedia ? (
                <div className="flex items-center justify-between gap-3 p-2.5 border border-emerald-200 bg-emerald-50 rounded-lg text-xs text-emerald-900">
                  <span className="truncate font-mono">
                    {resolutionMedia.fileName} · {(resolutionMedia.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => setResolutionMedia(null)}
                    className="font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 border border-dashed border-slate-300 rounded-lg p-3.5 bg-slate-50 hover:bg-slate-100 text-xs text-slate-600 cursor-pointer">
                  {compressingPhoto ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-700" aria-hidden="true" />
                  ) : (
                    <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  )}
                  <span>
                    {compressingPhoto ? 'Compressing proof image...' : 'Attach after-repair JPG, PNG, or WebP'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleResolutionPhotoChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {saveError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
                {saveError}
              </p>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || compressingPhoto}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </WorkspaceShell>
  );
}
