import { createElement, type HTMLAttributes, type JSX } from 'react';
import Markdown, { type Components, type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';


type Tag = keyof JSX.IntrinsicElements;


/* eslint-disable @typescript-eslint/no-unused-vars */
function styled(tag: Tag, className: string, extra: Record<string, string> = {}) {
  return ({ node: _node, ...props }: ExtraProps & HTMLAttributes<HTMLElement>) =>
    createElement(tag, { className, ...extra, ...props });
}


const components: Components = {
  h1: styled('h1', 'mb-2 mt-5 text-xl font-bold text-dark first:mt-0'),
  h2: styled('h2', 'mb-2 mt-5 text-lg font-bold text-dark first:mt-0'),
  h3: styled('h3', 'mb-1.5 mt-4 font-bold text-dark first:mt-0'),
  h4: styled('h4', 'mb-1 mt-3 font-semibold text-dark first:mt-0'),
  p: styled('p', 'my-2 first:mt-0 last:mb-0'),
  ul: styled('ul', 'my-2 list-disc space-y-1 pl-5 marker:text-primary'),
  ol: styled('ol', 'my-2 list-decimal space-y-1 pl-5 marker:text-primary'),
  strong: styled('strong', 'font-semibold text-dark'),
  a: styled('a', 'text-primary underline', { target: '_blank', rel: 'noopener noreferrer' }),
  blockquote: styled('blockquote', 'my-3 border-l-4 border-accent pl-3 italic text-primary'),
  hr: () => <hr className="my-4 border-accent" />,
  code: styled('code', 'rounded bg-light px-1 py-0.5 text-[0.9em]'),
  pre: styled('pre', 'my-3 overflow-x-auto rounded-lg bg-light p-3'),
  table: ({ node: _node, ...p }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...p} />
    </div>
  ),
  th: styled('th', 'border border-accent bg-light px-2 py-1 text-left'),
  td: styled('td', 'border border-accent px-2 py-1'),
};
/* eslint-enable @typescript-eslint/no-unused-vars */

export default function MarkdownText({ text }: { text: string }) {
  return (
    <div className="wrap-break-word rounded-[14px] bg-background p-4 text-[15px] leading-relaxed text-dark">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  );
}
