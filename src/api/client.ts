import type {
  AuthorizationDoc,
  EpisodeAggregate,
  EpisodeAudio,
  EpisodeBasic,
  Guest,
  MemberOrg,
} from './types';
import {
  getEpisode,
  listAuthorizations,
  patchBasic,
  putAudio,
  putChapters,
  putGuests,
  searchMemberOrgs,
} from '../mocks/server';

// 客户端只认这一层。真实后端接入时，把本文件的实现换成 fetch 即可，
// 页面与组件不依赖 mock 的存储细节（README「对接点」一节列了完整契约）。
//
// 保存语义：四个标签分别保存。
// - 基本信息走 PATCH（部分更新），封面上传单独一个 PUT；
// - 音频 / 章节 / 嘉宾各走一个 PUT（整块替换）。
// 由于当前是前端优先交付、接口用 mock，这里直接调用内存态的 mock 服务；
// 换真实后端时把每个函数体替换成对应路径的 fetch 即可，签名保持不变。

export interface SaveOk<T> {
  ok: true;
  data: T;
}

export interface SaveFail {
  ok: false;
  status: number;
  code: string;
  message: string;
  errors?: Array<{ index: number; code: string; message: string }>;
}

export type SaveResult<T> = SaveOk<T> | SaveFail;

function toFail(result: { status: number; body: unknown }): SaveFail {
  const body = result.body as { code?: string; message?: string; errors?: SaveFail['errors'] };
  return {
    ok: false,
    status: result.status,
    code: body.code ?? 'UNKNOWN',
    message: body.message ?? '保存失败',
    errors: body.errors,
  };
}

export async function fetchEpisode(): Promise<EpisodeAggregate> {
  return getEpisode();
}

export async function fetchMemberOrgs(keyword: string): Promise<MemberOrg[]> {
  return searchMemberOrgs(keyword);
}

export async function fetchAuthorizations(): Promise<AuthorizationDoc[]> {
  return listAuthorizations();
}

export async function saveBasicFields(patch: Partial<EpisodeBasic>): Promise<SaveResult<{ version: number }>> {
  const result = patchBasic(patch);
  return result.status === 200 ? { ok: true, data: result.body as { version: number } } : toFail(result);
}

export async function saveCover(file: { previewUrl: string; width: number; height: number }): Promise<SaveResult<{ cover_url: string; cover_width: number; cover_height: number }>> {
  const result = patchBasic({ cover_url: file.previewUrl, cover_width: file.width, cover_height: file.height });
  if (result.status !== 200) return toFail(result);
  return { ok: true, data: { cover_url: file.previewUrl, cover_width: file.width, cover_height: file.height } };
}

export async function saveAudio(input: { file_name: string; size_bytes: number; duration_seconds?: number; bitrate_kbps?: number }): Promise<SaveResult<{ audio: EpisodeAudio; version: number }>> {
  const result = putAudio(input);
  return result.status === 200 ? { ok: true, data: result.body as { audio: EpisodeAudio; version: number } } : toFail(result);
}

export async function saveChapters(chapters: Array<{ time: string; title: string }>): Promise<SaveResult<{ version: number }>> {
  const result = putChapters({ chapters });
  return result.status === 200 ? { ok: true, data: result.body as { version: number } } : toFail(result);
}

export async function saveGuests(guests: Array<Omit<Guest, 'id' | 'org_id' | 'site_id' | 'created_at' | 'created_by' | 'updated_at' | 'deleted_at'>>): Promise<SaveResult<{ version: number }>> {
  const result = putGuests({ guests });
  return result.status === 200 ? { ok: true, data: result.body as { version: number } } : toFail(result);
}
