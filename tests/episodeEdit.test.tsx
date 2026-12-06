import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { buildRoutes } from '../src/App';
import { resetMockState, state } from '../src/mocks/server';
import { DEMO_EPISODE_ID } from '../src/mocks/fixtures';

// 组件级验收用例（AC2 与 AC3 在测试层可断言的部分，外加章节/嘉宾标签的界面行为）。
//
// 每个用例都从 resetMockState 开始，mock 后端的状态不跨用例泄漏。
// TDesign 的 Input 把 data-testid 放在外层包裹 div 上，真正的 <input> 在内层，
// 所以这里统一用 getByLabelText（label 包住了控件）拿原生输入框。

const EDIT_PATH = '/podcast/episodes/' + DEMO_EPISODE_ID + '/edit';

function setup(): { router: ReturnType<typeof createMemoryRouter>; user: ReturnType<typeof userEvent.setup> } {
  const router = createMemoryRouter(buildRoutes(), { initialEntries: [EDIT_PATH] });
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  return { router, user };
}

function titleInput(): HTMLInputElement {
  return screen.getByLabelText('标题') as HTMLInputElement;
}

beforeEach(() => {
  resetMockState('draft');
});

describe('AC2 · published 状态下标题只读', () => {
  it('标题输入框 readOnly 为 true，同页的节目介绍仍可编辑', async () => {
    resetMockState('published');
    setup();
    await screen.findByTestId('input-title');

    expect(titleInput().readOnly).toBe(true);
    expect(titleInput()).toHaveAttribute('readonly');

    const intro = screen.getByTestId('input-intro') as HTMLTextAreaElement;
    expect(intro.tagName).toBe('TEXTAREA');
    expect(intro.readOnly).toBe(false);
  });

  it('published 下往标题里输入不会改变取值', async () => {
    resetMockState('published');
    const { user } = setup();
    await screen.findByTestId('input-title');
    const input = titleInput();
    const before = input.value;
    await user.type(input, '不该写进去');
    expect(input.value).toBe(before);
  });

  it('published 下副标题与披露文案同样只读，相关推荐仍可编辑', async () => {
    resetMockState('published');
    setup();
    await screen.findByTestId('input-title');

    expect((screen.getByLabelText('副标题') as HTMLInputElement).readOnly).toBe(true);
    expect((screen.getByLabelText('披露文案') as HTMLInputElement).readOnly).toBe(true);
    const related = screen.getByTestId('input-related-0').querySelector('input') as HTMLInputElement;
    expect(related.readOnly).toBe(false);
  });

  it('draft 状态下同一批字段可编辑（对照，证明只读来自状态而非写死）', async () => {
    setup();
    await screen.findByTestId('input-title');
    expect(titleInput().readOnly).toBe(false);
    expect((screen.getByLabelText('副标题') as HTMLInputElement).readOnly).toBe(false);
  });
});

describe('AC3 · 有未保存修改时切换路由弹出确认框', () => {
  it('改动后点侧栏「节目列表」会弹确认框，路由仍停在编辑页', async () => {
    const { router, user } = setup();
    await screen.findByTestId('input-title');
    await user.type(titleInput(), '改过的标题');
    expect(screen.getByTestId('dirty-flag')).toHaveAttribute('data-dirty', 'yes');

    await user.click(screen.getByTestId('nav-节目列表'));

    expect(await screen.findByTestId('guard-dialog')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(EDIT_PATH);
  });

  it('点「取消」留在原页，刚才的输入还在', async () => {
    const { router, user } = setup();
    await screen.findByTestId('input-title');
    await user.type(titleInput(), '-取消后应保留');
    const expected = titleInput().value;

    await user.click(screen.getByTestId('nav-节目列表'));
    await screen.findByTestId('guard-dialog');
    await user.click(screen.getByTestId('guard-cancel'));

    expect(router.state.location.pathname).toBe(EDIT_PATH);
    expect(titleInput().value).toBe(expected);
    expect(screen.getByTestId('dirty-flag')).toHaveAttribute('data-dirty', 'yes');
    expect(screen.queryByTestId('guard-dialog')).not.toBeInTheDocument();
  });

  it('点「放弃离开」直接跳转，不产生任何写请求', async () => {
    const { router, user } = setup();
    await screen.findByTestId('input-title');
    await user.type(titleInput(), '-要丢弃的这段');
    const writesBefore = state.writes.length;

    await user.click(screen.getByTestId('nav-节目列表'));
    await screen.findByTestId('guard-dialog');
    await user.click(screen.getByTestId('guard-discard'));

    expect(router.state.location.pathname).toBe('/podcast/episodes');
    expect(state.writes.length).toBe(writesBefore);
  });

  it('点「保存并离开」先 PATCH /basic 再跳转，落库内容就是刚才的输入', async () => {
    const { router, user } = setup();
    await screen.findByTestId('input-title');
    await user.type(titleInput(), '-保存后再走');

    await user.click(screen.getByTestId('nav-节目列表'));
    await screen.findByTestId('guard-dialog');
    await user.click(screen.getByTestId('guard-save'));

    await screen.findByRole('heading', { name: '节目列表' });
    expect(router.state.location.pathname).toBe('/podcast/episodes');
    const patched = state.writes.find((entry) => entry.method === 'PATCH');
    expect(patched?.path).toContain('/basic');
    expect(state.episode.basic.title).toContain('保存后再走');
  });

  it('没有脏值时点侧栏直接跳转，不弹确认框', async () => {
    const { router, user } = setup();
    await screen.findByTestId('input-title');
    await user.click(screen.getByTestId('nav-节目列表'));
    expect(router.state.location.pathname).toBe('/podcast/episodes');
    expect(screen.queryByTestId('guard-dialog')).not.toBeInTheDocument();
  });
});

describe('章节标签的即时提示（AC1 的界面侧）', () => {
  it('把首章改成 00:30 后，「首章非 0」当场计数为 1', async () => {
    const { user } = setup();
    await screen.findByTestId('input-title');
    await user.click(screen.getByText('章节'));

    const first = (await screen.findByTestId('chapter-time-0')).querySelector('input') as HTMLInputElement;
    await user.clear(first);
    await user.type(first, '00:30');

    const rule = screen.getByTestId('rule-FIRST_NOT_ZERO');
    expect(rule).toHaveAttribute('data-count', '1');
    expect(within(rule).getByText('1 处不合规')).toBeInTheDocument();
  });

  it('时间重复与超出时长可以同时命中', async () => {
    const { user } = setup();
    await screen.findByTestId('input-title');
    await user.click(screen.getByText('章节'));

    const row2 = (await screen.findByTestId('chapter-time-2')).querySelector('input') as HTMLInputElement;
    await user.clear(row2);
    await user.type(row2, '04:35');
    expect(screen.getByTestId('rule-DUPLICATE')).toHaveAttribute('data-count', '1');

    await user.clear(row2);
    await user.type(row2, '99:00');
    expect(screen.getByTestId('rule-EXCEED_DURATION')).toHaveAttribute('data-count', '1');
  });

  it('时间倒序：末章改成 00:10 后 NOT_ASCENDING 计数为 1', async () => {
    const { user } = setup();
    await screen.findByTestId('input-title');
    await user.click(screen.getByText('章节'));

    const last = (await screen.findByTestId('chapter-time-3')).querySelector('input') as HTMLInputElement;
    await user.clear(last);
    await user.type(last, '00:10');
    expect(screen.getByTestId('rule-NOT_ASCENDING')).toHaveAttribute('data-count', '1');
  });
});

describe('嘉宾标签：未关联授权书的行标红', () => {
  it('未关联的行 data-status=missing-auth，关联后消失', async () => {
    const { user } = setup();
    await screen.findByTestId('input-title');
    await user.click(screen.getByText('嘉宾'));

    const table = await screen.findByTestId('guest-table');
    expect(table.querySelectorAll('tr[data-status="missing-auth"]').length).toBe(1);
    expect(screen.getByTestId('guest-missing-count')).toHaveAttribute('data-count', '1');

    await user.click(screen.getByTestId('guest-link-auth'));

    expect(table.querySelectorAll('tr[data-status="missing-auth"]').length).toBe(0);
    expect(screen.getByTestId('guest-missing-count')).toHaveAttribute('data-count', '0');
  });
});
