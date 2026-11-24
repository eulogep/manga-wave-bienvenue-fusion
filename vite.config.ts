import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { componentTagger } from 'lovable-tagger';

const mangaDexUserAgent =
  'MangaWave/0.1 (development contact: github.com/eulogep/manga-wave-bienvenue-fusion)';

function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('/recharts/') || id.includes('/d3-')) return 'vendor-charts';
  if (id.includes('/@supabase/')) return 'vendor-supabase';
  if (id.includes('/@radix-ui/')) return 'vendor-radix';
  if (id.includes('/@tanstack/')) return 'vendor-query';
  if (id.includes('/lucide-react/')) return 'vendor-icons';
  if (id.includes('/react-router') || id.includes('/react-dom/') || id.includes('/react/')) {
    return 'vendor-react';
  }
  return undefined;
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  build: {
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  server: {
    host: '::',
    port: 8080,
    proxy: {
      // Scraper backend (Node.js + Playwright)
      '/api/extract': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      // MangaDex API direct proxies
      '/mangadex-api': {
        target: 'https://api.mangadex.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/mangadex-api/, ''),
        headers: { 'User-Agent': mangaDexUserAgent },
      },
      '/api/mangadex': {
        target: 'https://api.mangadex.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/api\/mangadex/, ''),
        headers: { 'User-Agent': mangaDexUserAgent },
      },
      '/mangadex-covers': {
        target: 'https://uploads.mangadex.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/mangadex-covers\/cover/, '/covers'),
        headers: { 'User-Agent': mangaDexUserAgent },
      },
    },
  },
  plugins: [react(), mode === 'development' && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
}));
