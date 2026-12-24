import { defineConfig } from 'vite';

export default defineConfig({
  // 상대 경로로 빌드해 어떤 하위 경로에 올려도 실행되게 한다.
  base: './',
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  // Phaser 자체가 1MB를 넘으므로 경고 기준만 올린다.
  build: { chunkSizeWarningLimit: 1600 },
});
