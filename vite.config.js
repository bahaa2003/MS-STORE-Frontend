import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'url';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Preload only the fonts needed for first paint (Arabic is the default locale).
 * Hashed file names are only known at build time, so this reads the bundle.
 */
const preloadCriticalFonts = () => ({
  name: 'ms-preload-critical-fonts',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_html, ctx) {
      const wanted = [/cairo-arabic-wght-normal.*\.woff2$/, /cairo-latin-wght-normal.*\.woff2$/];
      return Object.keys(ctx.bundle || {})
        .filter((file) => wanted.some((pattern) => pattern.test(file)))
        .map((file) => ({
          tag: 'link',
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' },
          injectTo: 'head',
        }));
    },
  },
});

/**
 * Write .br and .gz siblings for every compressible build output so nginx
 * (brotli_static / gzip_static) can serve them with zero CPU cost.
 * Uses Node's built-in zlib: no extra dependency.
 */
const precompressAssets = () => {
  let outDir = 'dist';
  return {
    name: 'ms-precompress-assets',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const compressible = /\.(?:js|mjs|css|html|svg|json|xml|txt|webmanifest|ico)$/i;
      const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
      for (const file of walk(outDir)) {
        if (!compressible.test(file)) continue;
        const source = fs.readFileSync(file);
        if (source.length < 1024) continue;
        const brotli = zlib.brotliCompressSync(source, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length } });
        const gzip = zlib.gzipSync(source, { level: 9 });
        if (brotli.length < source.length) fs.writeFileSync(`${file}.br`, brotli);
        if (gzip.length < source.length) fs.writeFileSync(`${file}.gz`, gzip);
      }
    },
  };
};
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  if (mode === 'production' && (env.VITE_DATA_PROVIDER || 'real').toLowerCase() !== 'real') {
    throw new Error('Production builds require the real API provider. Mock financial operations are forbidden.');
  }
  return {
    plugins: [react(), tailwindcss(), preloadCriticalFonts(), precompressAssets()],
    define: {
      'process.env.VITE_API_BASE_URL': JSON.stringify(env.VITE_API_BASE_URL),
      'process.env.VITE_APP_ENV': JSON.stringify(env.VITE_APP_ENV || mode),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('react-router')) return 'router-vendor';
            if (id.includes('framer-motion')) return 'motion-vendor';
            if (id.includes('i18next')) return 'i18n-vendor';
            if (id.includes('lucide-react')) return 'icons-vendor';
            if (id.includes('zustand')) return 'state-vendor';
            if (id.includes('react') || id.includes('scheduler')) return 'react-vendor';
            return 'vendor';
          },
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      port: 5173,
    },
  };
});
