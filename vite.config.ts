import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg'],
      manifest: {
        name: 'GrowthLog — 기초학력·두드림학교 성장 리포트 빌더',
        short_name: 'GrowthLog',
        description:
          'Strict Zero-PII 기초학력 보충지도·두드림학교 주간 기록 누적 및 성장 리포트/학부모 성장 편지(.hwpx) 빌더',
        theme_color: '#0F766E',
        background_color: '#F6F8F6',
        display: 'standalone',
        start_url: './',
        scope: './',
        lang: 'ko',
        icons: [
          {
            src: './pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          icons: ['lucide-react'],
          genai: ['@google/genai'],
          export: ['jszip', 'zod', 'idb'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/__tests__/**/*.test.ts'],
  },
});
