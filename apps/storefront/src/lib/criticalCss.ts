// Picks the rules a page actually uses out of the app stylesheet, so they can
// be inlined in its HTML and the first paint doesn't wait for a download.
// Tailwind makes this easy: nearly every rule is named by the classes it
// needs, so a rule matters only if the page contains all of them.
import postcss, { type AtRule, type Container, type Rule } from 'postcss';

interface CompiledRule {
  css: string;
  /** One entry per selector in the rule: the classes it needs. */
  needs: string[][];
}
interface CompiledGroup {
  open: string;
  children: Compiled[];
}
type Compiled = CompiledRule | CompiledGroup;

let sheet: Compiled[] = [];

function classesIn(selector: string): string[] {
  // Classes inside :not(...) must NOT be present, so they're not requirements.
  const positive = selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');
  return [...positive.matchAll(/\.((?:\\.|[\w-]|[^\x00-\x7f])+)/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
}

function compile(container: Container): Compiled[] {
  const out: Compiled[] = [];
  container.each((node) => {
    if (node.type === 'rule') {
      const rule = node as Rule;
      out.push({ css: rule.toString(), needs: rule.selectors.map(classesIn) });
    } else if (node.type === 'atrule') {
      const at = node as AtRule;
      if (at.name === 'media' || at.name === 'supports') out.push({ open: `@${at.name} ${at.params}`, children: compile(at) });
      // Fonts come with the full sheet, so they don't compete with the main image.
      else if (at.name !== 'font-face') out.push({ css: at.toString(), needs: [[]] });
    }
  });
  return out;
}

export function loadStylesheet(css: string): void {
  sheet = compile(postcss.parse(css));
}

function pick(nodes: Compiled[], has: Set<string>): string {
  let out = '';
  for (const node of nodes) {
    if ('open' in node) {
      const inner = pick(node.children, has);
      if (inner) out += `${node.open}{${inner}}`;
    } else if (node.needs.some((classes) => classes.every((c) => has.has(c)))) out += node.css;
  }
  return out;
}

/** `html` must be React output: attributes double-quoted and entity-escaped. */
export function criticalCss(html: string): string {
  const has = new Set<string>();
  // The shell's <body> classes aren't part of the rendered page.
  for (const c of ['min-h-screen', 'bg-white', 'text-neutral-900']) has.add(c);
  for (const [, value] of html.matchAll(/\sclass="([^"]*)"/g)) {
    for (const c of value.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').split(/\s+/)) has.add(c);
  }
  return pick(sheet, has).replace(/<\//g, '<\\/');
}
