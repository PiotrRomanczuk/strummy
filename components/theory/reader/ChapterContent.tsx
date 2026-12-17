import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';

interface ChapterContentProps {
  /** Chapter body in Markdown. */
  content: string;
  className?: string;
}

/**
 * Chapter body, design v2 "t-read": a column of at most 640 px, serif headings,
 * code blocks in mono on the rule-2 tone. A code block (tablature) scrolls
 * sideways inside itself, so the page never does. No hooks, so it works in a
 * server component and in a client form preview alike.
 */
export function ChapterContent({ content, className }: ChapterContentProps) {
  return (
    <div
      className={cn(
        'max-w-[640px] break-words text-[15px] leading-[1.75] text-[var(--ink-2)] sm:text-base',
        '[&_h1]:mb-2 [&_h1]:mt-6 [&_h1]:font-serif [&_h1]:text-[28px] [&_h1]:font-normal [&_h1]:leading-tight [&_h1]:text-[var(--ink)]',
        '[&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-normal [&_h2]:leading-tight [&_h2]:text-[var(--ink)] sm:[&_h2]:text-2xl',
        '[&_h3]:mb-1.5 [&_h3]:mt-5 [&_h3]:font-serif [&_h3]:text-lg [&_h3]:font-normal [&_h3]:text-[var(--ink)]',
        '[&_p]:mb-3.5 [&_strong]:font-semibold [&_strong]:text-[var(--ink)]',
        '[&_a]:text-gold-ink [&_a]:underline [&_a]:underline-offset-2',
        '[&_ul]:mb-3.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-3.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1',
        '[&_blockquote]:mb-3.5 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--rule)] [&_blockquote]:pl-4 [&_blockquote]:italic',
        '[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-[var(--rule-2)] [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em]',
        '[&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg',
        className
      )}
    >
      <ReactMarkdown
        components={{
          pre: ({ children }) => (
            <pre className="mb-3.5 max-w-full overflow-x-auto whitespace-pre rounded-lg bg-[var(--rule-2)] p-3 font-mono text-[13px] leading-normal text-[var(--ink)]">
              {children}
            </pre>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
