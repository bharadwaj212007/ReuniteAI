import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-sky-50 text-sky-700 border-sky-200',
  matched: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  verification_pending: 'bg-amber-50 text-amber-700 border-amber-200',
  recovered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
  flagged: 'bg-rose-50 text-rose-700 border-rose-200',
  'Match Found': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Verification Pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'Verification Approved': 'bg-teal-50 text-teal-700 border-teal-200',
  'Handover Scheduled': 'bg-violet-50 text-violet-700 border-violet-200',
  'Successfully Recovered': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  'Strong potential match': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Possible match': 'bg-amber-50 text-amber-700 border-amber-200',
  'Weak match': 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  fallback: 'bg-amber-50 text-amber-700 border-amber-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  idle: 'bg-slate-100 text-slate-600 border-slate-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  passed_review_required: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  needs_manual_review: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  skipped: 'bg-slate-100 text-slate-600 border-slate-200',
  ready: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export const StatusBadge: React.FC<{ label: string; className?: string }> = ({
  label,
  className = '',
}) => {
  const style = STATUS_STYLES[label] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style} ${className}`}
    >
      {label}
    </span>
  );
};
