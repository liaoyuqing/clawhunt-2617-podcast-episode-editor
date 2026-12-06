import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { useEpisodeStore } from '../state/episodeStore';

// 未保存修改守卫。
//
// 拦截范围覆盖两类离开方式：
//   1. 点侧栏/页内路由链接（react-router 的 useBlocker 拦截 push）；
//   2. 关闭或刷新浏览器标签（beforeunload，浏览器只允许弹原生提示）。
//
// 拦截后不直接放行，先弹自定义确认框，三个动作：
//   - 保存并离开：先保存所有脏标签，全部成功才继续离开；任一失败则留在原页并给出错误；
//   - 放弃离开：丢弃脏值并放行；
//   - 取消：留在原页，什么都不改。

export type GuardDecision = 'save' | 'discard' | 'cancel';

export interface UnsavedGuard {
  /** 当前是否有待处理的离开请求（弹窗是否可见）。 */
  open: boolean;
  pendingPath: string | null;
  busy: boolean;
  error: string | null;
  decide: (decision: GuardDecision) => Promise<void>;
}

export function useUnsavedGuard(): UnsavedGuard {
  const { isDirty, saveAllTabs } = useEpisodeStore();
  const blocker = useBlocker(
    useCallback(
      (args: { currentLocation: { pathname: string }; nextLocation: { pathname: string } }) =>
        isDirty && args.currentLocation.pathname !== args.nextLocation.pathname,
      [isDirty],
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    if (blocker.state === 'blocked') {
      previousPath.current = blocker.location.pathname;
    }
  }, [blocker]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const decide = useCallback(async (decision: GuardDecision) => {
    if (blocker.state !== 'blocked') return;
    if (decision === 'cancel') {
      setError(null);
      setBusy(false);
      blocker.reset();
      return;
    }
    if (decision === 'discard') {
      setError(null);
      setBusy(false);
      blocker.proceed();
      return;
    }
    setBusy(true);
    setError(null);
    const saved = await saveAllTabs();
    setBusy(false);
    if (saved) {
      blocker.proceed();
    } else {
      // 保存失败时停在原页：不 proceed，也不 reset，保留用户输入以便重试。
      setError('保存失败，已留在当前页。请检查提示后重试。');
    }
  }, [blocker, saveAllTabs]);

  return {
    open: blocker.state === 'blocked',
    pendingPath: blocker.state === 'blocked' ? blocker.location.pathname : previousPath.current,
    busy,
    error,
    decide,
  };
}
