import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  PackageCheck,
  Calendar,
  MapPin,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import type { MatchRecord } from '../types';

const STATUS_STEPS = [
  'Match Found',
  'Verification Pending',
  'Verification Approved',
  'Handover Scheduled',
  'Successfully Recovered',
  'Closed',
];

export const RecoveryHandoverPage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const { user } = useAuth();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [meetingLocation, setMeetingLocation] = useState('Campus Security Desk / Main Lobby');
  const [meetingTime, setMeetingTime] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadMatch = async () => {
    if (!matchId) return;
    setLoading(true);
    try {
      const res = await api.get<{ match: MatchRecord }>(`/matches/${matchId}`);
      const m = res.data.match;
      setMatch(m);
      if (m.recovery?.meetingLocation) setMeetingLocation(m.recovery.meetingLocation);
      if (m.recovery?.meetingTime) setMeetingTime(m.recovery.meetingTime);
      if (m.recovery?.notes) setNotes(m.recovery.notes);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load recovery record.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatch();
  }, [matchId]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchId) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await api.post<{ match: MatchRecord }>(`/recovery/${matchId}/schedule`, {
        meetingLocation,
        meetingTime: meetingTime || new Date(Date.now() + 86400000).toLocaleString(),
        notes,
      });
      setMatch(res.data.match);
      setMessage('Handover schedule saved and both parties notified.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to schedule handover.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async (role: 'owner' | 'finder') => {
    if (!matchId) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await api.post<{ match: MatchRecord }>(`/recovery/${matchId}/confirm`, { role });
      setMatch(res.data.match);
      setMessage(
        res.data.match.status === 'Successfully Recovered'
          ? 'Both parties confirmed! Item marked as Successfully Recovered.'
          : 'Your handover confirmation has been recorded.'
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to confirm handover.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCloseCase = async () => {
    if (!matchId) return;
    setSaving(true);
    try {
      const res = await api.post<{ match: MatchRecord }>(`/recovery/${matchId}/close`);
      setMatch(res.data.match);
      setMessage('Case marked as Closed.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to close case.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">Loading recovery workflow...</div>;
  }

  if (!match) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-slate-600">{error || 'Match not found.'}</p>
        <Link to="/matches" className="mt-4 inline-block text-indigo-600 font-semibold">
          Back to Matches
        </Link>
      </div>
    );
  }

  const currentIdx = STATUS_STEPS.indexOf(match.status);
  const isOwner = user?.id === match.lostUserId;
  const isFinder = user?.id === match.foundUserId;
  const isAdmin = user?.role === 'admin';

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <Link to="/matches" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" />
        Back to Potential Matches
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600">
              <PackageCheck className="h-4 w-4" />
              Notification &amp; Recovery Agent
            </div>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Recovery &amp; Handover Coordination</h1>
            <p className="text-sm text-slate-600 mt-1">
              {match.lostItem?.title} ↔ {match.foundItem?.title}
            </p>
          </div>
          <StatusBadge label={match.status} />
        </div>

        {/* Status Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {STATUS_STEPS.map((step, idx) => {
            const active = idx <= currentIdx;
            return (
              <div
                key={step}
                className={`p-2.5 rounded-xl border text-center text-[11px] font-semibold ${
                  active
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                {step}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {message && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}

        {match.status === 'Match Found' && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900">
            <span>Complete ownership verification first before finalizing item handover.</span>
            <Link
              to={`/verify/${match.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
            >
              <ShieldCheck className="h-4 w-4" /> Go to Verification
            </Link>
          </div>
        )}

        {/* Schedule Handover Form */}
        <form onSubmit={handleSchedule} className="space-y-4 bg-slate-50 rounded-xl p-5 border border-slate-200">
          <h2 className="font-bold text-slate-900 text-base">Schedule Safe Public Handover</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                <MapPin className="h-3.5 w-3.5 inline mr-1" />
                Safe Meetup Location
              </label>
              <input
                type="text"
                required
                value={meetingLocation}
                onChange={(e) => setMeetingLocation(e.target.value)}
                placeholder="e.g. Campus Security Office"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                <Calendar className="h-3.5 w-3.5 inline mr-1" />
                Proposed Date &amp; Time
              </label>
              <input
                type="text"
                required
                value={meetingTime}
                onChange={(e) => setMeetingTime(e.target.value)}
                placeholder="e.g. Tomorrow 2:30 PM"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Coordination Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Wearing a blue jacket, meet near front desk"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? 'Saving...' : 'Save Handover Schedule'}
          </button>
        </form>

        {/* Dual Party Handover Confirmation */}
        <div className="rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-bold text-slate-900 text-base">Mutual Handover Confirmation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">Owner Confirmation</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                  {match.recovery?.ownerConfirmed ? 'Confirmed Received' : 'Pending'}
                </div>
              </div>
              {(isOwner || isAdmin) && !match.recovery?.ownerConfirmed && (
                <button
                  onClick={() => handleConfirm('owner')}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Confirm Received
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">Finder Confirmation</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                  {match.recovery?.finderConfirmed ? 'Confirmed Handed Over' : 'Pending'}
                </div>
              </div>
              {(isFinder || isAdmin) && !match.recovery?.finderConfirmed && (
                <button
                  onClick={() => handleConfirm('finder')}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Confirm Handed Over
                </button>
              )}
            </div>
          </div>

          {match.status === 'Successfully Recovered' && (
            <div className="pt-2 flex justify-end">
              <button
                onClick={handleCloseCase}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold"
              >
                Close Completed Case
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
