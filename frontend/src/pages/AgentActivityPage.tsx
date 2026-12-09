import React, { useEffect, useState } from 'react';
import { Cpu, RefreshCw, Sparkles, Database, Clock } from 'lucide-react';
import { io } from 'socket.io-client';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import type { AgentSummary, AgentLog } from '../types';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const AgentActivityPage: React.FC = () => {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [integrations, setIntegrations] = useState<{
    geminiConfigured: boolean;
    geminiModel: string;
    mongoConnected: boolean;
    cloudinaryConfigured: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadActivity = async () => {
    setLoading(true);
    try {
      const res = await api.get<{
        agents: AgentSummary[];
        logs: AgentLog[];
        integrations: {
          geminiConfigured: boolean;
          geminiModel: string;
          mongoConnected: boolean;
          cloudinaryConfigured: boolean;
        };
      }>('/agents/activity');
      setAgents(res.data.agents || []);
      setLogs(res.data.logs || []);
      setIntegrations(res.data.integrations);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivity();
    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    socket.on('agent:activity', () => {
      loadActivity();
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Cpu className="h-7 w-7 text-indigo-600" />
            Agent Activity Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live backend execution telemetry from <code className="font-semibold text-indigo-700">masterOrchestrator</code> and every AI agent module.
          </p>
        </div>

        <button
          onClick={loadActivity}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </button>
      </div>

      {/* Environment Integration Status */}
      {integrations && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3 shadow-sm">
            <Sparkles className={`h-5 w-5 ${integrations.geminiConfigured ? 'text-emerald-600' : 'text-amber-500'}`} />
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Gemini AI Mode</div>
              <div className="text-sm font-bold text-slate-900">
                {integrations.geminiConfigured ? `Live (${integrations.geminiModel})` : 'Demo Fallback Mode'}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3 shadow-sm">
            <Database className={`h-5 w-5 ${integrations.mongoConnected ? 'text-emerald-600' : 'text-indigo-500'}`} />
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Database Mode</div>
              <div className="text-sm font-bold text-slate-900">
                {integrations.mongoConnected ? 'MongoDB Atlas Connected' : 'Local JSON Store (Dev Mode)'}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3 shadow-sm">
            <Clock className="h-5 w-5 text-sky-600" />
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Image Storage</div>
              <div className="text-sm font-bold text-slate-900">
                {integrations.cloudinaryConfigured ? 'Cloudinary Cloud' : 'Local /uploads Fallback'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {agents.map((a) => (
          <div key={a.agentName} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono font-bold text-sm text-slate-900">{a.agentName}</h3>
              <StatusBadge label={a.status} />
            </div>
            <div className="text-xs space-y-1.5 text-slate-600">
              <div>
                <span className="font-semibold text-slate-700">Mode:</span>{' '}
                <span className="uppercase font-semibold text-indigo-700">{a.mode}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-700">Last Task:</span> {a.taskPerformed}
              </div>
              <div>
                <span className="font-semibold text-slate-700">Result:</span> {a.executionResult}
              </div>
              {a.error && (
                <div className="text-rose-600 font-medium">
                  <strong>Error:</strong> {a.error}
                </div>
              )}
              <div className="text-[11px] text-slate-400 pt-1">
                Last execution: {a.lastExecution ? new Date(a.lastExecution).toLocaleString() : 'Never'}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Execution History Log */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">Recent Agent Execution Log</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Agent</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Task Performed</th>
                <th className="px-5 py-3">Result</th>
                <th className="px-5 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {log.agentName}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <StatusBadge label={log.status} />
                  </td>
                  <td className="px-5 py-3 text-slate-700 max-w-xs">{log.taskPerformed}</td>
                  <td className="px-5 py-3 text-slate-600 max-w-sm">{log.executionResult}</td>
                  <td className="px-5 py-3 text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleTimeString()} ({log.durationMs}ms)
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
