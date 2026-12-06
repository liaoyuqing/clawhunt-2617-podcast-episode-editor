// 封面上传前置校验：宽高比必须严格 1:1（容差 0），短边不得小于 1400px。
// 不合规时直接拦截，既不发请求也不生成预览。

export interface CoverCheckResult {
  ok: boolean;
  reason: 'ratio' | 'size' | null;
  message: string;
}

export const COVER_MIN_SIDE = 1400;

export function checkCover(width: number, height: number): CoverCheckResult {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, reason: 'size', message: '无法读取封面尺寸，请换一张图片' };
  }
  if (width !== height) {
    return { ok: false, reason: 'ratio', message: `封面必须是 1:1 正方形，当前为 ${width}×${height}` };
  }
  if (width < COVER_MIN_SIDE) {
    return { ok: false, reason: 'size', message: `封面短边需不小于 ${COVER_MIN_SIDE}px，当前为 ${width}px` };
  }
  return { ok: true, reason: null, message: `${width}×${height}，符合 1:1 且不小于 ${COVER_MIN_SIDE}px` };
}
