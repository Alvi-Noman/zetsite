/**
 * Makes Tailwind's responsive variants (sm:, md:, lg:, max-md: ...) inside
 * the editor canvas respond to the *device frame's* width instead of the
 * browser window. The phone preview is only a 390px-wide div in a wide
 * window, so viewport media queries kept applying desktop layouts there.
 *
 * Every width-only `@media` rule is split in two:
 *  - the original, limited to elements outside `.zs-canvas`;
 *  - an `@container zs-page` copy limited to elements inside it (the frame
 *    is the zs-page container — see ZS_PAGE_CONTAINER_STYLE).
 * Both scopes use :where(), so selector specificity is unchanged.
 */
const WIDTH_ONLY = /^\s*\(\s*(min|max)-width\s*:\s*[\d.]+(px|rem|em)\s*\)(\s*and\s*\(\s*(min|max)-width\s*:\s*[\d.]+(px|rem|em)\s*\))*\s*$/i;

function scopeSelector(selector, scope) {
  return selector
    .split(',')
    .map((part) => {
      const s = part.trim();
      // A pseudo-element must stay last, so insert the scope before it.
      const i = s.indexOf('::');
      return i === -1 ? `${s}${scope}` : `${s.slice(0, i)}${scope}${s.slice(i)}`;
    })
    .join(', ');
}

/** @type {import('postcss').PluginCreator} */
const plugin = () => ({
  postcssPlugin: 'canvas-breakpoints',
  OnceExit(root, { AtRule }) {
    const done = new WeakSet();
    root.walkAtRules('media', (media) => {
      if (done.has(media) || !WIDTH_ONLY.test(media.params)) return;
      const container = new AtRule({ name: 'container', params: `zs-page ${media.params}` });
      done.add(media);
      const copy = media.clone();
      copy.walkRules((rule) => {
        if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
        rule.selector = scopeSelector(rule.selector, ':where(.zs-canvas *)');
      });
      container.append(copy.nodes);
      media.walkRules((rule) => {
        if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
        rule.selector = scopeSelector(rule.selector, ':not(:where(.zs-canvas *))');
      });
      media.after(container);
    });
  },
});
plugin.postcss = true;
export default plugin;
