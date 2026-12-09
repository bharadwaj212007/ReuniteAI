import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield, Flag, Trash2, CheckCircle, AlertTriangle } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import type { ItemReport, VerificationRecord } from '../types';

interface AdminStats {
  totalUsers: number;
  totalLostReports: number;
  totalFoundReports: number;
  potentialMatches: number;
  successfullyRecovered: number;
  pendingReviews: number;
}

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentReports, setRecentReports] = useState<ItemReport[]>([]);
  const [pendingVerifications, setPendingVerifications] = useState<VerificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.get<{
        stats: AdminStats;
        recentReports: ItemReport[];
        pendingVerifications: VerificationRecord[];
      }>('/admin/overview');
      setStats(res.data.stats);
      setRecentReports(res.data.recentReports || []);
      setPendingVerifications(res.data.pendingVerifications || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin overview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleFlagToggle = async (item: ItemReport) => {
    const isFlagged = item.status === 'flagged';
    const endpoint = isFlagged
      ? `/admin/reports/${item.type}/${item.id}/unflag`
      : `/admin/reports/${item.type}/${item.id}/flag`;
    await api.post(endpoint, { reason: 'Flagged by moderator for review' });
    await loadOverview();
  };

  const handleDelete = async (item: ItemReport) => {
    await api.delete(`/admin/reports/${item.type}/${item.id}`);
    await loadOverview();
  };

  const handleReviewDecision = async (verificationId: string, decision: 'approved' | 'rejected') => {
    await api.post(`/verifications/${verificationId}/review`, { decision });
    await loadOverview();
  };

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-500">Loading admin dashboard...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
          <Shield className="h-7 w-7 text-indigo-600" />
          Admin Moderation &amp; Analytics Dashboard
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Monitor platform activity, inspect suspicious reports, and resolve uncertain ownership verifications.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total Users', value: stats.totalUsers, color: 'text-slate-900' },
            { label: 'Lost Reports', value: stats.totalLostReports, color: 'text-rose-600' },
            { label: 'Found Reports', value: stats.totalFoundReports, color: 'text-emerald-600' },
            { label: 'Potential Matches', value: stats.potentialMatches, color: 'text-indigo-600' },
            { label: 'Recovered Items', value: stats.successfullyRecovered, color: 'text-teal-600' },
            { label: 'Pending Reviews', value: stats.pendingReviews, color: 'text-amber-600' },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className={`text-2xl font-extrabold ${s.color}`}>{s.value}</div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Manual Verification Reviews */}
      {pendingVerifications.length > 0 && (
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-amber-900 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Manual Verification Reviews Needed ({pendingVerifications.length})
          </h2>
          <div className="space-y-3">
            {pendingVerifications.map((v) => (
              <div
                key={v.id}
                className="bg-white rounded-xl border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <span>
                      Match {v.matchId} • Correct: {v.matchedCount}/{v.totalQuestions}
                    </span>
                    <StatusBadge label={v.status} />
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{v.reviewNote}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleReviewDecision(v.id, 'approved')}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleReviewDecision(v.id, 'rejected')}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Report Management Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Recent Reports &amp; Moderation</h2>
          <span className="text-xs text-slate-500">{recentReports.length} report(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Item</th>
                <th className="px-5 py-3">Reporter</th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentReports.map((item) => (
                <tr key={`${item.type}-${item.id}`} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        item.type === 'lost'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {item.type}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    <Link to={`/items/${item.type}/${item.id}`} className="hover:text-indigo-600">
                      {item.title}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{item.reporterName}</td>
                  <td className="px-5 py-3 text-slate-600 max-w-xs truncate">{item.location?.address}</td>
                  <td className="px-5 py-3">
                    <StatusBadge label={item.status} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      onClick={() => handleFlagToggle(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        item.status === 'flagged'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {item.status === 'flagged' ? (
                        <>
                          <CheckCircle className="h-3.5 w-3.5" /> Restore
                        </>
                      ) : (
                        <>
                          <Flag className="h-3.5 w-3.5" /> Flag
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
