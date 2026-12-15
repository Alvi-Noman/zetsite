import { defineConfig, loadEnv, transformWithEsbuild, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

const DEV_PORT = Number(process.env.PORT || 5174);
const HOST = '0.0.0.0';

/**
 * Inlines boot/boot.js at the top of <head> (see that file for what it does),
 * filling in the root domain, the dev store slug, and, in a build, a map of
 * theme id -> the chunk files that theme needs, so the boot script can start
 * downloading the right theme the moment the page data names it.
 */
function storefrontBoot(env: Record<string, string>): Plugin {
  const source = fs.readFileSync(path.resolve(__dirname, 'boot/boot.js'), 'utf-8');
  return {
    name: 'zetsite-storefront-boot',
    async transformIndexHtml(html, ctx) {
      const themeChunks: Record<string, string[]> = {};
      if (ctx.bundle) {
        const chunks = Object.values(ctx.bundle).filter((c) => c.type === 'chunk');
        const byName = new Map(chunks.map((c) => [c.fileName, c]));
        const entry = chunks.find((c) => c.type === 'chunk' && c.isEntry);
        const collect = (fileName: string, out: Set<string>) => {
          if (out.has(fileName) || fileName === entry?.fileName) return;
          out.add(fileName);
          const chunk = byName.get(fileName);
          if (chunk && chunk.type === 'chunk') chunk.imports.forEach((f) => collect(f, out));
        };
        for (const chunk of chunks) {
          if (chunk.type !== 'chunk' || !chunk.isDynamicEntry || !chunk.facadeModuleId) continue;
          const match = chunk.facadeModuleId.replace(/\\/g, '/').match(/\/theme-([a-z-]+)\/src\/index\.tsx?$/);
          if (!match || match[1] === 'kit') continue;
          const files = new Set<string>();
          collect(chunk.fileName, files);
          themeChunks[match[1]] = [...files].map((f) => `/${f}`);
        }
      }
      // The rendering server preloads the same files (see server/server.mjs).
      if (ctx.bundle) {
        const outDir = path.resolve(__dirname, 'dist');
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, 'theme-chunks.json'), JSON.stringify(themeChunks));
      }
      const filled = source
        .replaceAll('__ZS_ROOT_DOMAIN__', JSON.stringify(env.VITE_SITE_ROOT_DOMAIN || 'zetsite.com'))
        .replaceAll('__ZS_DEV_STORE__', JSON.stringify(env.VITE_DEV_STORE_SLUG || ''))
        .replaceAll('__ZS_THEME_CHUNKS__', JSON.stringify(themeChunks));
      const { code } = await transformWithEsbuild(filled, 'boot.js', { minify: true, target: 'es2019' });
      return [{ tag: 'script', children: code.trim(), injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig(({ mode, isSsrBuild }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), storefrontBoot(env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    // The rendering server's build: one self-contained bundle, no node_modules needed to run it.
    ...(isSsrBuild ? { build: { outDir: 'dist-ssr', target: 'node20' }, ssr: { noExternal: true as const } } : {}),
    server: {
      host: HOST,
      port: DEV_PORT,
      strictPort: true,
      cors: true,
      // Allow *.localhost tenant subdomains during local dev (e.g. acme.localhost:5174).
      allowedHosts: true,
      proxy: {
        '/api': {
          target: process.env.API_SERVICE_URL || 'http://127.0.0.1:4001',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    // `vite preview` (used to measure the production build locally) needs the same API proxy.
    preview: {
      proxy: {
        '/api': {
          target: process.env.API_SERVICE_URL || 'http://127.0.0.1:4001',
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
