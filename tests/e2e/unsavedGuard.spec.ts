import { expect, test } from '@playwright/test';
import { mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';

// AC3：有未保存修改时切换路由弹出确认框。
//
// 录屏由 Playwright 的 recordVideo 产出（playwright.config.ts 里 video: 'on'），
// 本用例跑完后把视频从 test-results 搬到 docs/recording/ac3-unsaved-guard.webm。
// 浏览器原生录制格式是 WebM，交付要求的 mp4 由 npm run recording:mp4 转码
// （scripts/encode-recording.mjs，需要本机有 ffmpeg；仓库里已提交转码后的 mp4）。
//
// 录屏内容按验收要求走完整来回：改动 → 点侧栏路由 → 弹确认框 →
// 先「取消」留在原页（输入仍在）→ 再点路由 → 「放弃离开」才真正跳转。

const EPISODE_ID = '6f1c9d2a-3b44-4c1f-9a10-58d0c7e2b001';
const EDIT_PATH = '/podcast/episodes/' + EPISODE_ID + '/edit';
const RECORD_DIR = path.join(process.cwd(), 'docs', 'recording');
const RECORD_FILE = path.join(RECORD_DIR, 'ac3-unsaved-guard.webm');

test('有未保存修改时切换路由弹确认框：取消留在原页，确认才离开', async ({ page }) => {
  await mkdir(RECORD_DIR, { recursive: true });

  await page.goto(EDIT_PATH);
  await expect(page.getByTestId('episode-status')).toHaveText('草稿');

  // 1) 制造未保存修改：在标题后面追加一段。
  const title = page.getByTestId('input-title').locator('input');
  await title.click();
  await title.press('End');
  await page.keyboard.type('（未保存草稿）');
  await expect(page.getByTestId('dirty-flag')).toHaveAttribute('data-dirty', 'yes');
  await page.waitForTimeout(600);

  // 2) 点侧栏另一个路由，确认框出现，地址仍是编辑页。
  await page.getByTestId('nav-节目列表').click();
  await expect(page.getByTestId('guard-dialog')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(EPISODE_ID + '/edit'));
  await page.waitForTimeout(900);

  // 3) 取消：留在原页，输入还在，脏标记还亮着。
  await page.getByTestId('guard-cancel').click();
  await expect(page.getByTestId('guard-dialog')).toBeHidden();
  await expect(title).toHaveValue(/（未保存草稿）/);
  await expect(page.getByTestId('dirty-flag')).toHaveAttribute('data-dirty', 'yes');
  await page.waitForTimeout(600);

  // 4) 再来一次，这次选「放弃离开」，才真正跳转。
  await page.getByTestId('nav-节目列表').click();
  await expect(page.getByTestId('guard-dialog')).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByTestId('guard-discard').click();
  await expect(page).toHaveURL(/\/podcast\/episodes$/);
  await expect(page.getByRole('heading', { name: '节目列表' })).toBeVisible();
  await page.waitForTimeout(800);

  // 5) 收口录屏文件。
  const video = page.video();
  expect(video).not.toBeNull();
  // 必须先关掉 context，视频才真正落盘；path() 会等到写完再返回。
  await page.context().close();
  const tempPath = await video!.path();
  await rename(tempPath, RECORD_FILE);
  const info = await stat(RECORD_FILE);
  expect(info.size).toBeGreaterThan(0);
});
