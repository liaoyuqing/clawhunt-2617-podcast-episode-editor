import { useEffect, useState } from 'react';
import { Button, Dialog, Loading, MessagePlugin, Tabs } from 'tdesign-react';
import { fetchEpisode } from '../../api/client';
import type { EpisodeAggregate } from '../../api/types';
import { EpisodeStoreProvider, useEpisodeStore } from '../../state/episodeStore';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { BasicInfoTab } from './tabs/BasicInfoTab';
import { AudioTab } from './tabs/AudioTab';
import { ChaptersTab } from './tabs/ChaptersTab';
import { GuestsTab } from './tabs/GuestsTab';
import { AudioPlayerBar } from '../../components/AudioPlayerBar';

// 节目编辑页容器：四个标签共用同一份 draft store，切标签不丢输入。
// 顶部状态条展示发布状态、版本号与脏值情况；右上角是当前标签的保存按钮。

const TAB_KEYS = ['basic', 'audio', 'chapters', 'guests'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_LABEL: Record<TabKey, string> = {
  basic: '基本信息',
  audio: '音频',
  chapters: '章节',
  guests: '嘉宾',
};

export function EpisodeEditPage({ episodeId }: { episodeId: string }): JSX.Element {
  const [episode, setEpisode] = useState<EpisodeAggregate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEpisode()
      .then((data) => {
        if (!cancelled) setEpisode(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '加载失败');
      });
    return () => {
      cancelled = true;
    };
  }, [episodeId]);

  if (error) return <div className="page-error">{`加载失败：${error}`}</div>;
  if (!episode) {
    return (
      <div className="page-loading">
        <Loading loading text="加载节目数据" />
      </div>
    );
  }

  return (
    <EpisodeStoreProvider episode={episode}>
      <EpisodeEditBody episodeId={episodeId} />
    </EpisodeStoreProvider>
  );
}

function EpisodeEditBody({ episodeId }: { episodeId: string }): JSX.Element {
  const [activeTab, setActiveTab] = useState<TabKey>('basic');
  const store = useEpisodeStore();
  const guard = useUnsavedGuard();
  const published = store.status === 'published';
  const tabDirty = store.dirtyTabs.includes(activeTab);

  const handleSave = async (): Promise<void> => {
    const ok = await store.saveTab(activeTab);
    if (ok) MessagePlugin.success('已保存当前标签');
    else MessagePlugin.error(store.saveStates[activeTab].error ?? '保存失败');
  };

  return (
    <div className="episode-edit">
      <header className="episode-head">
        <div>
          <h1>节目编辑</h1>
          <p className="episode-meta">
            <span data-testid="episode-id">{`id ${episodeId}`}</span>
            <span className={'status-pill status-pill--' + store.status} data-testid="episode-status">
              {published ? '已发布' : '草稿'}
            </span>
            <span data-testid="episode-version">{`版本 v${store.version}`}</span>
            <span data-testid="dirty-flag" data-dirty={store.isDirty ? 'yes' : 'no'}>
              {store.isDirty ? '未保存：' + store.dirtyTabs.length + ' 个标签' : '全部已保存'}
            </span>
          </p>
        </div>
        <div className="episode-actions">
          <Button
            theme="default"
            variant="outline"
            data-testid="save-current"
            disabled={!tabDirty}
            onClick={() => void handleSave()}
          >
            保存当前标签
          </Button>
        </div>
      </header>

      {published ? (
        <p className="readonly-banner" data-testid="readonly-banner">
          published 状态：除节目介绍与相关推荐外，其余字段只读。
        </p>
      ) : null}

      <AudioPlayerBar />

      <Tabs value={activeTab} onChange={(value) => setActiveTab(value as TabKey)} theme="card" className="episode-tabs">
        {TAB_KEYS.map((key) => (
          <Tabs.TabPanel key={key} value={key} label={TAB_LABEL[key]}>
            {key === 'basic' ? <BasicInfoTab /> : null}
            {key === 'audio' ? <AudioTab /> : null}
            {key === 'chapters' ? <ChaptersTab /> : null}
            {key === 'guests' ? <GuestsTab /> : null}
          </Tabs.TabPanel>
        ))}
      </Tabs>

      {guard.open ? (
        <Dialog
          visible
          header="有未保存的修改"
          width={520}
          closeOnOverlayClick={false}
          confirmBtn={null}
          cancelBtn={null}
          onClose={() => void guard.decide('cancel')}
          footer={
            <div className="guard-actions">
              <Button theme="default" variant="outline" data-testid="guard-cancel" onClick={() => void guard.decide('cancel')}>
                取消
              </Button>
              <Button theme="default" variant="outline" data-testid="guard-discard" onClick={() => void guard.decide('discard')}>
                放弃离开
              </Button>
              <Button theme="primary" loading={guard.busy} data-testid="guard-save" onClick={() => void guard.decide('save')}>
                保存并离开
              </Button>
            </div>
          }
        >
          <div data-testid="guard-dialog">
            <p data-testid="guard-text">{`当前有 ${store.dirtyTabs.length} 个标签存在未保存修改，离开将丢失这些修改。`}</p>
            {guard.error ? (
              <p className="form-error" data-testid="guard-error">
                {guard.error}
              </p>
            ) : null}
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
