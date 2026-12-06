import { resetMockState } from './server';

// 演示/取证用的状态开关。
//
// 页面默认读 draft 状态的数据；把这个模块在入口调用一次后，可以用查询串
// 把 mock 后端切到 published，用来复查「published 下只读」这一条验收：
//   编辑页地址 + ?demoState=published
// 它只影响 mock 的内存态，不参与任何业务判断；真实后端接入后整段删除。
export function applyDemoStateFromUrl(): void {
  if (typeof window === 'undefined') return;
  const requested = new URLSearchParams(window.location.search).get('demoState');
  if (requested === 'published' || requested === 'draft') {
    resetMockState(requested);
  }
}
