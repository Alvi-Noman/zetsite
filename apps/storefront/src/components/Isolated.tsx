import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// An imported landing page (ImportedPage.tsx) has its own styles for things
// like `button` and `input`, and ours would restyle its headings and lists.
// So on those pages the store's stylesheet is switched off for the document,
// and our own parts (the order form, pop-ups) live in shadow roots, where that
// stylesheet applies and the page's doesn't.

const FLAG = 'data-zs-imported';
const APP_STYLES = 'link[rel="stylesheet"][href*="/assets/"], style[data-vite-dev-id]';

/** Switches the store's stylesheet off for this document, and returns how to switch it back on. */
export function leaveStylesToPage(): () => void {
  document.documentElement.setAttribute(FLAG, '');
  const links = [...document.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(APP_STYLES)];
  const before = links.map((l) => l.media);
  links.forEach((l) => (l.media = 'not all'));
  return () => {
    document.documentElement.removeAttribute(FLAG);
    links.forEach((l, i) => (l.media = before[i] === 'not all' ? 'all' : before[i]));
  };
}

const isOn = () => typeof document !== 'undefined' && document.documentElement.hasAttribute(FLAG);

/** Whether an imported page has switched the store's stylesheet off. It can happen after we render. */
function useStylesLeftToPage(): boolean {
  const [on, setOn] = useState(isOn);
  useEffect(() => {
    setOn(isOn());
    const watch = new MutationObserver(() => setOn(isOn()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: [FLAG] });
    return () => watch.disconnect();
  }, []);
  return on;
}

/** Text and box basics, since nothing is inherited from the page except its font. */
const BASE = `.zs-in{all:initial;display:block;font-family:inherit;font-size:16px;line-height:1.5;color:#171717;-webkit-text-size-adjust:100%}`;

/** Renders `children` inside `host`, styled only by the store's stylesheet. */
export function InShadow({ host, css = '', children }: { host: Element; css?: string; children: ReactNode }) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const [styled, setStyled] = useState(false);
  // Our sizes are in rem, which follow the page's own <html> font size.
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    let cancelled = false;
    const waiting = shadow.querySelector('[data-app]')
      ? []
      : [...document.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(APP_STYLES)].map((original) => {
          const copy = original.cloneNode(true) as HTMLLinkElement | HTMLStyleElement;
          copy.removeAttribute('media');
          copy.removeAttribute('onload');
          copy.setAttribute('data-app', '');
          const ready =
            copy instanceof HTMLLinkElement
              ? new Promise<void>((resolve) => {
                  copy.onload = copy.onerror = () => resolve();
                })
              : Promise.resolve();
          shadow.prepend(copy);
          return ready;
        });
    setZoom(16 / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16));
    setRoot(shadow);
    void Promise.all(waiting).then(() => !cancelled && setStyled(true));
    return () => {
      cancelled = true;
    };
  }, [host]);

  if (!root) return null;
  return createPortal(
    <>
      <style>{BASE + css}</style>
      <div className="zs-in" style={{ visibility: styled ? undefined : 'hidden', ...(Math.abs(zoom - 1) > 0.01 ? { zoom } : {}) }}>
        {children}
      </div>
    </>,
    root,
  );
}

/** Wraps something of ours that can appear on any page; does nothing except on an imported one. */
export function Isolated({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const on = useStylesLeftToPage();
  if (!on) return <>{children}</>;
  return <div ref={setHost}>{host ? <InShadow host={host}>{children}</InShadow> : null}</div>;
}
