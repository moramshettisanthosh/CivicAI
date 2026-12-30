import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, RefreshCw, XCircle } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { formatDateTime } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { listDuplicateCandidates, reviewDuplicateCandidate } from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { DuplicateCandidateRecord } from '../types/civic';

interface DuplicateReviewPageProps {
  onNavigate: (path: string) => void;
}

export function DuplicateReviewPage({ onNavigate }: DuplicateReviewPageProps) {
  const { user, profile, authReady, isAdmin } = useAuth();
  const [items, setItems] = useState<DuplicateCandidateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Confirmed' | 'Dismissed'>('Pending');
  const [actingId, setActingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listDuplicateCandidates();
      setItems(list);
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

  const filtered = useMemo(
    () => items.filter((it) => (statusFilter === 'ALL' ? true : it.reviewStatus === statusFilter)),
    [items, statusFilter],
  );

  const handleReview = async (
    record: DuplicateCandidateRecord,
    status: 'Confirmed' | 'Dismissed',
  ) => {
    if (!user) return;
    setActingId(record.id);
    setNotice(null);
    setError(null);
    try {
      await reviewDuplicateCandidate({
        id: record.id,
        sourceComplaintCode: record.sourceComplaintCode,
        candidateComplaintCode: record.candidateComplaintCode,
        status,
        authorityId: user.uid,
        authorityName: profile?.displayName || user.displayName || 'Authority Admin',
      });
      setNotice(
        `Marked ${record.sourceComplaintCode} vs ${record.candidateComplaintCode} as ${status}.`,
      );
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setActingId(null);
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'authority-duplicates' }}
      onNavigate={onNavigate}
      breadcrumb="Authority Console / Duplicate Detection"
      title="Duplicate Review Queue"
      actionButton={
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Refresh
        </button>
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

      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          Candidates flagged by <span className="font-mono">gemini-embedding-2</span> cosine
          similarity and Haversine GPS proximity. Human sign-off is required before linking tickets.
        </div>
        <select
          value={statusFilter}
          aria-label="Filter duplicate candidates by review status"
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL' | 'Pending' | 'Confirmed' | 'Dismissed')
          }
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
        >
          <option value="Pending">Pending review</option>
          <option value="Confirmed">Confirmed duplicates</option>
          <option value="Dismissed">Dismissed</option>
          <option value="ALL">All statuses</option>
        </select>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Copy className="w-7 h-7 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">
              No duplicate candidates in this view
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Potential duplicates appear here when complaints match semantically and geographically
              during submission.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/complaints/${item.sourceComplaintId}`)}
                      className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      {item.sourceComplaintCode}
                    </button>
                    <span className="text-slate-400">vs</span>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/complaints/${item.candidateComplaintId}`)}
                      className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      {item.candidateComplaintCode}
                    </button>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-slate-700">{item.reviewStatus}</span>
                    {item.modelName && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {item.modelName}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">
                    Hybrid score:{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {(item.combinedScore * 100).toFixed(1)}%
                    </span>
                    {typeof item.distanceMeters === 'number' &&
                      ` · GPS distance: ${item.distanceMeters} m`}
                    {typeof item.textSimilarity === 'number' &&
                      ` · Text similarity: ${(item.textSimilarity * 100).toFixed(1)}%`}
                  </p>
                  <p className="text-xs text-slate-600">{item.reason}</p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    Flagged {formatDateTime(item.createdAt)}
                  </p>
                </div>

                {item.reviewStatus === 'Pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actingId === item.id}
                      onClick={() => handleReview(item, 'Confirmed')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Confirm Duplicate
                    </button>
                    <button
                      type="button"
                      disabled={actingId === item.id}
                      onClick={() => handleReview(item, 'Dismissed')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </WorkspaceShell>
  );
}
