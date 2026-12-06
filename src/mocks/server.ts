import { baseEpisode, AUTHORIZATIONS, MEMBER_ORGS } from './fixtures';
import { businessIssues, validateChapters } from '../shared/chapterValidation';
import type {
  AuthorizationDoc,
  Chapter,
  EpisodeAggregate,
  EpisodeAudio,
  EpisodeBasic,
  Guest,
  MemberOrg,
} from '../api/types';

// mock 后端：在本进程内维护一份内存态，供 MSW 的 handler 调用。
// 与真实后端的契约写在这里，README 的「对接点」一节逐条对应：
//   GET    /api/v1/podcast/episodes/:id                 → EpisodeAggregate
//   PATCH  /api/v1/podcast/episodes/:id/basic           → { basic, version }
//   PUT    /api/v1/podcast/episodes/:id/basic/cover     → { cover_url, cover_width, cover_height }
//   PUT    /api/v1/podcast/episodes/:id/audio           → { audio, version }
//   PUT    /api/v1/podcast/episodes/:id/chapters        → { chapters, version }
//   PUT    /api/v1/podcast/episodes/:id/guests          → { guests, version }
// PATCH 只用于「基本信息」里需要部分更新的两个允许字段（节目介绍、相关推荐），
// PUT 用于整块替换的音频、章节、嘉宾。二者路径分开，不共用一个端点。

export interface MockState {
  episode: EpisodeAggregate;
  version: number;
  memberOrgs: MemberOrg[];
  authorizations: AuthorizationDoc[];
  /** 最后一次写请求的审计，测试与证据日志用。 */
  writes: Array<{ method: string; path: string; at: string }>;
}

function seed(): MockState {
  return {
    episode: baseEpisode(),
    version: 3,
    memberOrgs: [...MEMBER_ORGS],
    authorizations: [...AUTHORIZATIONS],
    writes: [],
  };
}

export const state: MockState = seed();

export function resetMockState(status: 'draft' | 'published' = 'draft'): void {
  const fresh = seed();
  fresh.episode.basic.status = status;
  state.episode = fresh.episode;
  state.version = fresh.version;
  state.memberOrgs = fresh.memberOrgs;
  state.authorizations = fresh.authorizations;
  state.writes = [];
}

function stamp(): string {
  return new Date().toISOString();
}

export function getEpisode(): EpisodeAggregate {
  return {
    basic: { ...state.episode.basic },
    audio: state.episode.audio ? { ...state.episode.audio } : null,
    chapters: state.episode.chapters.map((chapter) => ({ ...chapter })),
    guests: state.episode.guests.map((guest) => ({ ...guest })),
  };
}

export interface WriteResult<T> {
  status: number;
  body: T | { code: string; message: string; errors?: unknown };
}

function record(method: string, path: string): void {
  state.writes.push({ method, path, at: stamp() });
}

export function patchBasic(input: Partial<EpisodeBasic>): WriteResult<{ version: number }> {
  record('PATCH', '/api/v1/podcast/episodes/:id/basic');
  const basic = state.episode.basic;
  if (basic.status === 'published') {
    // published 下只允许改节目介绍与相关推荐；其余字段回 409 明确拒绝，而不是静默丢弃。
    const blocked = Object.keys(input).filter((key) => key !== 'intro_markdown' && key !== 'related_recommendations');
    if (blocked.length > 0) {
      return {
        status: 409,
        body: { code: 'FIELD_LOCKED', message: `published 状态下这些字段只读：${blocked.join(', ')}` },
      };
    }
  }
  if (typeof input.title === 'string' && input.title.trim().length === 0) {
    return { status: 422, body: { code: 'TITLE_REQUIRED', message: '标题不能为空' } };
  }
  Object.assign(basic, input, { updated_at: stamp() });
  state.version += 1;
  return { status: 200, body: { version: state.version } };
}

export function putAudio(input: { file_name: string; size_bytes: number; duration_seconds?: number; bitrate_kbps?: number }): WriteResult<{ audio: EpisodeAudio; version: number }> {
  record('PUT', '/api/v1/podcast/episodes/:id/audio');
  const duration = input.duration_seconds ?? probeDuration(input.size_bytes);
  const audio: EpisodeAudio = {
    id: state.episode.audio?.id ?? 'a1f0c3d4-51b2-4c88-8d3e-0b7c2a9e1102',
    org_id: state.episode.basic.org_id,
    site_id: state.episode.basic.site_id,
    created_at: state.episode.audio?.created_at ?? stamp(),
    created_by: state.episode.basic.created_by,
    updated_at: stamp(),
    deleted_at: null,
    file_name: input.file_name,
    url: '/mock/' + input.file_name,
    size_bytes: input.size_bytes,
    duration_seconds: duration,
    bitrate_kbps: input.bitrate_kbps ?? 128,
  };
  state.episode.audio = audio;
  state.version += 1;
  return { status: 200, body: { audio, version: state.version } };
}

/** 与真实后端一致的 4 条校验：调用的是 shared/chapterValidation.ts，不是另写一份。 */
export function putChapters(input: { chapters: Array<{ time: string; title: string }> }): WriteResult<{ version: number; chapters?: Chapter[] }> {
  record('PUT', '/api/v1/podcast/episodes/:id/chapters');
  const duration = state.episode.audio?.duration_seconds ?? 0;
  const issues = businessIssues(validateChapters(input.chapters, duration));
  if (issues.length > 0) {
    // 与真实后端约定：422 + 逐条 {index, code, message}，前端可原样展示。
    return {
      status: 422,
      body: { code: 'CHAPTER_INVALID', message: '章节校验未通过', errors: issues },
    };
  }
  const now = stamp();
  state.episode.chapters = input.chapters.map((chapter, index) => ({
    id: state.episode.chapters[index]?.id ?? `c0000001-0000-4000-8000-00000000000${index + 1}`,
    org_id: state.episode.basic.org_id,
    site_id: state.episode.basic.site_id,
    created_at: state.episode.chapters[index]?.created_at ?? now,
    created_by: state.episode.basic.created_by,
    updated_at: now,
    deleted_at: null,
    time: chapter.time,
    title: chapter.title,
  }));
  state.version += 1;
  return { status: 200, body: { version: state.version } };
}

export function putGuests(input: { guests: Array<Omit<Guest, 'id' | 'org_id' | 'site_id' | 'created_at' | 'created_by' | 'updated_at' | 'deleted_at'>> }): WriteResult<{ version: number }> {
  record('PUT', '/api/v1/podcast/episodes/:id/guests');
  const now = stamp();
  state.episode.guests = input.guests.map((guest, index) => ({
    ...guest,
    id: state.episode.guests[index]?.id ?? `g0000001-0000-4000-8000-00000000000${index + 1}`,
    org_id: state.episode.basic.org_id,
    site_id: state.episode.basic.site_id,
    created_at: state.episode.guests[index]?.created_at ?? now,
    created_by: state.episode.basic.created_by,
    updated_at: now,
    deleted_at: null,
  }));
  state.version += 1;
  return { status: 200, body: { version: state.version } };
}

export function searchMemberOrgs(keyword: string): MemberOrg[] {
  const needle = keyword.trim();
  if (needle.length === 0) return state.memberOrgs.slice(0, 5);
  return state.memberOrgs.filter((org) => org.name.includes(needle));
}

export function listAuthorizations(): AuthorizationDoc[] {
  return state.authorizations;
}

/** 上传文件时若前端拿不到音频元数据，服务端按码率估时长的兜底路径。 */
function probeDuration(sizeBytes: number): number {
  const bytesPerSecond = 16000;
  return Math.max(1, Math.round(sizeBytes / bytesPerSecond));
}
