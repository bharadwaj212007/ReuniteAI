import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Info,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import type { MatchRecord, VerificationRecord } from '../types';

export const OwnershipVerificationPage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [claimantNote, setClaimantNote] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [verification, setVerification] = useState<VerificationRecord | null>(null);
  const [attemptsUsed, setAttemptsUsed] = useState(0);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [canSubmit, setCanSubmit] = useState(false);
  const [canReview, setCanReview] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = async () => {
    if (!matchId) return;
    setLoading(true);
    try {
      const [matchRes, qRes] = await Promise.all([
        api.get<{ match: MatchRecord }>(`/matches/${matchId}`),
        api.get<{
          questions: string[];
          existingVerification: VerificationRecord | null;
          attemptsUsed: number;
          maxAttempts: number;
          canSubmit: boolean;
          canReview: boolean;
        }>(`/verifications/${matchId}/questions`),
      ]);
      setMatch(matchRes.data.match);
      const qList = qRes.data.questions || [];
      setQuestions(qList);
      setAnswers(qList.map(() => ''));
      setVerification(qRes.data.existingVerification || null);
      setAttemptsUsed(qRes.data.attemptsUsed || 0);
      setMaxAttempts(qRes.data.maxAttempts || 3);
      setCanSubmit(Boolean(qRes.data.canSubmit));
      setCanReview(Boolean(qRes.data.canReview));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load verification details.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [matchId]);

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchId) return;
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await api.post<{
        verification: VerificationRecord;
        match: MatchRecord;
        attemptsUsed: number;
        maxAttempts: number;
      }>(`/verifications/${matchId}/submit`, { answers, claimantNote });
      setVerification(res.data.verification);
      setMatch(res.data.match);
      setAttemptsUsed(res.data.attemptsUsed);
      setMaxAttempts(res.data.maxAttempts);
      const locked = ['pending', 'passed_review_required', 'needs_manual_review', 'approved'].includes(
        res.data.verification.status
      );
      setCanSubmit(!locked && res.data.attemptsUsed < res.data.maxAttempts);
      setSuccessMsg(res.data.verification.reviewNote);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit verification.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualReview = async (decision: 'approved' | 'rejected') => {
    if (!verification) return;
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await api.post<{ verification: VerificationRecord; match: MatchRecord }>(
        `/verifications/${verification.id}/review`,
        { decision, note: reviewNote || undefined }
      );
      setVerification(res.data.verification);
      setMatch(res.data.match);
      setSuccessMsg(
        decision === 'approved'
          ? 'Verification approved. Users can now coordinate handover.'
          : 'Verification claim rejected.'
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Review action failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-slate-500">
        Loading verification...
      </div>
    );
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

  const isReviewableStatus =
    verification &&
    ['pending', 'passed_review_required', 'needs_manual_review'].includes(verification.status);

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <Link
        to="/matches"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Potential Matches
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
              <ShieldCheck className="h-4 w-4" />
              Ownership Verification Agent
            </div>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Secure Ownership Verification
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              AI match score: <strong>{match.totalScore}/100</strong>. Expected answers are hashed with HMAC-SHA256 on the server and never sent to claimants.
            </p>
          </div>
          <StatusBadge label={match.status} />
        </div>

        {/* Safety Disclaimer */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
          <Info className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
          <span>
            Neither AI matching scores nor question answers automatically prove or transfer ownership. Final approval requires explicit review by the original owner or an administrator.
          </span>
        </div>

        {/* Item Pair Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-200">
            <div className="text-xs font-bold uppercase text-rose-700">Lost Item</div>
            <div className="font-bold text-slate-900 mt-0.5">{match.lostItem?.title}</div>
            <div className="text-xs text-slate-600 mt-1">
              {match.lostItem?.location?.address} • Reported by {match.lostItem?.reporterName}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200">
            <div className="text-xs font-bold uppercase text-emerald-700">Found Item</div>
            <div className="font-bold text-slate-900 mt-0.5">{match.foundItem?.title}</div>
            <div className="text-xs text-slate-600 mt-1">
              {match.foundItem?.location?.address} • Reported by {match.foundItem?.reporterName}
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {successMsg}
          </div>
        )}

        {/* Current Verification Status & Owner/Admin Review Panel */}
        {verification && (
          <div
            className={`p-5 rounded-xl border space-y-4 ${
              verification.status === 'approved'
                ? 'bg-emerald-50 border-emerald-200'
                : isReviewableStatus
                ? 'bg-amber-50 border-amber-200'
                : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                {verification.status === 'approved' && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                )}
                {isReviewableStatus && <AlertTriangle className="h-5 w-5 text-amber-600" />}
                {(verification.status === 'failed' || verification.status === 'rejected') && (
                  <XCircle className="h-5 w-5 text-rose-600" />
                )}
                Verification Status:{' '}
                <StatusBadge label={verification.status} />
              </div>
              <span className="text-xs font-semibold text-slate-700">
                Correct: {verification.matchedCount}/{verification.totalQuestions}
                {typeof verification.scorePercent === 'number'
                  ? ` (${verification.scorePercent}%)`
                  : ''}
                {verification.attemptCount ? ` • Attempt ${verification.attemptCount}/${maxAttempts}` : ''}
              </span>
            </div>

            <p className="text-sm text-slate-700">{verification.reviewNote}</p>

            {/* Per-question correctness summary for Owner/Admin Review (without revealing private answers) */}
            {canReview &&
              verification.questionResults &&
              verification.questionResults.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Owner/Admin Verification Check Summary
                    {verification.claimantName ? ` • Claimant: ${verification.claimantName}` : ''}
                  </div>
                  <div className="space-y-1.5">
                    {verification.questionResults.map((qr, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-3 text-xs py-1 border-b border-slate-100 last:border-b-0"
                      >
                        <span className="text-slate-700">
                          Q{i + 1}: {qr.question}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${
                            qr.matched
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {qr.matched ? 'Matched' : 'Did not match'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {verification.claimantNote && (
                    <div className="pt-1 text-xs text-slate-600">
                      <strong>Claimant Note:</strong> {verification.claimantNote}
                    </div>
                  )}
                </div>
              )}

            {isReviewableStatus && canReview && (
              <div className="space-y-3 pt-1">
                <input
                  type="text"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional owner/admin review note..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleManualReview('approved')}
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    Approve Claim
                  </button>
                  <button
                    onClick={() => handleManualReview('rejected')}
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    Reject Claim
                  </button>
                </div>
              </div>
            )}

            {verification.status === 'approved' && (
              <Link
                to={`/recovery/${match.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Proceed to Recovery &amp; Handover <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}

        {/* Owner Info Notice if viewing own lost item without submissions yet */}
        {canReview && !verification && (
          <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
            You are viewing your own lost item report (or moderating as admin). Owners cannot claim their own lost item—when a claimant submits verification answers, their check summary will appear here for your approval.
          </div>
        )}

        {/* Claimant Answer Form */}
        {canSubmit && (
          <form onSubmit={handleSubmitVerification} className="space-y-4">
            <div className="flex items-center justify-between text-sm font-bold text-slate-900">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-600" />
                Private Verification Questions ({questions.length})
              </span>
              <span className="text-xs font-medium text-slate-500">
                Attempts used: {attemptsUsed} / {maxAttempts}
              </span>
            </div>

            {questions.length === 0 ? (
              <p className="text-sm text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">
                No private questions were configured by the owner. Submit identifying proof below for manual review.
              </p>
            ) : (
              questions.map((question, idx) => (
                <div key={idx} className="space-y-1.5">
                  <label className="block text-sm font-semibold text-slate-800">
                    Q{idx + 1}: {question}
                  </label>
                  <input
                    type="text"
                    required
                    value={answers[idx] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => prev.map((a, i) => (i === idx ? e.target.value : a)))
                    }
                    placeholder="Enter your private answer..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              ))
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Additional Identifying Proof / Notes (optional)
              </label>
              <textarea
                rows={3}
                value={claimantNote}
                onChange={(e) => setClaimantNote(e.target.value)}
                placeholder="Mention any receipt, serial number, or unique mark not listed publicly..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold shadow-sm"
            >
              {submitting ? 'Verifying Securely...' : 'Submit Ownership Verification'}
            </button>
          </form>
        )}

        {!canSubmit && !canReview && attemptsUsed >= maxAttempts && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            Maximum verification attempts ({maxAttempts}) reached for this match. Please contact an administrator for assistance.
          </div>
        )}
      </div>
    </div>
  );
};
