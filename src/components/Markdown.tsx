import { useEffect, useRef } from 'react';
import { marked } from 'marked';
import renderMathInElement from 'katex/contrib/auto-render';
import 'katex/dist/katex.min.css';

marked.setOptions({ gfm: true, breaks: true });

export default function Markdown({ text, className = 'markdown' }: { text: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let html: string;
    try {
      html = marked.parse(text) as string;
    } catch {
      html = text;
    }
    el.innerHTML = html;
    try {
      renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
        ],
        throwOnError: false,
      });
    } catch {
      // 忽略公式渲染错误，保留原始文本
    }
  }, [text]);

  return <div ref={ref} className={className} />;
}
