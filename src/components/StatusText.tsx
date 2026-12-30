import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { ComplaintSeverity, ComplaintStatus } from '../types/civic';

const STATUS_STYLE: Record<
  ComplaintStatus,
  { text: string; icon: typeof Clock; label: string }
> = {
  Submitted: { text: 'text-slate-700', icon: Clock, label: 'Submitted' },
  'Under Review': { text: 'text-blue-700', icon: Eye, label: 'Under Review' },
  Verified: { text: 'text-cyan-700', icon: CheckCircle2, label: 'Verified' },
  Assigned: { text: 'text-indigo-700', icon: UserCheck, label: 'Assigned' },
  'In Progress': { text: 'text-amber-700', icon: AlertCircle, label: 'In Progress' },
  Resolved: { text: 'text-emerald-700', icon: CheckCircle2, label: 'Resolved' },
  Rejected: { text: 'text-red-700', icon: XCircle, label: 'Rejected' },
};

const SEVERITY_STYLE: Record<ComplaintSeverity, { text: string; mark: string }> = {
  Low: { text: 'text-slate-600', mark: 'bg-slate-400' },
  Medium: { text: 'text-blue-700', mark: 'bg-blue-600' },
  High: { text: 'text-amber-700', mark: 'bg-amber-600' },
  Critical: { text: 'text-red-700', mark: 'bg-red-600' },
};

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  const cfg = STATUS_STYLE[status] || STATUS_STYLE.Submitted;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function SeverityLabel({ severity }: { severity: ComplaintSeverity }) {
  const cfg = SEVERITY_STYLE[severity] || SEVERITY_STYLE.Medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.text}`}>
      <span className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${cfg.mark}`} aria-hidden="true" />
      <span>{severity}</span>
    </span>
  );
}

export function formatShortDate(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(date: Date | null): string {
  if (!date) return 'Pending timestamp';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
