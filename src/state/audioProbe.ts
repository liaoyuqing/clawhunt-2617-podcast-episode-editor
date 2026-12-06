// 试听播放位置的单一来源。
//
// 播放器常驻在页面顶部（不在标签内部），因此切到「章节」标签后仍能读到
// 当前播放位置，实现「在此处插入章节」。这里只存一个秒值 + 订阅，
// 标签组件只读，不直接持有 <audio> 元素。

type Listener = (seconds: number) => void;

let currentSeconds = 0;
const listeners = new Set<Listener>();

export function setPlayhead(seconds: number): void {
  currentSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  listeners.forEach((listener) => listener(currentSeconds));
}

export function getPlayhead(): number {
  return currentSeconds;
}

export function subscribePlayhead(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
