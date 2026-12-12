'use client';

import React, { useState } from 'react';
import { Copy, Check, Code2 } from 'lucide-react';

export default function CodeBlock({
  code,
  language,
}: {
  code: string;
  language?: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-900 text-slate-100 text-xs my-1.5">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/90 border-b border-slate-700/80">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300 uppercase">
          <Code2 className="w-3.5 h-3.5 text-indigo-400" />
          {language?.trim() || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-700 hover:bg-slate-600 text-[11px] font-medium text-slate-200 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}
