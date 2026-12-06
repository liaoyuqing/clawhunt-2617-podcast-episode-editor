import { createBrowserRouter, RouterProvider, useParams } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { ConfigProvider } from 'tdesign-react';
import zhConfig from 'tdesign-react/es/locale/zh_CN';
import { WorkbenchLayout } from './layout/WorkbenchLayout';
import { EpisodeEditPage } from './pages/episode-edit/EpisodeEditPage';

// 路由表只有两条业务路径：
//   /podcast/episodes/:id/edit  节目编辑页（四个标签）
//   /podcast/episodes           列表占位页，仅作为「切换路由」的离开目标
// 表本身由 buildRoutes() 导出，测试用 createMemoryRouter 复用同一份，
// 保证「组件测试里点侧栏」与「浏览器里点侧栏」走的是同一条路由规则。

function EpisodeEditRoute(): JSX.Element {
  const { id } = useParams();
  return <EpisodeEditPage episodeId={id ?? ''} />;
}

export function EpisodeListPage(): JSX.Element {
  return (
    <div className="page-placeholder">
      <h2>节目列表</h2>
      <p>这里是从编辑页切换出去的目标页，用来验证未保存修改的离场确认。</p>
    </div>
  );
}

export function buildRoutes(): RouteObject[] {
  return [
    {
      path: '/',
      element: <WorkbenchLayout />,
      children: [
        { index: true, element: <EpisodeListPage /> },
        { path: 'podcast/episodes', element: <EpisodeListPage /> },
        { path: 'podcast/episodes/:id/edit', element: <EpisodeEditRoute /> },
      ],
    },
  ];
}

const router = createBrowserRouter(buildRoutes());

export function App(): JSX.Element {
  return (
    <ConfigProvider globalConfig={zhConfig}>
      <RouterProvider router={router} />
    </ConfigProvider>
  );
}
