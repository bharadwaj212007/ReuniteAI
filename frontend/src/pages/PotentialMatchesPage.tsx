import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GitCompare,
  RefreshCw,
  ShieldCheck,
  MapPin,
  Clock,
  Info,
  PackageCheck,
} from 'lucide-react';
import { api, resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import type { MatchRecord } from '../types';

export const PotentialMatchesPage: React.FC = () => {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [rematching, setRematching] = useState(false);
  const [rematchMsg, setRematchMsg] = useState('');

  const loadMatches = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ matches: MatchRecord[]; disclaimer: string }>('/matches');
      setMatches(res.data.matches || []);
      setDisclaimer(res.data.disclaimer || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  const handleRematch = async () => {
    setRematching(true);
    setRematchMsg('');
    try {
      const res = await api.post<{ newMatchesCount: number; totalMatches: number }>('/matches/rematch');
      setRematchMsg(
        `Scan complete: ${res.data.newMatchesCount} new match(es) discovered (${res.data.totalMatches} total).`
      );
      await loadMatches();
    } finally {
      setRematching(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <GitCompare className="h-7 w-7 text-indigo-600" />
            Potential Matches Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Side-by-side AI similarity comparison across image (35%), description (30%), location (20%), and time (15%).
          </p>
        </div>

        <button
          onClick={handleRematch}
          disabled={rematching}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm"
        >
          <RefreshCw className={`h-4 w-4 ${rematching ? 'animate-spin' : ''}`} />
          {rematching ? 'Scanning...' : 'Re-Run Matching Agent'}
        </button>
      </div>

      {disclaimer && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
          <span>{disclaimer}</span>
        </div>
      )}

      {rematchMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {rematchMsg}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading potential matches...</div>
      ) : matches.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
          No potential matches scored 50 or above yet.
        </div>
      ) : (
        <div className="space-y-6">
          {matches.map((match) => (
            <div
              key={match.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5"
            >
              {/* Top Match Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex flex-col items-center justify-center shadow-sm">
                    <span className="text-lg font-extrabold leading-none">{match.totalScore}</span>
                    <span className="text-[10px] opacity-80">/ 100</span>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={match.tier} />
                      <StatusBadge label={match.status} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                        {typeof match.distanceMeters === 'number'
                          ? match.distanceMeters < 1000
                            ? `${match.distanceMeters} m apart`
                            : `${(match.distanceMeters / 1000).toFixed(2)} km apart`
                          : match.distanceKm !== null
                          ? `${match.distanceKm} km apart`
                          : 'Distance unknown'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-indigo-500" />
                        {match.timeDiffHours !== null
                          ? `${match.timeDiffHours} hrs apart`
                          : 'Time diff unknown'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 items-center">
                  {match.verification && (
                    <StatusBadge label={match.verification.status} />
                  )}
                  <Link
                    to={`/verify/${match.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {user && (user.id === match.lostUserId || user.role === 'admin')
                      ? match.verification
                        ? 'Review Verification Claim'
                        : 'Verification Status'
                      : match.verification
                      ? 'View Verification'
                      : 'Request Ownership Verification'}
                  </Link>
                  <Link
                    to={`/recovery/${match.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                  >
                    <PackageCheck className="h-4 w-4" />
                    Recovery &amp; Handover
                  </Link>
                </div>
              </div>

              {/* Side-by-Side Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Lost Report', item: match.lostItem, accent: 'border-rose-200 bg-rose-50/40', badge: 'bg-rose-600' },
                  { label: 'Found Report', item: match.foundItem, accent: 'border-emerald-200 bg-emerald-50/40', badge: 'bg-emerald-600' },
                ].map(({ label, item, accent, badge }) => (
                  <div key={label} className={`rounded-xl border p-4 flex gap-3.5 ${accent}`}>
                    {item?.imageUrl && (
                      <img
                        src={resolveAssetUrl(item.imageUrl)}
                        alt={item.title}
                        className="h-20 w-20 rounded-lg object-cover bg-white border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white ${badge}`}>
                        {label}
                      </span>
                      <h3 className="mt-1 font-bold text-sm text-slate-900 truncate">
                        {item?.title || 'Unavailable'}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                        {item?.description}
                      </p>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {item?.location?.address} • By {item?.reporterName}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Score Breakdown Bars + Explanation */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                  {[
                    { name: 'Image', score: match.breakdown.imageScore, max: 35, pct: null },
                    { name: 'Description', score: match.breakdown.descriptionScore, max: 30, pct: null },
                    {
                      name: 'Location',
                      score: match.breakdown.locationScore,
                      max: 20,
                      pct: match.locationSimilarity100,
                    },
                    {
                      name: 'Time',
                      score: match.breakdown.timeScore,
                      max: 15,
                      pct: match.timeSimilarity100,
                    },
                  ].map((b) => (
                    <div key={b.name} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                        <span>
                          {b.name}
                          {typeof b.pct === 'number' ? ` (${b.pct}%)` : ''}
                        </span>
                        <span>{b.score}/{b.max}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${Math.round((b.score / b.max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="lg:col-span-7 bg-slate-50 rounded-xl border border-slate-200 p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Why This Match Was Suggested
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                    {match.explanation.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
