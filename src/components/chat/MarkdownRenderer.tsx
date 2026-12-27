'use client';

import ReactMarkdown from 'react-markdown';
import CodeBlock from '@/components/chat/CodeBlock';

export default function MarkdownRenderer({ content }: { content: string }) {
  return (
    <ReactMarkdown
      components={{
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || '');
          const raw = String(children).replace(/\n$/, '');
          const isBlock = Boolean(match) || raw.includes('\n');
          if (isBlock) {
            return <CodeBlock code={raw} language={match?.[1] || 'code'} />;
          }
          return (
            <code className={className} {...props}>
              {children}
            </code>
          );
        },
        pre({ children }) {
          return <>{children}</>;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
