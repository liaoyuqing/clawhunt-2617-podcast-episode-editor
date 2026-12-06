import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 显式绑回环 IPv4：默认只监听 ::1 时，按 127.0.0.1 探活的工具与浏览器自动化会连不上。
  server: { host: '127.0.0.1', port: 5274, strictPort: true },
  preview: { host: '127.0.0.1', port: 5274, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
  },
});
