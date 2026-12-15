import { defineConfig, type Plugin } from 'vite';
import { blocks } from './content';

/** Fills <!-- block:name --> in index.html from content.ts, before Vite looks for images. */
function contentBlocks(): Plugin {
  return {
    name: 'site-content-blocks',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(/<!-- block:(\w+) -->/g, (_, name: string) => {
          if (!(name in blocks)) throw new Error(`Unknown content block: ${name}`);
          return blocks[name]();
        }),
    },
  };
}

/**
 * Puts the CSS and JavaScript inside the page, so it can be shown after a
 * single request, and starts the two fonts early. Also drops the design
 * tokens the page never uses.
 */
function singleRequest(): Plugin {
  return {
    name: 'site-single-request',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('index.html is missing from the build');
      let html = String(page.source);
      for (const [file, item] of Object.entries(bundle)) {
        const tagFor = (pattern: string) => new RegExp(pattern.replace('FILE', file.replace(/[.]/g, '\\.')));
        if (item.type === 'asset' && file.endsWith('.css')) {
          const tag = tagFor('<link[^>]*href="/FILE"[^>]*>');
          if (!tag.test(html)) continue;
          html = html.replace(tag, () => `<style>${dropUnusedTokens(String(item.source))}</style>`);
          delete bundle[file];
        } else if (item.type === 'chunk' && item.isEntry) {
          html = html.replace(tagFor('<script[^>]*src="/FILE"[^>]*></script>'), '');
          html = html.replace('</body>', () => `<script type="module">${item.code.trim().replaceAll('</script', '<\\/script')}</script></body>`);
          delete bundle[file];
        }
      }
      const fonts = Object.keys(bundle).filter((f) => /geist-latin-wght|archivo-speed/.test(f));
      const preload = fonts.map((f) => `<link rel="preload" href="/${f}" as="font" crossorigin>`).join('');
      page.source = html.replace('<style>', () => `${preload}<style>`);
    },
  };
}

function dropUnusedTokens(css: string): string {
  for (;;) {
    const next = css.replace(/(--[\w-]+):[^;{}]*(;|(?=\}))/g, (rule, name: string) => (css.includes(`var(${name})`) || css.includes(`var(${name},`) || KEPT.has(name) ? rule : ''));
    if (next === css) return css.replace(/@keyframes p-[\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '');
    css = next;
  }
}
/** Read by speed-track.ts through getComputedStyle. */
const KEPT = new Set(['--accent-rgb', '--warning-rgb', '--spark-rgb', '--surface-selected', '--chart-muted', '--ink']);

export default defineConfig(({ command }) => {
  // Where signup and login live. Filled into index.html as %VITE_ADMIN_URL%.
  process.env.VITE_ADMIN_URL ??= command === 'serve' ? 'http://127.0.0.1:3100' : 'https://admin.zetsite.com';
  return {
    plugins: [contentBlocks(), singleRequest()],
    build: { assetsInlineLimit: 0, modulePreload: false },
    server: { host: '127.0.0.1', port: Number(process.env.PORT || 3300), strictPort: true },
  };
});
