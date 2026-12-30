import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Database, Download, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { CivicMap } from '../components/CivicMap';
import { SeverityLabel, StatusLabel, formatShortDate } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import {
  listAllComplaints,
  listDuplicateCandidates,
  seedSampleComplaintsForDemo,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { escapeCsvCell } from '../lib/similarity';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  type Complaint,
  type DuplicateCandidateRecord,
} from '../types/civic';

interface AuthorityDashboardPageProps {
  onNavigate: (path: string) => void;
}

const PIE_COLORS: Record<string, string> = {
  Submitted: '#64748b',
  'Under Review': '#2563eb',
  Verified: '#0891b2',
  Assigned: '#4f46e5',
  'In Progress': '#d97706',
  Resolved: '#059669',
  Rejected: '#dc2626',
};

const URGENCY_COLORS: Record<string, string> = {
  Low: '#64748b',
  Medium: '#2563eb',
  High: '#d97706',
  Critical: '#dc2626',
};

function formatDurationHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${hours.toFixed(1)} hrs`;
  return `${(hours / 24).toFixed(1)} days`;
}

export function AuthorityDashboardPage({ onNavigate }: AuthorityDashboardPageProps) {
  const { user, profile, authReady, isAdmin } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCandidateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [items, dupes] = await Promise.all([
        listAllComplaints(),
        listDuplicateCandidates().catch(() => [] as DuplicateCandidateRecord[]),
      ]);
      setComplaints(items);
      setDuplicates(dupes);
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

  const handleLoadSamples = async () => {
    setSeeding(true);
    setNotice(null);
    setError(null);
    try {
      const count = await seedSampleComplaintsForDemo(profile?.displayName || 'Authority Admin');
      setNotice(`Loaded ${count} clearly labeled sample demonstration complaints into Firestore.`);
      await loadData();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Complaint ID',
      'Title',
      'Category',
      'Severity',
      'Status',
      'Department',
      'Assigned Officer',
      'Ward',
      'Location',
      'Landmark',
      'Latitude',
      'Longitude',
      'Reported By',
      'Created At',
      'Resolved At',
      'Sample Data',
    ];
    const rows = complaints.map((c) => [
      c.complaintCode,
      c.title,
      c.category,
      c.severity,
      c.status,
      c.department,
      c.assignedOfficerName || '',
      c.ward || '',
      c.locationText,
      c.landmark || '',
      c.latitude ?? '',
      c.longitude ?? '',
      c.ownerName,
      c.createdAt ? c.createdAt.toISOString() : '',
      c.resolvedAt ? c.resolvedAt.toISOString() : '',
      c.isSampleData ? 'Yes' : 'No',
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicai-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const metrics = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter(
      (c) => c.status === 'Submitted' || c.status === 'Under Review',
    ).length;
    const highPriority = complaints.filter(
      (c) =>
        (c.severity === 'High' || c.severity === 'Critical') &&
        c.status !== 'Resolved' &&
        c.status !== 'Rejected',
    ).length;
    const resolved = complaints.filter((c) => c.status === 'Resolved').length;
    const sampleCount = complaints.filter((c) => c.isSampleData).length;

    const resolutionHours = complaints
      .filter((c) => c.status === 'Resolved' && c.resolvedAt && c.createdAt)
      .map((c) => Math.max(0, (c.resolvedAt!.getTime() - c.createdAt!.getTime()) / 3_600_000));
    const avgResolutionHours =
      resolutionHours.length > 0
        ? resolutionHours.reduce((sum, h) => sum + h, 0) / resolutionHours.length
        : null;

    return {
      total,
      pending,
      highPriority,
      resolved,
      sampleCount,
      avgResolutionHours,
      resolvedWithTimestamp: resolutionHours.length,
    };
  }, [complaints]);

  const dupeStats = useMemo(() => {
    return {
      pending: duplicates.filter((d) => d.reviewStatus === 'Pending').length,
      confirmed: duplicates.filter((d) => d.reviewStatus === 'Confirmed').length,
      dismissed: duplicates.filter((d) => d.reviewStatus === 'Dismissed').length,
    };
  }, [duplicates]);

  const categoryChartData = useMemo(
    () =>
      COMPLAINT_CATEGORIES.map((cat) => ({
        name: cat
          .replace(' Accumulation', '')
          .replace(' Problems', '')
          .replace(' Infrastructure', '')
          .replace('Lighting', 'Lights'),
        count: complaints.filter((c) => c.category === cat).length,
      })),
    [complaints],
  );

  const statusPieData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of complaints) {
      counts[c.status] = (counts[c.status] || 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [complaints]);

  const wardChartData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of complaints) {
      const label = c.ward?.trim() || 'Unspecified';
      map[label] = (map[label] || 0) + 1;
    }
    return Object.entries(map)
      .map(([ward, count]) => ({ ward, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [complaints]);

  const urgencyChartData = useMemo(
    () =>
      COMPLAINT_SEVERITIES.map((sev) => ({
        name: sev,
        count: complaints.filter((c) => c.severity === sev).length,
        fill: URGENCY_COLORS[sev],
      })),
    [complaints],
  );

  const monthlyTrendData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of complaints) {
      if (!c.createdAt) continue;
      const key = `${c.createdAt.getFullYear()}-${String(c.createdAt.getMonth() + 1).padStart(2, '0')}`;
      map[key] = (map[key] || 0) + 1;
    }
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));
  }, [complaints]);

  const departmentPerformance = useMemo(() => {
    const map: Record<string, { dept: string; total: number; open: number; resolved: number }> = {};
    for (const c of complaints) {
      const key = c.department || 'Unassigned';
      if (!map[key]) map[key] = { dept: key, total: 0, open: 0, resolved: 0 };
      map[key].total += 1;
      if (c.status === 'Resolved') map[key].resolved += 1;
      else if (c.status !== 'Rejected') map[key].open += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [complaints]);

  const priorityQueue = useMemo(
    () =>
      complaints
        .filter((c) => (c.severity === 'Critical' || c.severity === 'High') && c.status !== 'Resolved')
        .slice(0, 6),
    [complaints],
  );

  return (
    <WorkspaceShell
      route={{ page: 'authority' }}
      onNavigate={onNavigate}
      breadcrumb="Authority Console / Analytics & Overview"
      title="Authority Dashboard"
      actionButton={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={complaints.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={handleLoadSamples}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {seeding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Load Sample Data (6)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/authority/manage')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Manage
          </button>
        </div>
      }
    >
      {notice && (
        <div className="mb-6 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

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

      {/* 5-KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {[
          {
            label: 'Total Complaints',
            value: String(metrics.total),
            note:
              metrics.sampleCount > 0
                ? `${metrics.sampleCount} sample record${metrics.sampleCount === 1 ? '' : 's'}`
                : 'Live Firestore records',
          },
          { label: 'Pending Review', value: String(metrics.pending), note: 'Awaiting triage' },
          {
            label: 'High Priority Active',
            value: String(metrics.highPriority),
            note: 'High & Critical open',
          },
          { label: 'Resolved', value: String(metrics.resolved), note: 'Closed with remarks' },
          {
            label: 'Avg Resolution Time',
            value:
              metrics.avgResolutionHours !== null
                ? formatDurationHours(metrics.avgResolutionHours)
                : '—',
            note:
              metrics.resolvedWithTimestamp > 0
                ? `From ${metrics.resolvedWithTimestamp} closed ticket(s)`
                : 'Requires resolved timestamps',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            {loading ? (
              <div className="h-8 w-14 bg-slate-100 rounded mt-2 animate-pulse" />
            ) : (
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {kpi.value}
              </p>
            )}
            <p className="text-[11px] text-slate-500 mt-1.5">{kpi.note}</p>
          </div>
        ))}
      </section>

      {/* Primary Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-slate-900">Complaints by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution across all 7 civic sectors</p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 12, left: -20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Bar dataKey="count" fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-slate-900">Status Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Current lifecycle stage across all tickets</p>
          {statusPieData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
              No complaint records yet.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {statusPieData.map((entry) => (
                      <Cell key={entry.name} fill={PIE_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Secondary Analytics Row: Ward, Urgency, Monthly Trend */}
      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-900">Complaints by Ward</h2>
          <p className="text-xs text-slate-500 mb-4">Top reported municipal wards</p>
          {wardChartData.length === 0 ? (
            <p className="text-xs text-slate-500 py-14 text-center">No ward data yet.</p>
          ) : (
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wardChartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="ward" tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-900">Urgency Breakdown</h2>
          <p className="text-xs text-slate-500 mb-4">Volume by reported severity level</p>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={urgencyChartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {urgencyChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-sm font-semibold text-slate-900">Monthly Volume Trend</h2>
          <p className="text-xs text-slate-500 mb-4">Submission count grouped by month</p>
          {monthlyTrendData.length === 0 ? (
            <p className="text-xs text-slate-500 py-14 text-center">No timestamped records yet.</p>
          ) : (
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrendData} margin={{ top: 4, right: 12, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                  <Line type="monotone" dataKey="count" stroke="#1d4ed8" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Department Performance & Duplicate Candidate Stats */}
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Department Performance</h2>
            <button
              type="button"
              onClick={() => onNavigate('/authority/departments')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Manage departments →
            </button>
          </div>
          {departmentPerformance.length === 0 ? (
            <p className="p-8 text-xs text-slate-500 text-center">No department metrics yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-3 px-6">Department</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Open</th>
                    <th className="py-3 px-4 text-right">Resolved</th>
                    <th className="py-3 px-6 text-right">Resolution Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departmentPerformance.map((row) => {
                    const rate = row.total > 0 ? Math.round((row.resolved / row.total) * 100) : 0;
                    return (
                      <tr key={row.dept}>
                        <td className="py-3 px-6 font-semibold text-slate-900">{row.dept}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{row.total}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                          {row.open}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                          {row.resolved}
                        </td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-800">
                          {rate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Duplicate Detection Stats</h2>
            <button
              type="button"
              onClick={() => onNavigate('/authority/duplicates')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Review →
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Candidates flagged via <span className="font-mono">gemini-embedding-2</span> + Haversine
          </p>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-xs text-slate-600">Pending Review</dt>
              <dd className="font-mono font-bold tabular-nums text-amber-700">{dupeStats.pending}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-xs text-slate-600">Confirmed Duplicates</dt>
              <dd className="font-mono font-bold tabular-nums text-slate-900">
                {dupeStats.confirmed}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-xs text-slate-600">Dismissed</dt>
              <dd className="font-mono font-bold tabular-nums text-slate-500">
                {dupeStats.dismissed}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Map + Priority Queue */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Complaint Locations Map</h2>
            <p className="text-xs text-slate-500">
              Color-coded by urgency (Green = Resolved, Red = Critical, Amber = High, Blue = Medium)
            </p>
          </div>
          <CivicMap
            mode="overview"
            complaints={complaints}
            onSelectComplaint={(id) => onNavigate(`/complaints/${id}`)}
            heightClass="h-[340px]"
          />
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">High-Priority Queue</h2>
            <button
              type="button"
              onClick={() => onNavigate('/authority/manage')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Open table →
            </button>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : priorityQueue.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No unresolved High or Critical complaints at the moment.
              {complaints.length === 0 && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={handleLoadSamples}
                    disabled={seeding}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Load 6 Sample Demo Records
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {priorityQueue.map((c) => (
                <li
                  key={c.id}
                  onClick={() => onNavigate(`/complaints/${c.id}`)}
                  className="px-6 py-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-mono tabular-nums text-slate-500">
                      {c.complaintCode}
                      {c.isSampleData && ' · Sample'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatShortDate(c.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 line-clamp-1">{c.title}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <SeverityLabel severity={c.severity} />
                    <StatusLabel status={c.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </WorkspaceShell>
  );
}
