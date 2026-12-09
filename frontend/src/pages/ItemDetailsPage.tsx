import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Tag,
  Sparkles,
  ArrowLeft,
  ShieldCheck,
  GitCompare,
  Package,
  Lock,
} from 'lucide-react';
import { api, resolveAssetUrl } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import { LocationPickerMap } from '../components/LocationPickerMap';
import type { ItemReport, MatchRecord } from '../types';

export const ItemDetailsPage: React.FC = () => {
  const { type, id } = useParams<{ type: string; id: string }>();
  const [item, setItem] = useState<ItemReport | null>(null);
  const [relatedMatches, setRelatedMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get<{ item: ItemReport; relatedMatches: MatchRecord[] }>(`/items/${type}/${id}`)
      .then((res) => {
        setItem(res.data.item);
        setRelatedMatches(res.data.relatedMatches || []);
      })
      .catch(() => setItem(null))
      .finally(() => setLoading(false));
  }, [type, id]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-slate-500">
        Loading item details...
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-slate-900">Item not found</h2>
        <Link to="/browse" className="mt-4 inline-block text-indigo-600 font-semibold">
          Back to Browse
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <Link
        to="/browse"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Browse Items
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Image + Map */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            {item.imageUrl ? (
              <img
                src={resolveAssetUrl(item.imageUrl)}
                alt={item.title}
                className="w-full h-72 object-cover"
              />
            ) : (
              <div className="w-full h-64 bg-slate-100 flex items-center justify-center text-slate-400">
                <Package className="h-14 w-14" />
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-indigo-600" />
              Reported Location
            </h3>
            <p className="text-sm text-slate-600">{item.location?.address}</p>
            <LocationPickerMap
              lat={item.location?.lat || 37.7749}
              lng={item.location?.lng || -122.4194}
              readOnly
              markerColor={item.type === 'lost' ? '#e11d48' : '#059669'}
              popupLabel={item.location?.address}
              heightClass="h-56"
            />
          </div>
        </div>

        {/* Right Details + AI Analysis */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-7 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                  item.type === 'lost'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {item.type} Item
              </span>
              <StatusBadge label={item.status} />
              <span className="text-xs font-medium text-slate-500 ml-auto">
                Reported by {item.reporterName}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{item.title}</h1>
            <p className="text-slate-700 leading-relaxed">{item.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] uppercase text-slate-500 font-semibold">Category</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{item.category}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] uppercase text-slate-500 font-semibold">Brand</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{item.brand || 'Unknown'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] uppercase text-slate-500 font-semibold">Color</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{item.color || 'Unknown'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] uppercase text-slate-500 font-semibold">Contact</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">{item.contactPreference}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>Date &amp; Time: {new Date(item.dateTime).toLocaleString()}</span>
            </div>

            {item.distinctiveFeatures?.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Distinctive Features
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.distinctiveFeatures.map((feat, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold"
                    >
                      <Tag className="h-3 w-3" />
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* AI Agent Analysis Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              AI Agent Analysis
            </h2>

            {item.aiImageAnalysis && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Image Analysis Agent</span>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">
                    {item.aiImageAnalysis.analysisMode || item.aiImageAnalysis.mode} mode
                  </span>
                </div>
                <p className="text-slate-600 text-xs">{item.aiImageAnalysis.visualDescription}</p>
                <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                  <span><strong>Object:</strong> {item.aiImageAnalysis.itemType || 'Unknown'}</span>
                  {item.aiImageAnalysis.colors?.length > 0 && (
                    <span>• <strong>Colors:</strong> {item.aiImageAnalysis.colors.join(', ')}</span>
                  )}
                  {item.aiImageAnalysis.visibleDamage && item.aiImageAnalysis.visibleDamage.length > 0 && (
                    <span>• <strong>Visible Damage:</strong> {item.aiImageAnalysis.visibleDamage.join(', ')}</span>
                  )}
                </div>
              </div>
            )}

            {item.aiDescriptionAnalysis && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Description Understanding Agent</span>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-violet-100 text-violet-700">
                    {item.aiDescriptionAnalysis.analysisMode || item.aiDescriptionAnalysis.mode} mode
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                  <span><strong>Item Type:</strong> {item.aiDescriptionAnalysis.itemType}</span>
                  <span>• <strong>Brand:</strong> {item.aiDescriptionAnalysis.brand}</span>
                  {item.aiDescriptionAnalysis.colors?.length > 0 && (
                    <span>• <strong>Colors:</strong> {item.aiDescriptionAnalysis.colors.join(', ')}</span>
                  )}
                  {item.aiDescriptionAnalysis.locationReferences &&
                    item.aiDescriptionAnalysis.locationReferences.length > 0 && (
                      <span>
                        • <strong>Location cues:</strong>{' '}
                        {item.aiDescriptionAnalysis.locationReferences.join(', ')}
                      </span>
                    )}
                  {item.aiDescriptionAnalysis.damageOrScratches &&
                    item.aiDescriptionAnalysis.damageOrScratches.length > 0 && (
                      <span>
                        • <strong>Damage cues:</strong>{' '}
                        {item.aiDescriptionAnalysis.damageOrScratches.join(', ')}
                      </span>
                    )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(item.aiDescriptionAnalysis.keywords || []).slice(0, 10).map((kw) => (
                    <span key={kw} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-xs text-slate-700">
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Private Verification Questions (Prompts Only — Answers Never Exposed) */}
          {item.verificationQuestions && item.verificationQuestions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Lock className="h-5 w-5 text-amber-600" />
                  Private Ownership Verification ({item.verificationQuestions.length} Question
                  {item.verificationQuestions.length > 1 ? 's' : ''})
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  Answers protected server-side
                </span>
              </div>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {item.verificationQuestions.map((q, idx) => (
                  <li key={idx}>{q.question}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Related Matches */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <GitCompare className="h-5 w-5 text-indigo-600" />
                Related Potential Matches ({relatedMatches.length})
              </h2>
              <Link to="/matches" className="text-xs font-semibold text-indigo-600 hover:underline">
                Open Matches Dashboard
              </Link>
            </div>
            {relatedMatches.length === 0 ? (
              <p className="text-sm text-slate-500">
                No matches scoring 50+ yet. New incoming reports are automatically checked by the orchestrator.
              </p>
            ) : (
              <div className="space-y-3">
                {relatedMatches.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-indigo-700">{m.totalScore}/100</span>
                        <StatusBadge label={m.tier} />
                        <StatusBadge label={m.status} />
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        {m.explanation?.[0]}
                      </div>
                    </div>
                    <Link
                      to={`/verify/${m.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify / View
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
