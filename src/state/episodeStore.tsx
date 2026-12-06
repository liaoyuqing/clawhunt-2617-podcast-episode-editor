import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Chapter, EpisodeAggregate, EpisodeAudio, EpisodeBasic, Guest, TabKey } from '../api/types';
import { saveAudio, saveBasicFields, saveChapters, saveGuests } from '../api/client';
import type { SaveFail } from '../api/client';

// 单一状态源：四个标签共用一份 draft，切标签不丢输入。
// dirty 的判定是「draft 与该标签最后一次成功保存的快照不等」，逐标签独立，
// 因此任一标签有脏值都会触发离场确认。

// key 是行内稳定标识，只用于表格 rowKey 与 React key。
// 时间列会随输入变化，若拿 time 当 rowKey，每次敲键表格都会重建行、输入框失焦。
export type DraftChapter = { key: string; time: string; title: string };
export type DraftGuest = {
  member_org_id: string;
  member_org_name: string;
  display_name: string;
  title: string;
  role: Guest['role'];
  authorization_id: string | null;
  authorization_name: string | null;
};

export interface Draft {
  basic: EpisodeBasic;
  audio: EpisodeAudio | null;
  chapters: DraftChapter[];
  guests: DraftGuest[];
}

export interface TabSaveState {
  saving: boolean;
  error: string | null;
  savedAt: string | null;
}

interface EpisodeStoreValue {
  status: EpisodeBasic['status'];
  draft: Draft;
  saved: Draft;
  version: number;
  dirtyTabs: TabKey[];
  isDirty: boolean;
  saveStates: Record<TabKey, TabSaveState>;
  setBasicField: <K extends keyof EpisodeBasic>(key: K, value: EpisodeBasic[K]) => void;
  replaceBasic: (next: EpisodeBasic) => void;
  setChapters: (next: DraftChapter[]) => void;
  setGuests: (next: DraftGuest[]) => void;
  applyAudio: (next: EpisodeAudio) => void;
  saveTab: (tab: TabKey) => Promise<boolean>;
  saveAllTabs: () => Promise<boolean>;
  discardTab: (tab: TabKey) => void;
}

const emptySaveState: TabSaveState = { saving: false, error: null, savedAt: null };

/**
 * 把 source 里某个标签的值搬到 target 的同一标签上。
 * 写成逐分支函数而不是 target[tab] = source[tab]，是因为后者会被 TS 收窄成
 * 各标签类型的交叉（never 赋值）。这里每个分支都带上明确类型。
 */
export function settleTab(target: Draft, source: Draft, tab: TabKey): void {
  if (tab === 'basic') {
    target.basic = { ...source.basic };
    return;
  }
  if (tab === 'audio') {
    target.audio = source.audio ? { ...source.audio } : null;
    return;
  }
  if (tab === 'chapters') {
    target.chapters = source.chapters.map((chapter) => ({ ...chapter }));
    return;
  }
  target.guests = source.guests.map((guest) => ({ ...guest }));
}

const EpisodeStoreContext = createContext<EpisodeStoreValue | null>(null);

function cloneDraft(input: Draft): Draft {
  return {
    basic: { ...input.basic },
    audio: input.audio ? { ...input.audio } : null,
    chapters: input.chapters.map((chapter) => ({ ...chapter })),
    guests: input.guests.map((guest) => ({ ...guest })),
  };
}

export function toDraft(episode: EpisodeAggregate): Draft {
  return cloneDraft({
    basic: episode.basic,
    audio: episode.audio,
    chapters: episode.chapters.map((chapter, index) => ({
      key: chapter.id || 'chapter-' + index,
      time: chapter.time,
      title: chapter.title,
    })),
    guests: episode.guests.map((guest) => ({
      member_org_id: guest.member_org_id,
      member_org_name: guest.member_org_name,
      display_name: guest.display_name,
      title: guest.title,
      role: guest.role,
      authorization_id: guest.authorization_id,
      authorization_name: guest.authorization_name,
    })),
  });
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function tabIsDirty(tab: TabKey, draft: Draft, saved: Draft): boolean {
  return !sameValue(draft[tab], saved[tab]);
}

function firstError(result: SaveFail): string {
  if (result.errors && result.errors.length > 0) {
    return result.errors.map((issue) => issue.message).join('；');
  }
  return result.message;
}

export function EpisodeStoreProvider({ episode, children }: { episode: EpisodeAggregate; children: ReactNode }): JSX.Element {
  const initial = useMemo(() => toDraft(episode), [episode]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [saved, setSaved] = useState<Draft>(initial);
  const [version, setVersion] = useState(3);
  const [saveStates, setSaveStates] = useState<Record<TabKey, TabSaveState>>({
    basic: emptySaveState,
    audio: emptySaveState,
    chapters: emptySaveState,
    guests: emptySaveState,
  });
  const draftRef = useRef<Draft>(initial);
  const savedRef = useRef<Draft>(initial);

  const commit = useCallback((next: Draft) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const commitSaved = useCallback((next: Draft) => {
    savedRef.current = next;
    setSaved(next);
  }, []);

  const mark = useCallback((tab: TabKey, patch: Partial<TabSaveState>) => {
    setSaveStates((prev) => ({ ...prev, [tab]: { ...prev[tab], ...patch } }));
  }, []);

  const setBasicField = useCallback(<K extends keyof EpisodeBasic>(key: K, value: EpisodeBasic[K]) => {
    const next = cloneDraft(draftRef.current);
    next.basic = { ...next.basic, [key]: value };
    commit(next);
  }, [commit]);

  const replaceBasic = useCallback((nextBasic: EpisodeBasic) => {
    const next = cloneDraft(draftRef.current);
    next.basic = { ...nextBasic, updated_at: new Date().toISOString() };
    commit(next);
  }, [commit]);

  const setChapters = useCallback((nextChapters: DraftChapter[]) => {
    const next = cloneDraft(draftRef.current);
    next.chapters = nextChapters.map((chapter) => ({ ...chapter }));
    commit(next);
  }, [commit]);

  const setGuests = useCallback((nextGuests: DraftGuest[]) => {
    const next = cloneDraft(draftRef.current);
    next.guests = nextGuests.map((guest) => ({ ...guest }));
    commit(next);
  }, [commit]);

  const applyAudio = useCallback((nextAudio: EpisodeAudio) => {
    const next = cloneDraft(draftRef.current);
    next.audio = { ...nextAudio };
    commit(next);
  }, [commit]);

  const saveTab = useCallback(async (tab: TabKey): Promise<boolean> => {
    mark(tab, { saving: true, error: null });
    const snapshot = cloneDraft(draftRef.current);
    try {
      if (tab === 'basic') {
        const result = await saveBasicFields(snapshot.basic);
        if (!result.ok) {
          mark(tab, { saving: false, error: firstError(result) });
          return false;
        }
        setVersion(result.data.version);
      } else if (tab === 'audio') {
        const audio = snapshot.audio;
        if (!audio) {
          mark(tab, { saving: false, error: '尚未选择音频文件' });
          return false;
        }
        const result = await saveAudio({
          file_name: audio.file_name,
          size_bytes: audio.size_bytes,
          duration_seconds: audio.duration_seconds,
          bitrate_kbps: audio.bitrate_kbps,
        });
        if (!result.ok) {
          mark(tab, { saving: false, error: firstError(result) });
          return false;
        }
        const applied = cloneDraft(draftRef.current);
        applied.audio = { ...result.data.audio };
        commit(applied);
        setVersion(result.data.version);
      } else if (tab === 'chapters') {
        const result = await saveChapters(snapshot.chapters);
        if (!result.ok) {
          mark(tab, { saving: false, error: '后端校验未通过：' + firstError(result) });
          return false;
        }
        setVersion(result.data.version);
      } else {
        const result = await saveGuests(snapshot.guests);
        if (!result.ok) {
          mark(tab, { saving: false, error: firstError(result) });
          return false;
        }
        setVersion(result.data.version);
      }

      const settled = cloneDraft(draftRef.current);
      settleTab(settled, snapshot, tab);
      commitSaved(settled);
      mark(tab, { saving: false, error: null, savedAt: new Date().toISOString() });
      return true;
    } catch (error) {
      mark(tab, { saving: false, error: error instanceof Error ? error.message : '保存失败' });
      return false;
    }
  }, [commit, commitSaved, mark]);

  const discardTab = useCallback((tab: TabKey) => {
    const next = cloneDraft(draftRef.current);
    settleTab(next, cloneDraft(savedRef.current), tab);
    commit(next);
    mark(tab, { saving: false, error: null });
  }, [commit, mark]);

  const dirtyTabs = useMemo(
    () => (['basic', 'audio', 'chapters', 'guests'] as TabKey[]).filter((tab) => tabIsDirty(tab, draft, saved)),
    [draft, saved],
  );

  const saveAllTabs = useCallback(async (): Promise<boolean> => {
    for (const tab of dirtyTabs) {
      const ok = await saveTab(tab);
      if (!ok) return false;
    }
    return true;
  }, [dirtyTabs, saveTab]);

  const value: EpisodeStoreValue = {
    status: draft.basic.status,
    draft,
    saved,
    version,
    dirtyTabs,
    isDirty: dirtyTabs.length > 0,
    saveStates,
    setBasicField,
    replaceBasic,
    setChapters,
    setGuests,
    applyAudio,
    saveTab,
    saveAllTabs,
    discardTab,
  };

  return <EpisodeStoreContext.Provider value={value}>{children}</EpisodeStoreContext.Provider>;
}

export function useEpisodeStore(): EpisodeStoreValue {
  const value = useContext(EpisodeStoreContext);
  if (!value) throw new Error('useEpisodeStore 必须在 EpisodeStoreProvider 内使用');
  return value;
}

export type { Chapter };
