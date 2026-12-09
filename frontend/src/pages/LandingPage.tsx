import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  SearchCheck,
  Camera,
  FileText,
  MapPin,
  GitCompare,
  ShieldCheck,
  BellRing,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import { api } from '../services/api';
import type { PublicStats } from '../types';

export const LandingPage: React.FC = () => {
  const [stats, setStats] = useState<PublicStats>({
    totalReports: 6,
    lostCount: 3,
    foundCount: 3,
    matchesCount: 3,
    recoveredCount: 1,
  });

  useEffect(() => {
    api
      .get<PublicStats>('/stats')
      .then((res) => setStats(res.data))
      .catch(() => null);
  }, []);

  const agents = [
    {
      icon: Camera,
      title: 'Image Analysis Agent',
      desc: 'Inspects uploaded photos with Gemini Vision (or transparent fallback) to identify object type, colors, brands, and visible wear.',
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      icon: FileText,
      title: 'Description Agent',
      desc: 'Extracts normalized keywords, brand cues, and semantic synonyms so "billfold" matches "leather wallet".',
      color: 'text-violet-600 bg-violet-50',
    },
    {
      icon: MapPin,
      title: 'Location & Time Agent',
      desc: 'Computes exact Haversine distance and timestamp windows deterministically to prioritize plausible nearby matches.',
      color: 'text-sky-600 bg-sky-50',
    },
    {
      icon: GitCompare,
      title: 'Intelligent Matching Agent',
      desc: 'Combines Image (35%), Description (30%), Location (20%), and Time (15%) into an explainable 0–100 score.',
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      icon: ShieldCheck,
      title: 'Ownership Verification Agent',
      desc: 'Protects private verification questions server-side and routes uncertain claims for manual review before handover.',
      color: 'text-amber-600 bg-amber-50',
    },
    {
      icon: BellRing,
      title: 'Notification & Recovery Agent',
      desc: 'Dispatches real-time match alerts and guides both parties through scheduled handover and mutual confirmation.',
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <div className="animate-fade-in">
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/80 via-white to-slate-50 pt-14 pb-20 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-100/80 text-indigo-700 text-xs font-semibold mb-6 border border-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              Multi-Agent AI Lost &amp; Found Platform
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
              Lost something?{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 bg-clip-text text-transparent">
                Let&apos;s find it together.
              </span>
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed">
              ReuniteAI connects lost items with found reports using visual analysis, semantic text understanding,
              geospatial Haversine scoring, and private ownership verification—all orchestrated transparently.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/report-lost"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-sm transition-all"
              >
                Report Lost Item
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/report-found"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm transition-all"
              >
                Report Found Item
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/browse"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-semibold border border-slate-200 shadow-sm transition-all"
              >
                Browse Items
              </Link>
            </div>
          </div>

          {/* Live Stats Strip */}
          <div className="mt-14 grid grid-cols-2 md:grid-cols-5 gap-4 max-w-5xl mx-auto">
            {[
              { label: 'Total Reports', value: stats.totalReports, accent: 'text-slate-900' },
              { label: 'Lost Items', value: stats.lostCount, accent: 'text-rose-600' },
              { label: 'Found Items', value: stats.foundCount, accent: 'text-emerald-600' },
              { label: 'Potential Matches', value: stats.matchesCount, accent: 'text-indigo-600' },
              { label: 'Items Recovered', value: stats.recoveredCount, accent: 'text-teal-600' },
            ].map((s) => (
              <div
                key={s.label}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 text-center shadow-sm"
              >
                <div className={`text-3xl font-extrabold ${s.accent}`}>{s.value}</div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How ReuniteAI Agents Work */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
              <Cpu className="h-4 w-4" />
              Orchestrated Intelligence
            </div>
            <h2 className="mt-1 text-3xl font-extrabold text-slate-900">
              6 Specialized Agents Working Together
            </h2>
            <p className="mt-2 text-slate-600 max-w-2xl">
              Every submission triggers the <code className="text-indigo-700 font-semibold">masterOrchestrator</code> pipeline,
              producing explainable heuristic scores and live execution logs.
            </p>
          </div>
          <Link
            to="/agents"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
          >
            View Live Agent Activity
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {agents.map((a) => {
            const Icon = a.icon;
            return (
              <div
                key={a.title}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${a.color} mb-4`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">{a.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{a.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* End-to-End Recovery Workflow */}
      <section className="py-14 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl font-extrabold text-slate-900">Safe, Verified Recovery Workflow</h2>
            <p className="mt-2 text-slate-600">
              AI narrows down candidates, while private verification ensures items return to their true owners.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: 'Submit Report & Photo',
                text: 'Pin the exact spot on OpenStreetMap, upload a photo, and optionally set private ownership questions.',
              },
              {
                step: '02',
                title: 'AI Multi-Signal Match',
                text: 'Visual, text, distance, and time scores combine into an explainable 0–100 score.',
              },
              {
                step: '03',
                title: 'Verify Ownership',
                text: 'Claimants answer private questions checked securely on the backend without exposing secrets.',
              },
              {
                step: '04',
                title: 'Schedule & Recover',
                text: 'Agree on a safe meetup spot and confirm handover from both sides to close the case.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-slate-50 border border-slate-200 p-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-extrabold tracking-widest text-indigo-600">
                    STEP {item.step}
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </div>
                <h3 className="font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm"
            >
              <SearchCheck className="h-4 w-4" />
              Try Demo Accounts Now
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
