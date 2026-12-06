import { parseTime } from './time';

// 章节校验的唯一实现。
// 前端章节表格的即时提示、mock 后端的 PUT /episodes/:id/chapters 的 422 响应、
// 单元测试，三处 import 的都是本文件；改一处三处同步，避免前后端各写一遍后行为漂移。
//
// 四条业务规则（顺序固定，文案固定）：
//   1. FIRST_NOT_ZERO    首章必须恰好是 00:00，不是「接近 0」
//   2. NOT_ASCENDING     从上到下时间必须严格递增；比上一行小即判倒序
//   3. DUPLICATE         同一秒值只能出现一次
//   4. EXCEED_DURATION   秒值 > 音频时长即越界；恰好等于时长是合法的
//
// 设计约束：四条规则一次性全部返回，不短路。同一行可以同时命中多条，
// 例如某行既重复又超出时长时，返回 DUPLICATE + EXCEED_DURATION 两条。
// 时间格式错误（`1:5`、`01:60`、`abc`）单独记为 TIME_FORMAT，不参与四条业务判定。

export const CHAPTER_ERROR_CODES = [
  'FIRST_NOT_ZERO',
  'NOT_ASCENDING',
  'DUPLICATE',
  'EXCEED_DURATION',
] as const;

export type ChapterRuleCode = (typeof CHAPTER_ERROR_CODES)[number];
export type ChapterErrorCode = ChapterRuleCode | 'TIME_FORMAT';

export interface ChapterIssue {
  index: number;
  code: ChapterErrorCode;
  field: 'time' | 'title';
  message: string;
}

export interface ChapterLike {
  id?: string;
  time: string;
  title: string;
}

function mmss(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function ruleMessage(code: ChapterRuleCode, seconds: number, durationSeconds: number): string {
  switch (code) {
    case 'FIRST_NOT_ZERO':
      return `第一章必须从 00:00 开始，当前为 ${mmss(seconds)}`;
    case 'NOT_ASCENDING':
      return `${mmss(seconds)} 早于上一节，章节时间必须递增`;
    case 'DUPLICATE':
      return `${mmss(seconds)} 出现了多个章节，时间不能重复`;
    case 'EXCEED_DURATION':
      return `${mmss(seconds)} 超出音频时长 ${mmss(durationSeconds)}`;
    default:
      return '';
  }
}

export const TIME_FORMAT_MESSAGE = '时间格式应为 mm:ss，例如 03:20';

/**
 * 校验已经换算成秒的时间轴。
 * @param timesInSeconds 与表格行一一对应，null 表示该行时间格式非法
 * @param durationSeconds 音频时长（秒）；未知或 0 表示跳过越界判断
 */
export function validateChapterTimes(timesInSeconds: Array<number | null>, durationSeconds: number): ChapterIssue[] {
  const issues: ChapterIssue[] = [];
  const limit = Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.floor(durationSeconds) : 0;

  timesInSeconds.forEach((current, index) => {
    if (current === null) {
      issues.push({ index, code: 'TIME_FORMAT', field: 'time', message: TIME_FORMAT_MESSAGE });
      return;
    }

    if (index === 0 && current !== 0) {
      issues.push({ index, code: 'FIRST_NOT_ZERO', field: 'time', message: ruleMessage('FIRST_NOT_ZERO', current, limit) });
    }

    if (limit > 0 && current > limit) {
      issues.push({ index, code: 'EXCEED_DURATION', field: 'time', message: ruleMessage('EXCEED_DURATION', current, limit) });
    }

    const duplicated = timesInSeconds.slice(0, index).some((value) => value !== null && value === current);
    if (duplicated) {
      issues.push({ index, code: 'DUPLICATE', field: 'time', message: ruleMessage('DUPLICATE', current, limit) });
    }

    if (!duplicated) {
      const previous = findPreviousTime(timesInSeconds, index);
      if (previous !== null && current < previous) {
        issues.push({ index, code: 'NOT_ASCENDING', field: 'time', message: ruleMessage('NOT_ASCENDING', current, limit) });
      }
    }
  });

  return issues;
}

function findPreviousTime(times: Array<number | null>, index: number): number | null {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const value = times[cursor];
    if (value !== null) return value;
  }
  return null;
}

/** 表格行入口：先解析 mm:ss，再跑四条业务规则，最后补标题必填。 */
export function validateChapters(chapters: ChapterLike[], durationSeconds: number): ChapterIssue[] {
  const seconds = chapters.map((chapter) => {
    const parsed = parseTime(chapter.time);
    return parsed.ok ? parsed.seconds : null;
  });

  const issues = validateChapterTimes(seconds, durationSeconds);

  chapters.forEach((chapter, index) => {
    if (String(chapter.title ?? '').trim().length === 0) {
      issues.push({ index, code: 'TIME_FORMAT', field: 'title', message: '章节标题不能为空' });
    }
  });

  return issues;
}

/** 只保留四条业务规则的 issue，供表头汇总与后端 422 复用。 */
export function businessIssues(issues: ChapterIssue[]): ChapterIssue[] {
  return issues.filter((issue) => (CHAPTER_ERROR_CODES as readonly string[]).includes(issue.code));
}

export function issuesByRow(issues: ChapterIssue[]): Map<number, ChapterIssue[]> {
  const map = new Map<number, ChapterIssue[]>();
  issues.forEach((issue) => {
    const list = map.get(issue.index) ?? [];
    list.push(issue);
    map.set(issue.index, list);
  });
  return map;
}
