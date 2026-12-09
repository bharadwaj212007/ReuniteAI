import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Sparkles, AlertCircle, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';

const DEMO_ACCOUNTS = [
  {
    label: 'Alex Rivera (Owner)',
    email: 'alex@reuniteai.demo',
    pass: 'DemoUser123!',
    role: 'User',
    hint: 'Lost iPhone 14 Pro & Sony Headphones',
  },
  {
    label: 'Maya Chen (Finder)',
    email: 'maya@reuniteai.demo',
    pass: 'DemoUser123!',
    role: 'User',
    hint: 'Found iPhone & Headphones, Lost Wallet',
  },
  {
    label: 'Samira Patel (Admin)',
    email: 'admin@reuniteai.demo',
    pass: 'AdminDemo123!',
    role: 'Admin',
    hint: 'Full moderation & admin analytics access',
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string })?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(user.role === 'admin' && from === '/dashboard' ? '/admin' : from, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to log in. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPass: string, role: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
    setSubmitting(true);
    try {
      await login(demoEmail, demoPass);
      navigate(role === 'Admin' ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Demo login failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Login Form */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <LogIn className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Welcome back</h1>
            <p className="text-sm text-slate-500">Sign in to manage reports, matches, and handovers.</p>
          </div>
        </div>

        {error && (
          <div className="mt-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold shadow-sm transition-colors"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create an account
          </Link>
        </p>
      </div>

      {/* Clearly Labelled Demo Accounts */}
      <div className="lg:col-span-5 bg-gradient-to-br from-indigo-50 to-slate-50 rounded-2xl border border-indigo-200/80 p-6">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold mb-3">
          <Sparkles className="h-3.5 w-3.5" />
          HACKATHON DEMO ACCOUNTS
        </div>
        <h2 className="text-lg font-bold text-slate-900">Instant Demo Sign-In</h2>
        <p className="mt-1 text-xs text-slate-600">
          These accounts authenticate through standard JWT + bcrypt verification using pre-seeded demo data.
        </p>

        <div className="mt-4 space-y-3">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              disabled={submitting}
              onClick={() => handleDemoLogin(acc.email, acc.pass, acc.role)}
              className="w-full text-left p-4 rounded-xl bg-white hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-300 transition-all shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  {acc.role === 'Admin' ? (
                    <Shield className="h-4 w-4 text-violet-600" />
                  ) : (
                    <UserCheck className="h-4 w-4 text-indigo-600" />
                  )}
                  {acc.label}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {acc.role}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{acc.hint}</div>
              <div className="mt-1.5 text-[11px] font-mono text-indigo-600">{acc.email}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
