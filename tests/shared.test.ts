import { describe, expect, it } from 'vitest';
import { checkCover } from '../src/shared/coverCheck';
import { isFieldEditable, tabHasEditableField } from '../src/shared/permissions';
import { parseInline, parseMarkdown, safeHref } from '../src/shared/markdown';

// 这三块是页面里被复用最多的纯函数：封面上传的准入、published 只读白名单、
// 节目介绍的安全渲染。它们都没有 DOM 依赖，因此直接当纯函数测。

describe('封面准入：1:1 且短边不小于 1400px', () => {
  it('恰好 1400×1400 通过（下边界）', () => {
    const verdict = checkCover(1400, 1400);
    expect(verdict.ok).toBe(true);
  });

  it('1399×1399 因过小被拒（下边界外一格）', () => {
    const verdict = checkCover(1399, 1399);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('size');
  });

  it('2000×1400 非正方形被拒，理由是比例而不是尺寸', () => {
    const verdict = checkCover(2000, 1400);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('ratio');
  });

  it('2800×2800 大图通过', () => {
    expect(checkCover(2800, 2800).ok).toBe(true);
  });

  it('1px 偏差也算比例不合规', () => {
    const verdict = checkCover(1401, 1400);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('ratio');
  });
});

describe('published 只读白名单', () => {
  it('草稿状态下所有字段可编辑', () => {
    expect(isFieldEditable('title', 'draft')).toBe(true);
    expect(isFieldEditable('disclosure_text', 'draft')).toBe(true);
    expect(isFieldEditable('chapters', 'draft')).toBe(true);
  });

  it('published 下标题与副标题不可编辑', () => {
    expect(isFieldEditable('title', 'published')).toBe(false);
    expect(isFieldEditable('subtitle', 'published')).toBe(false);
    expect(isFieldEditable('is_cooperation', 'published')).toBe(false);
  });

  it('published 下节目介绍与相关推荐仍可编辑（白名单本身）', () => {
    expect(isFieldEditable('intro_markdown', 'published')).toBe(true);
    expect(isFieldEditable('related_recommendations', 'published')).toBe(true);
  });

  it('基本信息标签在 published 下仍有可编辑字段，因此不禁用整个标签', () => {
    expect(tabHasEditableField('basic', 'published')).toBe(true);
    expect(tabHasEditableField('chapters', 'published')).toBe(false);
    expect(tabHasEditableField('guests', 'published')).toBe(false);
  });
});

describe('节目介绍的安全渲染', () => {
  it('把四种块级语法拆成对应块', () => {
    const blocks = parseMarkdown('# 标题\n\n正文一段\n\n- 甲\n- 乙\n\n> 引用');
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'list', 'quote']);
  });

  it('围栏代码块内部不解析标题与列表', () => {
    const blocks = parseMarkdown('\u0060\u0060\u0060\n# 不是标题\n- 不是列表\n\u0060\u0060\u0060');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe('code');
  });

  it('script 标签原样当作文本，不产生任何 html 元素', () => {
    const blocks = parseMarkdown('<script>alert(1)</script>');
    expect(blocks[0].kind).toBe('paragraph');
    if (blocks[0].kind === 'paragraph') expect(blocks[0].text).toContain('<script>');
  });

  it('javascript: 链接被降级为 #，http 与站内路径保留', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#');
    expect(safeHref('data:text/html,<b>')).toBe('#');
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('/podcast/episodes')).toBe('/podcast/episodes');
  });

  it('行内解析：粗体、行内代码、链接各归各类', () => {
    const tokens = parseInline('**重点** 与 \u0060code\u0060 与 [链接](https://example.com)');
    expect(tokens.map((token) => token.kind)).toEqual(['strong', 'text', 'code', 'text', 'link']);
  });
});
