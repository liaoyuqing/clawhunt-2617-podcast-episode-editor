import '@testing-library/jest-dom/vitest';

// jsdom 不实现 matchMedia 与 ResizeObserver，TDesign 的部分组件在挂载时会读取它们。
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Request 的 signal 兼容层。
//
// 测试环境里 AbortController/AbortSignal 由 jsdom 提供，而全局 Request 是 Node undici 的实现。
// @remix-run/router 每次导航都会 new Request(url, { signal })，undici 做 instanceof 校验后直接抛
// TypeError: RequestInit: Expected signal ("AbortSignal {}") to be an instance of AbortSignal，
// 导航 Promise 被 reject，表现为「点侧栏不跳转」。
// 本应用没有 loader/action（路由切换不发数据请求），所以直接剥掉 signal 即可，
// 不伪造一个假的 AbortSignal 去骗过 undici 的校验。
const NativeRequest = globalThis.Request;

class SignalTolerantRequest extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    if (init && 'signal' in init) {
      const next: RequestInit = { ...init };
      delete next.signal;
      super(input, next);
      return;
    }
    super(input, init);
  }
}

globalThis.Request = SignalTolerantRequest as unknown as typeof Request;
