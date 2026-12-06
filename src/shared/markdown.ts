// 节目介绍的 Markdown 渲染。
//
// 只用 React 元素拼装，全程不碰 dangerouslySetInnerHTML：原文里的 <script>、
// <img onerror> 之类一律当作普通文本，因此不存在注入面。支持子集：
// 标题（# 到 ###）、无序/有序列表、引用、粗体、行内代码、围栏代码块、链接。
// 不支持子集的语法原样落成文本，不会吞内容。

export type MarkdownBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'code'; text: string };

export function parseMarkdown(source: string): MarkdownBlock[] {
  // 用 for..of 而不是 forEach：状态变量（paragraph/list/code）在同一作用域里推进，
  // 类型收窄才可信；写成闭包回调会让 TS 看不见赋值，收窄成 never。
  const lines = String(source ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let code: string[] | null = null;

  const flushParagraph = (): void => {
    if (paragraph.length > 0) {
      blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
      paragraph = [];
    }
  };
  const flushList = (): void => {
    if (list) {
      blocks.push({ kind: 'list', ordered: list.ordered, items: list.items });
      list = null;
    }
  };

  for (const line of lines) {
    const fence = /^```/.test(line.trim());
    if (code) {
      if (fence) {
        blocks.push({ kind: 'code', text: code.join('\n') });
        code = null;
      } else {
        code.push(line);
      }
      continue;
    }
    if (fence) {
      flushParagraph();
      flushList();
      code = [];
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, text: heading[2].trim() });
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      flushList();
      blocks.push({ kind: 'quote', text: quote[1] });
      continue;
    }

    const ordered = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (ordered) {
      flushParagraph();
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(ordered[1]);
      continue;
    }

    const unordered = /^\s*[-*]\s+(.*)$/.exec(line);
    if (unordered) {
      flushParagraph();
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(unordered[1]);
      continue;
    }

    if (line.trim().length === 0) {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  if (code) blocks.push({ kind: 'code', text: code.join('\n') });
  flushParagraph();
  flushList();
  return blocks;
}

/** 行内片段：粗体、行内代码、链接。返回纯数据，由渲染层组装元素。 */
export type InlineToken =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; text: string; href: string };

export function parseInline(source: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(\*\*[^*]+\*\*)|(`[^`]+`)|(\[[^\]]+\]\([^)\s]+\))/g;
  let cursor = 0;
  let matched: RegExpExecArray | null = pattern.exec(source);
  while (matched) {
    if (matched.index > cursor) tokens.push({ kind: 'text', text: source.slice(cursor, matched.index) });
    const chunk = matched[0];
    if (chunk.startsWith('**')) {
      tokens.push({ kind: 'strong', text: chunk.slice(2, -2) });
    } else if (chunk.startsWith('`')) {
      tokens.push({ kind: 'code', text: chunk.slice(1, -1) });
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
      if (link) tokens.push({ kind: 'link', text: link[1], href: safeHref(link[2]) });
      else tokens.push({ kind: 'text', text: chunk });
    }
    cursor = matched.index + chunk.length;
    matched = pattern.exec(source);
  }
  if (cursor < source.length) tokens.push({ kind: 'text', text: source.slice(cursor) });
  return tokens;
}

/** 只放行 http/https/mailto 与站内相对路径，其余（javascript:、data:）降级成 #。 */
export function safeHref(raw: string): string {
  const value = String(raw ?? '').trim();
  if (/^(https?:\/\/|mailto:|\/)/i.test(value)) return value;
  return '#';
}