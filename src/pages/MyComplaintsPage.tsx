import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, RefreshCw, Search } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { SeverityLabel, StatusLabel, formatShortDate } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { listMyComplaints } from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  type Complaint,
  type ComplaintCategory,
  type ComplaintSeverity,
  type ComplaintStatus,
} from '../types/civic';

interface MyComplaintsPageProps {
  onNavigate: (path: string) => void;
}

const URGENCY_RANK: Record<ComplaintSeverity, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const PAGE_SIZE = 10;

export function MyComplaintsPage({ onNavigate }: MyComplaintsPageProps) {
  const { user, authReady } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplaintStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ComplaintCategory>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'urgency'>('newest');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const items = await listMyComplaints(user.uid);
      setComplaints(items);
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user) return;
    void loadData();
  }, [authReady, user, loadData]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = complaints.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.complaintCode.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.locationText.toLowerCase().includes(q) ||
        (c.landmark || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0);
      }
      if (sortBy === 'urgency') {
        return (URGENCY_RANK[b.severity] || 0) - (URGENCY_RANK[a.severity] || 0);
      }
      return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
    });
  }, [complaints, searchQuery, statusFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <WorkspaceShell
      route={{ page: 'complaints' }}
      onNavigate={onNavigate}
      breadcrumb="Citizen Portal / Complaint History"
      title="My Complaints"
      actionButton={
        <button
          type="button"
          onClick={() => onNavigate('/submit')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
          New Complaint
        </button>
      }
    >
      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-4">
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-900 hover:underline cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative sm:col-span-2">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ID, title, category, or address..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          aria-label="Filter by category"
          onChange={(e) => {
            setCategoryFilter(e.target.value as 'ALL' | ComplaintCategory);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
        >
          <option value="ALL">All categories</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          aria-label="Filter by status"
          onChange={(e) => {
            setStatusFilter(e.target.value as 'ALL' | ComplaintStatus);
            setPage(1);
          }}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
        >
          <option value="ALL">All statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            aria-label="Sort complaints"
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'urgency')}
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="urgency">Highest urgency</option>
          </select>
          <button
            type="button"
            onClick={loadData}
            className="p-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh complaints"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {complaints.length === 0
                ? 'You have not submitted any complaints yet'
                : 'No complaints match your current filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {complaints.length === 0
                ? 'Click below to file your first civic issue report with photo and map coordinates.'
                : 'Try clearing your search or selecting all categories/statuses.'}
            </p>
            {complaints.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/submit')}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                Submit Complaint
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50">
                    <th className="py-3 px-6">Tracking ID &amp; Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paged.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => onNavigate(`/complaints/${c.id}`)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-6 max-w-sm">
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {c.complaintCode}
                          {c.isSampleData && ' · Sample Record'}
                          {c.status === 'Submitted' && ' · Editable'}
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5 truncate">{c.title}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{c.locationText}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {c.category}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {c.department}
                      </td>
                      <td className="py-3.5 px-4">
                        <SeverityLabel severity={c.severity} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={c.status} />
                      </td>
                      <td className="py-3.5 px-6 text-right text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatShortDate(c.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 border border-slate-300 bg-white rounded-md font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="font-mono tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 border border-slate-300 bg-white rounded-md font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </WorkspaceShell>
  );
}
