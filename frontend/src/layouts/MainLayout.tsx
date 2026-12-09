import React from 'react';
import { Navbar } from '../components/Navbar';
import { Link } from 'react-router-dom';

export const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-slate-200 bg-white mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div>
            <span className="font-bold text-slate-800">ReuniteAI</span> — &ldquo;Lost something? Let&apos;s find it together.&rdquo;
          </div>
          <div className="flex items-center gap-5">
            <Link to="/browse" className="hover:text-indigo-600">Browse</Link>
            <Link to="/agents" className="hover:text-indigo-600">AI Agents</Link>
            <Link to="/report-lost" className="hover:text-indigo-600">Report Lost</Link>
            <Link to="/report-found" className="hover:text-indigo-600">Report Found</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
