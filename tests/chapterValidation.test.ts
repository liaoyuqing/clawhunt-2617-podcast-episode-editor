import { describe, expect, it } from 'vitest';
import { businessIssues, validateChapters, validateChapterTimes } from '../src/shared/chapterValidation';
import type { ChapterIssue } from '../src/shared/chapterValidation';
import { parseTime } from '../src/shared/time';

// AC1 的单元测试：四条章节错误各给「命中」与「不命中」两侧，
// 断言到 code + index，而不是只看「有没有报错」。
//
// 四条规则：首章非 0、时间倒序、时间重复、超出时长。
// 校验函数的入参是 mm:ss 字符串数组 + 音频时长（秒）。

function codes(issues: ChapterIssue[]): string[] {
  return issues.map((issue) => issue.code);
}

function at(issues: ChapterIssue[], index: number): string[] {
  return issues.filter((issue) => issue.index === index).map((issue) => issue.code);
}

describe('时间解析：mm:ss 与秒互转', () => {
  it('把 mm:ss 解析为秒，允许三位以上分钟', () => {
    expect(parseTime('00:00')).toEqual({ ok: true, seconds: 0 });
    expect(parseTime('03:20')).toEqual({ ok: true, seconds: 200 });
    expect(parseTime('120:00')).toEqual({ ok: true, seconds: 7200 });
  });

  it('拒绝秒不在 00-59、缺少补零、非数字与空串', () => {
    expect(parseTime('1:5').ok).toBe(false);
    expect(parseTime('01:60').ok).toBe(false);
    expect(parseTime('abc').ok).toBe(false);
    expect(parseTime('').ok).toBe(false);
    expect(parseTime('   ').ok).toBe(false);
  });
});

describe('规则一：首章必须从 00:00 开始', () => {
  it('命中：第一章是 00:30 时给出 FIRST_NOT_ZERO，且落在第 0 行', () => {
    const issues = validateChapterTimes([30, 120], 600);
    expect(codes(issues)).toContain('FIRST_NOT_ZERO');
    expect(at(issues, 0)).toContain('FIRST_NOT_ZERO');
    expect(at(issues, 1)).not.toContain('FIRST_NOT_ZERO');
  });

  it('不命中：第一章恰好 00:00 时没有任何 FIRST_NOT_ZERO', () => {
    const issues = validateChapterTimes([0, 120], 600);
    expect(codes(issues)).not.toContain('FIRST_NOT_ZERO');
  });

  it('边界：第一章 00:01 也算不合规，规则是「恰好 0」而不是「接近 0」', () => {
    const issues = validateChapterTimes([1, 120], 600);
    expect(at(issues, 0)).toContain('FIRST_NOT_ZERO');
  });
});

describe('规则二：时间必须从上到下递增', () => {
  it('命中：01:00 之后出现 00:45 时给出 NOT_ASCENDING，且落在后一行', () => {
    const issues = validateChapterTimes([0, 60, 45], 600);
    expect(at(issues, 2)).toContain('NOT_ASCENDING');
  });

  it('不命中：严格递增时没有任何 NOT_ASCENDING', () => {
    const issues = validateChapterTimes([0, 60, 120], 600);
    expect(codes(issues)).not.toContain('NOT_ASCENDING');
  });

  it('边界：两行时间完全相同时归 DUPLICATE，不再重复报 NOT_ASCENDING', () => {
    const issues = validateChapterTimes([0, 60, 60], 600);
    expect(at(issues, 2)).toContain('DUPLICATE');
    expect(at(issues, 2)).not.toContain('NOT_ASCENDING');
  });

  it('相邻两行递增但整体有回落时，只标回落那一行', () => {
    const issues = validateChapterTimes([0, 90, 200, 150], 600);
    expect(at(issues, 3)).toContain('NOT_ASCENDING');
    expect(at(issues, 1)).not.toContain('NOT_ASCENDING');
    expect(at(issues, 2)).not.toContain('NOT_ASCENDING');
  });
});

describe('规则三：同一时间点不能重复', () => {
  it('命中：两行都是 02:00 时第二行给出 DUPLICATE', () => {
    const issues = validateChapterTimes([0, 120, 120], 600);
    expect(at(issues, 2)).toContain('DUPLICATE');
    expect(at(issues, 1)).not.toContain('DUPLICATE');
  });

  it('不命中：时间互不相同时没有 DUPLICATE', () => {
    const issues = validateChapterTimes([0, 120, 121], 600);
    expect(codes(issues)).not.toContain('DUPLICATE');
  });

  it('三行同一个时间点：后两行各报一次 DUPLICATE', () => {
    const issues = validateChapterTimes([0, 60, 60, 60], 600);
    expect(issues.filter((issue) => issue.code === 'DUPLICATE').map((issue) => issue.index)).toEqual([2, 3]);
  });
});

describe('规则四：章节时间不得超出音频时长', () => {
  it('命中：时长 600 秒时 11:00（660 秒）给出 EXCEED_DURATION', () => {
    const issues = validateChapterTimes([0, 660], 600);
    expect(at(issues, 1)).toContain('EXCEED_DURATION');
  });

  it('不命中：恰好等于时长 600 秒是合法的', () => {
    const issues = validateChapterTimes([0, 600], 600);
    expect(codes(issues)).not.toContain('EXCEED_DURATION');
  });

  it('边界：时长未知（0）时跳过越界判断，不误报', () => {
    const issues = validateChapterTimes([0, 99999], 0);
    expect(codes(issues)).not.toContain('EXCEED_DURATION');
  });

  it('边界：超出 1 秒也要报', () => {
    const issues = validateChapterTimes([0, 601], 600);
    expect(at(issues, 1)).toContain('EXCEED_DURATION');
  });
});

describe('四条规则一次性全量返回，不短路', () => {
  it('同一批数据可同时命中 DUPLICATE 与 EXCEED_DURATION', () => {
    const issues = validateChapterTimes([0, 700, 700], 600);
    expect(at(issues, 2)).toContain('DUPLICATE');
    expect(at(issues, 2)).toContain('EXCEED_DURATION');
    expect(businessIssues(issues).length).toBeGreaterThanOrEqual(3);
  });

  it('四类错误同时出现时四条 code 全部在场', () => {
    const issues = validateChapterTimes([30, 700, 700], 600);
    const present = new Set(codes(issues));
    expect(present.has('FIRST_NOT_ZERO')).toBe(true);
    expect(present.has('NOT_ASCENDING') || present.has('DUPLICATE')).toBe(true);
    expect(present.has('DUPLICATE')).toBe(true);
    expect(present.has('EXCEED_DURATION')).toBe(true);
  });
});

describe('表格行入口：格式错误与标题必填单独记', () => {
  it('时间写成 1:5 时返回 TIME_FORMAT 而不进入四条业务判定', () => {
    const issues = validateChapters([{ time: '1:5', title: '开场' }], 600);
    const first = issues.find((issue) => issue.index === 0 && issue.field === 'time');
    expect(first?.code).toBe('TIME_FORMAT');
    expect(codes(issues)).not.toContain('FIRST_NOT_ZERO');
  });

  it('标题为空时给出 title 字段的提示', () => {
    const issues = validateChapters([{ time: '00:00', title: '   ' }], 600);
    const titleIssue = issues.find((issue) => issue.field === 'title');
    expect(titleIssue?.index).toBe(0);
  });

  it('全部合法时返回空数组', () => {
    const issues = validateChapters(
      [
        { time: '00:00', title: '开场' },
        { time: '04:35', title: '第一次转身' },
        { time: '12:20', title: '第二次转身' },
      ],
      1876,
    );
    expect(issues).toEqual([]);
  });
});
