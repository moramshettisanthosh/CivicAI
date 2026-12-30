import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { formatDateTime } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { listAuditLogs } from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { AuditLogEntry } from '../types/civic';

interface AuditLogsPageProps {
  onNavigate: (path: string) => void;
}

export function AuditLogsPage({ onNavigate }: AuditLogsPageProps) {
  const { user, authReady, isAdmin } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAuditLogs();
      setLogs(list);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.authorityName.toLowerCase().includes(q) ||
        (l.targetLabel || '').toLowerCase().includes(q) ||
        (l.remarks || '').toLowerCase().includes(q),
    );
  }, [logs, search]);

  return (
    <WorkspaceShell
      route={{ page: 'authority-audit' }}
      onNavigate={onNavigate}
      breadcrumb="Authority Console / Accountability"
      title="Authority Audit Logs"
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
      {error && (
        <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action, officer, complaint ID, or remark..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </div>
        <p className="text-xs text-slate-500">
          Immutable log enforced by Firestore rules (no edit or delete allowed)
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <History className="w-7 h-7 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">No audit entries recorded yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Every authority status update, deletion, duplicate decision, and department/officer
              creation is logged here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Authority</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">Transition</th>
                  <th className="py-3 px-5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {log.authorityName}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-blue-800 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.targetLabel || log.targetId}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {log.previousStatus && log.newStatus
                        ? `${log.previousStatus} → ${log.newStatus}`
                        : '—'}
                    </td>
                    <td className="py-3 px-5 text-slate-600 max-w-xs truncate">
                      {log.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </WorkspaceShell>
  );
}
