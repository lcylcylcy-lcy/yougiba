import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    // GitHub Pages project site: https://lcylcylcy-lcy.github.io/yougiba/
    base: '/yougiba/',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          // Perf (batch 11): only copy src/assets files actually referenced
          // by URL (stage previews); the rest (icon sheets/portraits of
          // retired characters) added ~11MB to every deploy unused.
          const referenced = [
            'images/stage_sanctum_1798029033045.jpg',
            'images/stage_foundry_1798029032688.jpg',
          ];
          for (const rel of referenced) {
            const from = path.join(srcAssets, rel);
            if (fs.existsSync(from)) {
              const to = path.join(distAssets, rel);
              fs.mkdirSync(path.dirname(to), {recursive: true});
              fs.cpSync(from, to, {force: true});
            }
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    build: {
      rollupOptions: {
        output: {
          // 低風險分割：three/react 獨立 chunk，利於快取與首載
          manualChunks: (id: string) => {
              if (id.includes('node_modules/three')) return 'three';
              if (id.includes('node_modules/react')) return 'react';
              return undefined;
            },
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
