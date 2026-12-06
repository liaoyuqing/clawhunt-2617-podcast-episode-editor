// 章节时间与秒值互转：存储层一律用整数秒，展示层用 mm:ss。
// 解析规则写死，供前端表格、mock 后端与测试共用：
// - 必须形如 mm:ss（或不限位数的分钟 + 两位秒），冒号两侧都只允许数字；
// - 秒必须在 00–59 之间；分钟不限位数；
// - 返回 null 表示格式不合法，调用方据此给出格式错误而不是业务校验错误。

export interface ParsedTime {
  ok: boolean;
  seconds: number | null;
}

export function parseTime(raw: string): ParsedTime {
  const text = String(raw ?? '').trim();
  if (text.length === 0) return { ok: false, seconds: null };
  const matched = /^(\d+):([0-5]\d)$/.exec(text);
  if (!matched) return { ok: false, seconds: null };
  const minutes = Number(matched[1]);
  const seconds = Number(matched[2]);
  return { ok: true, seconds: minutes * 60 + seconds };
}

export function formatTime(totalSeconds: number): string {
  const value = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
