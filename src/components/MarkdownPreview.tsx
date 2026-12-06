import { Fragment } from 'react';
import { parseInline, parseMarkdown } from '../shared/markdown';

// 预览渲染：只生成 React 元素，不注入 HTML。
export function MarkdownPreview({ source }: { source: string }): JSX.Element {
  const blocks = parseMarkdown(source);
  return (
    <div className="md-preview" data-testid="md-preview">
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          const Tag = (block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5') as 'h3' | 'h4' | 'h5';
          return <Tag key={index}>{renderInline(block.text)}</Tag>;
        }
        if (block.kind === 'code') {
          return (
            <pre key={index} className="md-code">
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.kind === 'quote') {
          return <blockquote key={index}>{renderInline(block.text)}</blockquote>;
        }
        if (block.kind === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </Tag>
          );
        }
        return <p key={index}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

function renderInline(source: string): JSX.Element[] {
  return parseInline(source).map((token, index) => {
    if (token.kind === 'strong') return <strong key={index}>{token.text}</strong>;
    if (token.kind === 'code') return <code key={index}>{token.text}</code>;
    if (token.kind === 'link') {
      return (
        <a key={index} href={token.href} target="_blank" rel="noreferrer noopener">
          {token.text}
        </a>
      );
    }
    return <Fragment key={index}>{token.text}</Fragment>;
  });
}
