// 领域模型。所有表都带统一 7 字段：id / org_id / site_id / created_at / created_by /
// updated_at / deleted_at（软删除，非空即视为已删除）。金额一律以「分」为整数存储。
// 本单没有金额字段，但章节与嘉宾的 id 也统一用字符串 UUID 形态。

export type EpisodeStatus = 'draft' | 'published';

export type GuestRole = 'guest' | 'host' | 'on_site';

export const GUEST_ROLES: Array<{ value: GuestRole; label: string }> = [
  { value: 'guest', label: '嘉宾' },
  { value: 'host', label: '主持' },
  { value: 'on_site', label: '现场出镜' },
];

export interface EpisodeBasic {
  id: string;
  org_id: string;
  site_id: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
  status: EpisodeStatus;
  title: string;
  subtitle: string;
  column: string;
  season: number;
  episode_no: number;
  cover_url: string;
  cover_width: number;
  cover_height: number;
  intro_markdown: string;
  is_cooperation: boolean;
  disclosure_text: string;
  related_recommendations: string[];
}

export interface EpisodeAudio {
  id: string;
  org_id: string;
  site_id: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
  file_name: string;
  url: string;
  size_bytes: number;
  duration_seconds: number;
  bitrate_kbps: number;
}

export interface Chapter {
  id: string;
  org_id: string;
  site_id: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
  time: string;
  title: string;
}

export interface Guest {
  id: string;
  org_id: string;
  site_id: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  deleted_at: string | null;
  member_org_id: string;
  member_org_name: string;
  display_name: string;
  title: string;
  role: GuestRole;
  authorization_id: string | null;
  authorization_name: string | null;
}

export interface MemberOrg {
  id: string;
  name: string;
  industry: string;
}

export interface AuthorizationDoc {
  id: string;
  name: string;
  signed_at: string;
}

export interface EpisodeAggregate {
  basic: EpisodeBasic;
  audio: EpisodeAudio | null;
  chapters: Chapter[];
  guests: Guest[];
}

/** 四个标签各自的保存结果。 */
export interface SaveMeta {
  version: number;
  updated_at: string;
}

export type TabKey = 'basic' | 'audio' | 'chapters' | 'guests';

export const TAB_LABELS: Array<{ value: TabKey; label: string }> = [
  { value: 'basic', label: '基本信息' },
  { value: 'audio', label: '音频' },
  { value: 'chapters', label: '章节' },
  { value: 'guests', label: '嘉宾' },
];
/** 受只读边界控制的字段名，与 permissions.ts 的白名单一一对应。 */
export type EpisodeField =
  | 'title'
  | 'subtitle'
  | 'column'
  | 'season'
  | 'episode_no'
  | 'cover'
  | 'intro_markdown'
  | 'is_cooperation'
  | 'disclosure_text'
  | 'related_recommendations'
  | 'audio'
  | 'chapters'
  | 'guests';
