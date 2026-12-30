import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, Bot, FilePlus2, RefreshCw, UserCircle } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { SeverityLabel, StatusLabel, formatShortDate } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { listMyComplaints } from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { Complaint } from '../types/civic';

interface CitizenDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function CitizenDashboardPage({ onNavigate }: CitizenDashboardPageProps) {
  const { user, profile, authReady, unreadNotifications } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const metrics = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter(
      (c) => c.status === 'Submitted' || c.status === 'Under Review',
    ).length;
    const inProgress = complaints.filter(
      (c) => c.status === 'Verified' || c.status === 'Assigned' || c.status === 'In Progress',
    ).length;
    const resolved = complaints.filter((c) => c.status === 'Resolved').length;
    const rejected = complaints.filter((c) => c.status === 'Rejected').length;
    return { total, pending, inProgress, resolved, rejected };
  }, [complaints]);

  const chartData = useMemo(
    () => [
      { label: 'Pending', count: metrics.pending, fill: '#d97706' },
      { label: 'Active', count: metrics.inProgress, fill: '#1d4ed8' },
      { label: 'Resolved', count: metrics.resolved, fill: '#059669' },
      { label: 'Rejected', count: metrics.rejected, fill: '#dc2626' },
    ],
    [metrics],
  );

  const recent = complaints.slice(0, 6);

  return (
    <WorkspaceShell
      route={{ page: 'dashboard' }}
      onNavigate={onNavigate}
      breadcrumb={`Citizen Portal / Welcome, ${profile?.displayName || user?.displayName || 'Citizen'}`}
      title="Citizen Dashboard"
      actionButton={
        <button
          type="button"
          onClick={() => onNavigate('/submit')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Submit New Complaint</span>
          <span className="sm:hidden">New</span>
        </button>
      }
    >
      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-4">
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-900 hover:underline whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* 5-KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8" aria-label="Complaint summary">
        {[
          { label: 'Total Submitted', value: metrics.total, note: 'All personal reports' },
          { label: 'Pending Review', value: metrics.pending, note: 'Submitted / review' },
          { label: 'In Progress', value: metrics.inProgress, note: 'Verified / assigned / active' },
          { label: 'Resolved', value: metrics.resolved, note: 'Closed with proof' },
          { label: 'Rejected', value: metrics.rejected, note: 'Review remarks' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            {loading ? (
              <div className="h-8 w-12 bg-slate-100 rounded mt-2 animate-pulse" />
            ) : (
              <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {kpi.value}
              </p>
            )}
            <p className="text-[11px] text-slate-500 mt-1.5">{kpi.note}</p>
          </div>
        ))}
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Recent Complaints */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Complaints</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live records stored in Firestore for your account
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/complaints')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              View all →
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">No complaints submitted yet</p>
              <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
                Report your first road pothole, garbage pile, water leak, streetlight, or drainage
                issue to receive a unique tracking code.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/submit')}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                Submit First Complaint
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-6">Complaint</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recent.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => onNavigate(`/complaints/${c.id}`)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-6">
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {c.complaintCode}
                          {c.isSampleData && ' · Sample'}
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5 line-clamp-1">{c.title}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {c.category}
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
          )}
        </section>

        {/* Right column: Chart, Shortcuts & AI Help */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-1">Status Breakdown</h2>
            <p className="text-xs text-slate-500 mb-4">Your submitted complaints by stage</p>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {chartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Account Shortcuts</h2>
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Edit profile
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/notifications')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-800 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Bell className="w-4 h-4 text-blue-700" aria-hidden="true" />
                Notifications
              </span>
              <span className="font-mono tabular-nums text-slate-600">
                {unreadNotifications > 0 ? `${unreadNotifications} unread` : 'All caught up'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs text-slate-800 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <UserCircle className="w-4 h-4 text-slate-600" aria-hidden="true" />
                {profile?.ward || 'Add ward & phone'}
              </span>
              <span className="text-slate-500">
                {user?.emailVerified ? 'Verified' : 'Unverified'}
              </span>
            </button>
          </section>

          <section className="bg-slate-900 text-white rounded-lg p-6">
            <Bot className="w-5 h-5 text-blue-400 mb-3" aria-hidden="true" />
            <h2 className="text-base font-semibold">Need help describing an issue?</h2>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Use the bilingual Gemini AI Assistant in English or Telugu to draft clear complaints,
              choose categories, or check your complaint status.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/assistant')}
              className="mt-4 w-full py-2 px-4 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Open AI Assistant
            </button>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  );
}
