import type { EpisodeField, EpisodeStatus, TabKey } from '../api/types';

// published 只读边界：客户口径是「published 状态下，除节目介绍与相关推荐外的字段只读」。
// 这里落成一份字段级白名单，渲染层只认这份表，不在组件里散落 disabled 判断。
//
// 白名单两处关键点：
// - 只放 intro_markdown（节目介绍）与 related_recommendations（相关推荐）两个字段；
// - 白名单是「唯一可编辑集合」，其余全部只读，包括标题、封面、音频、章节、嘉宾、
//   合作内容开关与披露文案。新增字段默认只读，必须显式加进白名单才会放开。

export const EDITABLE_WHEN_PUBLISHED: ReadonlyArray<EpisodeField> = ['intro_markdown', 'related_recommendations'];

export const ALL_EPISODE_FIELDS: ReadonlyArray<EpisodeField> = [
  'title',
  'subtitle',
  'column',
  'season',
  'episode_no',
  'cover',
  'intro_markdown',
  'is_cooperation',
  'disclosure_text',
  'related_recommendations',
];

/** 该字段在给定状态下是否可编辑；draft 下全部可编辑。 */
export function isFieldEditable(field: EpisodeField, status: EpisodeStatus): boolean {
  if (status !== 'published') return true;
  return EDITABLE_WHEN_PUBLISHED.includes(field);
}

const FIELDS_BY_TAB: Record<TabKey, EpisodeField[]> = {
  basic: [...ALL_EPISODE_FIELDS],
  audio: ['audio'],
  chapters: ['chapters'],
  guests: ['guests'],
};

/** 整块标签在 published 下是否存在可编辑字段；用来决定标签页提示与保存按钮是否可用。 */
export function tabHasEditableField(tab: TabKey, status: EpisodeStatus): boolean {
  if (status !== 'published') return true;
  return FIELDS_BY_TAB[tab].some((field) => isFieldEditable(field, status));
}

/** 测试与证据日志用的快照：published 下每个字段的期望可编辑性。 */
export function publishedFieldMatrix(): Array<{ field: EpisodeField; editable: boolean }> {
  return ALL_EPISODE_FIELDS.map((field) => ({ field, editable: isFieldEditable(field, 'published') }));
}
