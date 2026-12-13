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
    <div className="rounded-xl overflow-hidden border border-[#26324A] bg-[#090D1A] text-[#F8FAFC] text-xs my-1.5 not-prose">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#111827] border-b border-[#26324A]">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#22D3EE] uppercase">
          <Code2 className="w-3.5 h-3.5 text-[#22D3EE]" />
          {language?.trim() || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1B2740] hover:bg-[#26324A] text-[11px] font-medium text-[#F8FAFC] transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[#10B981]" />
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
      <pre className="p-3 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre !m-0 !bg-transparent !border-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}
