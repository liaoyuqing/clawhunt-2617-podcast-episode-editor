import { NavLink, Outlet } from 'react-router-dom';

// 侧栏仅用于演示路由切换；离场拦截挂在编辑页里，对任意路由切换都生效。

const NAV = [
  { to: '/podcast/episodes', label: '节目列表' },
  { to: '/podcast/episodes/6f1c9d2a-3b44-4c1f-9a10-58d0c7e2b001/edit', label: '编辑本期节目' },
];

export function WorkbenchLayout(): JSX.Element {
  return (
    <div className="workbench">
      <aside className="workbench-side" aria-label="工作台侧栏">
        <div className="workbench-brand">会员空间工作台</div>
        <nav>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'nav-item nav-item--active' : 'nav-item')}
              data-testid={`nav-${item.label}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <p className="workbench-foot">示例数据 · 全部虚构</p>
      </aside>
      <main className="workbench-main">
        <Outlet />
      </main>
    </div>
  );
}
