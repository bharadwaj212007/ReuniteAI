import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  GitCompare,
  Bell,
  Package,
  CheckCircle2,
  ArrowRight,
  User as UserIcon,
  ShieldCheck,
} from 'lucide-react';
import { api, resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import type { ItemReport, MatchRecord, VerificationRecord } from '../types';

export const UserDashboardPage: React.FC = () => {
  const { user, unreadCount } = useAuth();
  const [myItems, setMyItems] = useState<ItemReport[]>([]);
  const [myMatches, setMyMatches] = useState<MatchRecord[]>([]);
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<{ items: ItemReport[] }>('/items', { params: { mine: 'true' } }),
      api.get<{ matches: MatchRecord[] }>('/matches', { params: { mine: 'true' } }),
      api.get<{ verifications: VerificationRecord[] }>('/verifications'),
    ])
      .then(([itemsRes, matchesRes, verifsRes]) => {
        setMyItems(itemsRes.data.items || []);
        setMyMatches(matchesRes.data.matches || []);
        setVerifications(verifsRes.data.verifications || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const recoveredCount = myMatches.filter((m) => m.status === 'Successfully Recovered').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-extrabold text-xl">
            <UserIcon className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Welcome, {user?.name}</h1>
            <p className="text-sm text-slate-500">
              {user?.email} • Role: <span className="uppercase font-semibold">{user?.role}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/report-lost"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" /> Report Lost
          </Link>
          <Link
            to="/report-found"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            <PlusCircle className="h-4 w-4" /> Report Found
          </Link>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'My Reports', value: myItems.length, icon: Package, color: 'text-indigo-600 bg-indigo-50' },
          { label: 'Potential Matches', value: myMatches.length, icon: GitCompare, color: 'text-violet-600 bg-violet-50' },
          { label: 'Unread Alerts', value: unreadCount, icon: Bell, color: 'text-amber-600 bg-amber-50' },
          { label: 'Recovered Items', value: recoveredCount, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center gap-4">
              <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${card.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-2xl font-extrabold text-slate-900">{card.value}</div>
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading your dashboard...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* My Reports */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Your Reported Items</h2>
              <Link to="/browse" className="text-xs font-semibold text-indigo-600 hover:underline">
                Browse All
              </Link>
            </div>
            {myItems.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">You haven&apos;t submitted any reports yet.</p>
            ) : (
              <div className="space-y-3">
                {myItems.map((item) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    to={`/items/${item.type}/${item.id}`}
                    className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 transition-all"
                  >
                    {item.imageUrl ? (
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        className="h-14 w-14 rounded-lg object-cover bg-slate-100 shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                        <Package className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            item.type === 'lost'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {item.type}
                        </span>
                        <StatusBadge label={item.status} />
                      </div>
                      <div className="font-bold text-sm text-slate-900 truncate mt-1">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{item.location?.address}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Active Matches */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Your Potential Matches</h2>
              <Link to="/matches" className="text-xs font-semibold text-indigo-600 hover:underline">
                Open Match Center
              </Link>
            </div>
            {myMatches.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No potential matches yet for your items.</p>
            ) : (
              <div className="space-y-3">
                {myMatches.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-indigo-700 text-sm">
                        {m.totalScore}/100 • {m.tier}
                      </span>
                      <StatusBadge label={m.status} />
                    </div>
                    <div className="text-xs text-slate-700">
                      <strong>Lost:</strong> {m.lostItem?.title || m.lostItemId} <br />
                      <strong>Found:</strong> {m.foundItem?.title || m.foundItemId}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Link
                        to={`/verify/${m.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        Verify Ownership <ArrowRight className="h-3 w-3" />
                      </Link>
                      <Link
                        to={`/recovery/${m.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                      >
                        Recovery Status
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ownership Verification Requests & Claims */}
      {!loading && verifications.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Ownership Verification Requests ({verifications.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {verifications.map((v) => {
              const isIncomingReview = v.ownerUserId === user?.id;
              return (
                <div
                  key={v.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-indigo-700">
                        {isIncomingReview ? 'Incoming Review Request' : 'Your Claim'}
                      </span>
                      <StatusBadge label={v.status} />
                    </div>
                    <div className="font-bold text-sm text-slate-900">
                      {v.lostTitle || v.matchId}
                    </div>
                    <div className="text-xs text-slate-600">
                      Correct: {v.matchedCount}/{v.totalQuestions} • {v.reviewNote}
                    </div>
                  </div>
                  <Link
                    to={`/verify/${v.matchId}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    {isIncomingReview ? 'Review & Decide' : 'View Verification'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
