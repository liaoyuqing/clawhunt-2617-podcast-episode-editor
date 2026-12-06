// 把 Playwright 录下的 WebM 转成交付要求的 mp4（H.264 + yuv420p + faststart）。
//
// 用法：npm run recording:mp4
// ffmpeg 的位置按顺序取：环境变量 FFMPEG_PATH → PATH 里的 ffmpeg。
// 没装 ffmpeg 时脚本会直接报错退出，不会静默产出半成品。
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const INPUT = path.join('docs', 'recording', 'ac3-unsaved-guard.webm');
const OUTPUT = path.join('docs', 'recording', 'ac3-unsaved-guard.mp4');
const LIMIT_BYTES = 20 * 1024 * 1024;

if (!existsSync(INPUT)) {
  console.error('找不到录屏源文件：' + INPUT + '，请先跑 npx playwright test tests/e2e/unsavedGuard.spec.ts');
  process.exit(1);
}

const args = [
  '-hide_banner',
  '-loglevel', 'error',
  '-y',
  '-i', INPUT,
  '-c:v', 'libx264',
  '-preset', 'medium',
  '-crf', '26',
  '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart',
  '-an',
  OUTPUT,
];

const result = spawnSync(FFMPEG, args, { stdio: 'inherit' });
if (result.error) {
  console.error('调用 ffmpeg 失败：' + result.error.message + '；可设置 FFMPEG_PATH 指向可执行文件。');
  process.exit(1);
}
if (result.status !== 0) {
  console.error('ffmpeg 退出码 ' + result.status);
  process.exit(result.status ?? 1);
}

const size = statSync(OUTPUT).size;
console.log('已生成 ' + OUTPUT + '，' + size + ' 字节');
if (size >= LIMIT_BYTES) {
  console.error('超过 20MB 上限，请缩短录屏或提高 CRF。');
  process.exit(1);
}
