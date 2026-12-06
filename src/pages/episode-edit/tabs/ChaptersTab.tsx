import { useMemo } from 'react';
import { Button, Input, MessagePlugin, Table, Tag } from 'tdesign-react';
import type { PrimaryTableCol } from 'tdesign-react';
import { useEpisodeStore } from '../../../state/episodeStore';
import type { DraftChapter } from '../../../state/episodeStore';
import { isFieldEditable } from '../../../shared/permissions';
import { businessIssues, issuesByRow, validateChapters } from '../../../shared/chapterValidation';
import type { ChapterIssue, ChapterRuleCode } from '../../../shared/chapterValidation';
import { formatTime, parseTime } from '../../../shared/time';
import { getPlayhead } from '../../../state/audioProbe';

// 章节标签。
//
// 校验在这里「即时」跑：每次输入都重算，行内直接显示命中的规则，
// 表头汇总四条规则各自命中多少行。校验实现来自 shared/chapterValidation.ts，
// 与 mock 后端 PUT /chapters 的 422 判定是同一份代码，不存在两套口径。
//
// 「在此处插入章节」读顶部试听条暴露的播放位置；插入后立刻重算，
// 因此新插的一行若落在倒序或重复位置，会当场标出来。

let chapterSeq = 0;

function nextChapterKey(): string {
  chapterSeq += 1;
  return 'new-chapter-' + chapterSeq;
}

export function ChaptersTab(): JSX.Element {
  const store = useEpisodeStore();
  const chapters = store.draft.chapters;
  const duration = store.draft.audio?.duration_seconds ?? 0;
  const canEdit = isFieldEditable('chapters', store.status);

  const issues = useMemo(() => validateChapters(chapters, duration), [chapters, duration]);
  const rows = useMemo(() => issuesByRow(issues), [issues]);
  const ruleCounts = useMemo(() => countByRule(issues), [issues]);
  const blocking = businessIssues(issues);

  const update = (index: number, patch: Partial<DraftChapter>): void => {
    store.setChapters(chapters.map((chapter, cursor) => (cursor === index ? { ...chapter, ...patch } : chapter)));
  };

  const insertHere = (): void => {
    const seconds = Math.round(getPlayhead());
    const next = [...chapters, { key: nextChapterKey(), time: formatTime(seconds), title: '新章节' }];
    next.sort((a, b) => (parseTime(a.time).seconds ?? 0) - (parseTime(b.time).seconds ?? 0));
    store.setChapters(next);
    MessagePlugin.info('已在 ' + formatTime(seconds) + ' 插入章节');
  };

  const columns: PrimaryTableCol<DraftChapter>[] = [
    {
      colKey: 'time',
      title: '时间',
      width: 170,
      cell: (params) => (
        <div className="chapter-time-cell">
          <Input
            value={chapters[params.rowIndex]?.time ?? ''}
            readOnly={!canEdit}
            placeholder="mm:ss"
            data-testid={'chapter-time-' + params.rowIndex}
            onChange={(value) => update(params.rowIndex, { time: String(value) })}
          />
          <RowIssues issues={rows.get(params.rowIndex) ?? []} field="time" />
        </div>
      ),
    },
    {
      colKey: 'title',
      title: '章节标题',
      cell: (params) => (
        <div className="chapter-title-cell">
          <Input
            value={chapters[params.rowIndex]?.title ?? ''}
            readOnly={!canEdit}
            data-testid={'chapter-title-' + params.rowIndex}
            onChange={(value) => update(params.rowIndex, { title: String(value) })}
          />
          <RowIssues issues={rows.get(params.rowIndex) ?? []} field="title" />
        </div>
      ),
    },
    {
      colKey: 'op',
      title: '',
      width: 90,
      cell: (params) => (
        <Button
          theme="danger"
          variant="text"
          disabled={!canEdit}
          data-testid={'chapter-remove-' + params.rowIndex}
          onClick={() => store.setChapters(chapters.filter((_, cursor) => cursor !== params.rowIndex))}
        >
          删除
        </Button>
      ),
    },
  ];

  return (
    <div className="tab-body" data-testid="tab-chapters">
      <div className="chapter-toolbar">
        <Button
          theme="default"
          variant="outline"
          disabled={!canEdit}
          data-testid="chapter-add"
          onClick={() =>
            store.setChapters([...chapters, { key: nextChapterKey(), time: formatTime(duration), title: '新章节' }])
          }
        >
          添加章节
        </Button>
        <Button theme="primary" variant="outline" disabled={!canEdit} data-testid="chapter-insert-here" onClick={insertHere}>
          在此处插入章节
        </Button>
        <span className="hint" data-testid="chapter-playhead">
          播放位置 {formatTime(Math.round(getPlayhead()))}
        </span>
        <span className="hint" data-testid="chapter-duration">
          音频时长 {duration > 0 ? formatTime(duration) : '未知'}
        </span>
      </div>

      <ul className="rule-summary" data-testid="chapter-rule-summary">
        {RULE_ROWS.map(([code, label]) => {
          const count = ruleCounts[code];
          return (
            <li
              key={code}
              data-testid={'rule-' + code}
              data-count={count}
              className={count > 0 ? 'rule-item rule-item--bad' : 'rule-item'}
            >
              <Tag theme={count > 0 ? 'danger' : 'success'} variant="light">
                {label}
              </Tag>
              <span>{count > 0 ? count + ' 处不合规' : '通过'}</span>
            </li>
          );
        })}
      </ul>

      <div data-testid="chapter-table">
        <Table<DraftChapter>
          rowKey="key"
          data={chapters}
          columns={columns}
          size="small"
          rowAttributes={({ rowIndex }) => ({ 'data-testid': 'chapter-row-' + rowIndex })}
          empty={'还没有章节。可以添加一行，或按试听位置插入。'}
        />
      </div>

      <p className="hint" data-testid="chapter-issue-total">
        共 {issues.length} 条提示，其中四条业务规则 {blocking.length} 条；保存时后端用同一份实现再校验一次。
      </p>
    </div>
  );
}

const RULE_ROWS: Array<[ChapterRuleCode, string]> = [
  ['FIRST_NOT_ZERO', '首章非 0'],
  ['NOT_ASCENDING', '时间倒序'],
  ['DUPLICATE', '时间重复'],
  ['EXCEED_DURATION', '超出时长'],
];

function RowIssues({ issues, field }: { issues: ChapterIssue[]; field: 'time' | 'title' }): JSX.Element | null {
  const relevant = issues.filter((issue) => issue.field === field);
  if (relevant.length === 0) return null;
  return (
    <div className="row-issues">
      {relevant.map((issue, index) => (
        <span key={index} className="row-issue" data-code={issue.code} data-testid={'issue-' + issue.code + '-' + issue.index}>
          {issue.message}
        </span>
      ))}
    </div>
  );
}

function countByRule(issues: ChapterIssue[]): Record<ChapterRuleCode, number> {
  const counts: Record<ChapterRuleCode, number> = {
    FIRST_NOT_ZERO: 0,
    NOT_ASCENDING: 0,
    DUPLICATE: 0,
    EXCEED_DURATION: 0,
  };
  issues.forEach((issue) => {
    if (issue.code !== 'TIME_FORMAT') counts[issue.code] += 1;
  });
  return counts;
}
