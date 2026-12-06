import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

// AC2：published 状态下标题输入框只读。
//
// 这个用例同时承担两件事：
//   1. 断言标题框真的带 readonly（不是靠样式看起来像只读）；
//   2. 把四个标签各截一张图存到 docs/screenshots/，作为验收留档。
// 只读截图是「基本信息」那张；其余三张证明 published 下这三块整体不可编辑。

const EPISODE_ID = '6f1c9d2a-3b44-4c1f-9a10-58d0c7e2b001';
const EDIT_URL = '/podcast/episodes/' + EPISODE_ID + '/edit?demoState=published';
const SHOT_DIR = path.join(process.cwd(), 'docs', 'screenshots');

test.describe('AC2 published 只读', () => {
  test.beforeAll(async () => {
    await mkdir(SHOT_DIR, { recursive: true });
  });

  test('标题输入框只读，四个标签各自留档截图', async ({ page }) => {
    await page.goto(EDIT_URL);
    await expect(page.getByTestId('episode-status')).toHaveText('已发布');
    await expect(page.getByTestId('readonly-banner')).toBeVisible();

    const title = page.getByTestId('input-title').locator('input');
    await expect(title).toHaveAttribute('readonly', '');

    const before = await title.inputValue();
    await title.click();
    await title.press('End');
    await page.keyboard.type('这段不该写进去');
    await expect(title).toHaveValue(before);

    await page.screenshot({ path: path.join(SHOT_DIR, 'ac2-published-basic-readonly.png'), fullPage: true });

    for (const [label, file] of [
      ['音频', 'ac2-published-audio.png'],
      ['章节', 'ac2-published-chapters.png'],
      ['嘉宾', 'ac2-published-guests.png'],
    ] as Array<[string, string]>) {
      await page.getByText(label, { exact: true }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOT_DIR, file), fullPage: true });
    }
  });

  test('published 下节目介绍仍可编辑（白名单对照）', async ({ page }) => {
    await page.goto(EDIT_URL);
    const intro = page.getByTestId('input-intro');
    await expect(intro).not.toHaveAttribute('readonly', '');
    await intro.click();
    await intro.press('End');
    await page.keyboard.type('（补充一段）');
    await expect(intro).toHaveValue(/（补充一段）/);
  });
});
test('AC1 界面侧留档：四类章节错误同时点亮', async ({ page }) => {
  await page.goto('/podcast/episodes/' + EPISODE_ID + '/edit');
  await expect(page.getByTestId('episode-status')).toHaveText('草稿');
  await page.getByText('章节', { exact: true }).click();
  await expect(page.getByTestId('chapter-table')).toBeVisible();

  // 一次把四类错误同时造出来，截图才有说服力：
  //   首章 00:30            → 首章非 0
  //   行 2 挪到 21:50       → 与行 4 的 21:50 撞车（时间重复）
  //   行 3 改成 04:35       → 落在 21:50 之后（时间倒序）
  //   新加一行填 99:00      → 超出 31:16 的音频时长
  await page.getByTestId('chapter-add').click();
  await page.getByTestId('chapter-time-0').locator('input').fill('00:30');
  await page.getByTestId('chapter-time-1').locator('input').fill('21:50');
  await page.getByTestId('chapter-time-2').locator('input').fill('04:35');
  await page.getByTestId('chapter-time-4').locator('input').fill('99:00');
  await expect(page.getByTestId('rule-FIRST_NOT_ZERO')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('rule-DUPLICATE')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('rule-NOT_ASCENDING')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('rule-EXCEED_DURATION')).toHaveAttribute('data-count', '1');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOT_DIR, 'ac1-chapters-live-errors.png'), fullPage: true });
});
