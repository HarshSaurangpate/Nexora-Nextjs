'use client';

import Link from 'next/link';
import { WifiOff, RefreshCw, GraduationCap } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
          <GraduationCap className="w-8 h-8" />
        </div>

        <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
          <WifiOff className="w-6 h-6" />
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">You are offline</h1>
          <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            EduSphere cannot reach the server right now. Courses, assignments,
            quizzes, and AI chat require an active internet connection.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="flex-1 py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl inline-flex items-center justify-center transition-colors"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
