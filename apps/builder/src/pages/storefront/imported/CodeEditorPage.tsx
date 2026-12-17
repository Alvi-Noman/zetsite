import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, Check, Code2, Copy, ExternalLink, FileCode, Monitor, MousePointer2, Settings2, Share2, Smartphone, Tablet, Trash2, Undo2 } from 'lucide-react';
import clsx from 'clsx';
import type { ImportedPageSettings, LandingPagePixels, LandingPageSchedule, LandingPageSeo } from '@zetsite/shared';
import Modal from '@/components/Modal';
import { Badge, Button, IconButton, Input, PageLoading, Select, Tabs, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { uploadFile } from '@/lib/media';
import { buildStorefrontUrl } from '@/lib/storefrontLink';
import { showToast } from '@/lib/toast';
import ColorField from '@/pages/content/fields/ColorField';
import ImageField from '@/pages/content/fields/ImageField';
import RevisionHistory from '@/pages/content/RevisionHistory';
import LandingPageAnalyticsModal from '../LandingPageAnalyticsModal';
import LandingPageSettingsPanel from '../LandingPageSettingsPanel';
import LandingPageShareModal from '../LandingPageShareModal';
import CodeInput, { copyText } from './CodeInput';
import { checkPage, pagePictures, pictureStem, setPicture, swapCssPicture, type Imported, type PagePicture } from './parse';
import PicturesPanel from './PicturesPanel';
import { frameDocument, ID, type FromFrame, type PartKind, type ToFrame } from './preview';
import type { PromptProduct } from './prompt';

// Editor for a landing page that was imported as code. The working copy is a
// parsed document in which every element carries a number (ID); the preview
// frame shows the same numbers, so a click or an edit there finds its element
// here. Edits don't reload the frame; a new page or an undo does.

const WIDTHS = { desktop: '100%', tablet: '820px', mobile: '390px' } as const;
const MAX_UNDO = 40;

const EMPTY: ImportedPageSettings = { productId: '', html: '', css: '', stylesheets: [], htmlAttrs: {}, bodyAttrs: {}, buttonColor: '', buttonTextColor: '' };

/** The fields saved with the page's code. */
interface Details {
  title: string;
  seo: LandingPageSeo;
  pixels: LandingPagePixels;
  headCode: string;
  tags: string[];
  pinned: boolean;
  schedule: LandingPageSchedule;
  unavailableRedirect: boolean;
}

interface Info {
  slug: string;
  status: string;
  sectionId: string;
  passwordProtected: boolean;
  productOutOfStock: boolean;
}

function hex(color: string): string {
  const parts = color.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  return parts ? `#${parts.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : '';
}

function openCode(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let next = 0;
  doc.body.querySelectorAll('*').forEach((el) => el.setAttribute(ID, String(next++)));
  return doc;
}

function codeOf(doc: Document): string {
  const copy = doc.body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(`[${ID}]`).forEach((el) => el.removeAttribute(ID));
  return copy.innerHTML;
}

export default function CodeEditorPage() {
  const [params] = useSearchParams();
  const id = params.get('id') ?? '';
  return <Editor key={id} id={id} />;
}

function Editor({ id }: { id: string }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const storeSlug = user?.store?.slug ?? '';
  const arrived = useLocation().state as { fixes?: string[] } | null;
  const basePath = `/landing-pages/${id}`;

  const [page, setPage] = useState<ImportedPageSettings>(EMPTY);
  const [details, setDetails] = useState<Details | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);
  const [fixes, setFixes] = useState(arrived?.fixes ?? []);
  const [device, setDevice] = useState<keyof typeof WIDTHS>('desktop');
  const [mode, setMode] = useState<'edit' | 'try'>('edit');
  const [panel, setPanel] = useState<'page' | 'settings'>('page');
  const [picked, setPicked] = useState<{ id: string; kind: PartKind } | null>(null);
  const [dialog, setDialog] = useState<'replace' | 'analytics' | 'share' | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const [publishing, setPublishing] = useState(false);
  const [frameHtml, setFrameHtml] = useState('');
  const [address, setAddress] = useState<{ value: string; error: string } | null>(null);
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);

  const doc = useRef<Document>(document.implementation.createHTMLDocument());
  const frame = useRef<HTMLIFrameElement>(null);
  const scrollY = useRef(0);
  const undo = useRef<{ html: string; css: string; of: string }[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const { data: products } = useQuery({ queryKey: ['products'], queryFn: (): Promise<PromptProduct[]> => api.get('/products').then((r) => r.data.products) });
  const product = products?.find((p) => p.handle === page.productId);
  const latest = useRef({ page, product, mode });
  latest.current = { page, product, mode };

  const tell = useCallback((message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*'), []);

  const draw = useCallback((next: ImportedPageSettings) => {
    doc.current = openCode(next.html);
    const { product: p, mode: m } = latest.current;
    const bangla = /^bn/i.test(next.htmlAttrs.lang ?? '');
    const price = p?.price ? `৳${p.price.toLocaleString(bangla ? 'bn-BD' : 'en-US')}` : '';
    const sample = { title: p?.title ?? 'Your product', price, image: p?.media?.[0]?.url ?? '', bangla };
    setFrameHtml(frameDocument(next, doc.current.body.innerHTML, sample, m === 'edit', scrollY.current));
    setPicked(null);
  }, []);

  // ------------------------------------------------------- Load and save

  const load = useCallback(async () => {
    const { data } = await api.get(`${basePath}/draft`);
    const section = data.sections?.[0];
    if (section?.type !== 'importedPage') {
      navigate(`/storefront/editor?type=landing&id=${id}`, { replace: true });
      return;
    }
    const next: ImportedPageSettings = { ...EMPTY, ...section.settings };
    setPage(next);
    setDetails({
      title: data.title ?? '',
      seo: data.seo,
      pixels: data.pixels,
      headCode: data.headCode,
      tags: data.tags,
      pinned: data.pinned,
      schedule: data.schedule,
      unavailableRedirect: data.unavailableRedirect,
    });
    setInfo({ slug: data.slug, status: data.status, sectionId: section.id, passwordProtected: data.passwordProtected, productOutOfStock: data.productOutOfStock });
    undo.current = [];
    setCanUndo(false);
    draw(next);
  }, [basePath, draw, id, navigate]);

  useEffect(() => {
    load().catch(() => setFailed(true));
  }, [load]);

  // The sample order form shows the product, which may arrive after the page or be changed.
  const drawnFor = useRef<string>();
  useEffect(() => {
    if (!details || !products) return;
    const key = `${page.productId}${product?.title}`;
    if (drawnFor.current !== key) draw({ ...page, html: codeOf(doc.current) });
    drawnFor.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details !== null, products, page.productId]);

  const unsaved = useRef<{ page: ImportedPageSettings; details: Details } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const sectionId = info?.sectionId;

  /** Resolves to false when the latest changes couldn't be saved. */
  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    const work = unsaved.current;
    if (!work) return true;
    unsaved.current = null;
    setSaveStatus('saving');
    try {
      await api.put(`${basePath}/draft`, { sections: [{ id: sectionId, type: 'importedPage', settings: work.page }], ...work.details });
      if (!unsaved.current) setSaveStatus('saved');
      return true;
    } catch {
      unsaved.current ??= work;
      setSaveStatus('error');
      return false;
    }
  }, [basePath, sectionId]);

  /** Every change goes through here: on screen now, saved a moment later. */
  function change(next: Partial<ImportedPageSettings>, nextDetails: Partial<Details> = {}) {
    if (!details) return;
    const work = { page: { ...latest.current.page, ...next }, details: { ...details, ...nextDetails } };
    latest.current.page = work.page;
    setPage(work.page);
    setDetails(work.details);
    unsaved.current = work;
    setSaveStatus('unsaved');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1200);
  }

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (unsaved.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', leaving);
    return () => {
      window.removeEventListener('beforeunload', leaving);
      void save();
    };
  }, [save]);

  // -------------------------------------------------------------- Editing

  /** Keeps the code from before a change. Typing in one place counts as one change. */
  function remember(of: string) {
    const last = undo.current[undo.current.length - 1];
    if (of && last?.of === of) return;
    undo.current = [...undo.current.slice(1 - MAX_UNDO), { html: latest.current.page.html, css: latest.current.page.css, of }];
    setCanUndo(true);
  }

  function undoLast() {
    const last = undo.current.pop();
    if (!last) return;
    setCanUndo(undo.current.length > 0);
    change({ html: last.html, css: last.css });
    draw({ ...latest.current.page, html: last.html, css: last.css });
  }

  const find = (partId: string) => doc.current.querySelector(`[${ID}="${partId}"]`);

  function onFrameMessage(m: FromFrame) {
    if (m.type === 'scroll') scrollY.current = m.y;
    else if (m.type === 'ready') {
      if (!latest.current.page.buttonColor && hex(m.background)) change({ buttonColor: hex(m.background), buttonTextColor: hex(m.color) });
      tell({ type: 'button', background: latest.current.page.buttonColor, color: latest.current.page.buttonTextColor });
    } else if (m.type === 'select') {
      setPanel('page');
      setPicked({ id: m.id, kind: m.kind });
    } else if (m.type === 'clear' || m.type === 'order') {
      setPicked(null);
      if (m.type === 'order') setPanel('page');
    } else if (m.type === 'text') {
      const el = find(m.id);
      if (!el || typeof m.html !== 'string') return;
      remember(`text ${m.id}`);
      el.innerHTML = m.html;
      change({ html: codeOf(doc.current) });
    }
  }
  const onMessage = useRef(onFrameMessage);
  onMessage.current = onFrameMessage;
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (frame.current && e.source === frame.current.contentWindow && e.data?.type) onMessage.current(e.data as FromFrame);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  const ATTRS = ['src', 'srcset', 'sizes', 'alt', 'href'];
  function editPart(partId: string, of: string, edit: (el: Element) => void) {
    const el = find(partId);
    if (!el) return;
    remember(of && `${of} ${partId}`);
    edit(el);
    tell({ type: 'set', id: partId, attrs: Object.fromEntries(ATTRS.map((name) => [name, el.getAttribute(name)])) });
    change({ html: codeOf(doc.current) });
  }

  function removePart(partId: string) {
    const el = find(partId);
    if (!el) return;
    if (el.matches('[data-zetsite-order]') || el.querySelector('[data-zetsite-order]')) {
      showToast({ message: 'The order form is inside this part, so it can’t be removed.' });
      return;
    }
    remember('');
    el.remove();
    change({ html: codeOf(doc.current) });
    draw({ ...latest.current.page });
    showToast({ message: 'Removed', onUndo: undoLast });
  }

  // ------------------------------------------------------------ Pictures

  /** Puts `url` in the working copy (or `css`, returned) in place of the picture; nothing is saved yet. */
  function putPicture(picture: PagePicture, url: string, css: string): string {
    const el = picture.id ? find(picture.id) : null;
    if (picture.where === 'img' && el) setPicture(el, url);
    else if (picture.where === 'style' && el) el.setAttribute('style', swapCssPicture(el.getAttribute('style') ?? '', picture.url, url));
    else if (picture.where === 'css') return swapCssPicture(css, picture.url, url);
    return css;
  }

  function replacePicture(picture: PagePicture, url: string) {
    if (picture.where === 'img' && picture.id) {
      editPart(picture.id, '', (el) => setPicture(el, url));
      return;
    }
    remember('');
    const css = putPicture(picture, url, latest.current.page.css);
    change({ html: codeOf(doc.current), css });
    draw(latest.current.page);
  }

  /** Files named like a missing picture go in its place; the rest fill the other gaps from the top. */
  async function addMissing(files: File[]) {
    const gaps = pagePictures(doc.current.body, latest.current.page.css, ID).filter((p) => p.missing);
    const plan: [PagePicture, File][] = [];
    const left = [...files];
    for (const gap of gaps) {
      const i = left.findIndex((f) => pictureStem(f.name) === pictureStem(gap.url));
      if (i >= 0) plan.push([gap, left.splice(i, 1)[0]]);
    }
    const byName = plan.length;
    for (const gap of gaps) {
      if (!left.length) break;
      if (!plan.some(([g]) => g === gap)) plan.push([gap, left.shift()!]);
    }
    if (!plan.length) return;

    const done: [PagePicture, string][] = [];
    let failed = 0;
    for (const [gap, file] of plan) {
      setAdding({ done: done.length + failed, total: plan.length });
      try {
        done.push([gap, (await uploadFile(file)).url]);
      } catch {
        failed += 1;
      }
    }
    setAdding(null);
    if (done.length) {
      remember('');
      let css = latest.current.page.css;
      for (const [gap, url] of done) css = putPicture(gap, url, css);
      change({ html: codeOf(doc.current), css });
      draw(latest.current.page);
    }
    const inOrder = done.length - Math.min(byName, done.length);
    const parts = [
      `${done.length} ${done.length === 1 ? 'picture' : 'pictures'} added`,
      inOrder ? `${inOrder} placed from the top, so check ${inOrder === 1 ? 'it' : 'them'}` : '',
      failed ? `${failed} couldn’t upload` : '',
      left.length ? `${left.length} more than the page needs, left out` : '',
    ].filter(Boolean);
    showToast({ message: `${parts.join('. ')}.`, tone: failed ? 'danger' : undefined, onUndo: done.length ? undoLast : undefined });
  }

  async function replaceCode(next: Imported) {
    remember('');
    scrollY.current = 0;
    change({ ...next.code, buttonColor: '', buttonTextColor: '' });
    draw(latest.current.page);
    setFixes(next.fixes);
    setDialog(null);
    showToast({ message: 'New code is in. Publish to show it to shoppers.' });
  }

  // ------------------------------------------------------------- Publish

  async function preview() {
    // Opened before the wait, or the browser blocks it as a pop-up.
    const tab = window.open('', '_blank');
    const saved = await save();
    const res = saved ? await api.get('/pages/preview-token').catch(() => null) : null;
    if (res && info && tab) tab.location.href = buildStorefrontUrl(storeSlug, `/pages/${info.slug}`, { preview: res.data.token });
    else {
      tab?.close();
      showToast({ message: 'Couldn’t open the preview. Try again.', tone: 'danger' });
    }
  }

  async function publish() {
    setPublishing(true);
    try {
      if (!(await save())) throw new Error();
      await api.post(`${basePath}/publish`);
      setInfo((i) => i && { ...i, status: 'published' });
      showToast({ message: 'Your page is live' });
    } catch {
      showToast({ message: 'Couldn’t publish. Check your connection and try again.', tone: 'danger' });
    } finally {
      setPublishing(false);
    }
  }

  async function saveAddress() {
    if (!address || !info || address.value === info.slug) return setAddress(null);
    try {
      const { data } = await api.put(`${basePath}/slug`, { slug: address.value });
      setInfo((i) => i && { ...i, slug: data.slug });
      setAddress(null);
      showToast({ message: info.status === 'published' ? 'Address changed. Update any ads that use the old link.' : 'Address changed' });
    } catch (err: any) {
      setAddress({ ...address, error: err?.response?.status === 409 ? 'Another page already uses this address.' : 'Use English letters and numbers.' });
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const checks = useMemo(() => checkPage(page, doc.current), [page.html, frameHtml]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pictures = useMemo(() => pagePictures(doc.current.body, page.css, ID), [page.html, page.css, frameHtml]);

  if (failed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-medium text-ink">We couldn’t open this page.</p>
        <Button onClick={() => navigate('/storefront/landing-pages')}>Back to landing pages</Button>
      </div>
    );
  }
  if (!details || !info) {
    return (
      <div className="p-6">
        <PageLoading />
      </div>
    );
  }

  const set = <K extends keyof Details>(key: K) => (value: Details[K] | ((now: Details[K]) => Details[K])) =>
    change({}, { [key]: typeof value === 'function' ? value(details[key]) : value } as Partial<Details>);
  const statusLabel = { saved: 'Saved', saving: 'Saving', unsaved: 'Saving', error: 'Not saved. Check your connection.' }[saveStatus];
  const part = picked ? find(picked.id) : null;
  const link = part?.closest(`a[${ID}]`) ?? null;
  const partWidth = WIDTHS[device];

  return (
    <div className="flex h-screen flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2.5">
        <IconButton aria-label="Back to landing pages" title="Back to landing pages" onClick={() => navigate('/storefront/landing-pages')}>
          <ArrowLeft size={16} />
        </IconButton>
        <Input value={details.title} onChange={(e) => change({}, { title: e.target.value })} aria-label="Page name" className="w-40 sm:w-52" />
        <Badge dot tone={info.status === 'published' ? 'success' : 'neutral'}>
          {info.status === 'published' ? 'Published' : 'Draft'}
        </Badge>
        <span role="status" className={clsx('text-xs', saveStatus === 'error' ? 'text-danger' : 'text-ink-tertiary')}>
          {statusLabel}
        </span>

        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <Tabs
            label="Preview mode"
            value={mode}
            onChange={(next) => {
              setMode(next);
              tell({ type: 'mode', edit: next === 'edit' });
            }}
            options={[
              { value: 'edit', label: 'Edit', title: 'Click text or a picture to change it' },
              { value: 'try', label: 'Try it', title: 'Use the page like a shopper' },
            ]}
          />
          <div className="hidden items-center rounded-md border border-border p-0.5 md:flex">
            {([['desktop', Monitor, 'Computer'], ['tablet', Tablet, 'Tablet'], ['mobile', Smartphone, 'Phone']] as const).map(([value, Icon, label]) => (
              <IconButton key={value} aria-label={label} title={label} aria-pressed={device === value} onClick={() => setDevice(value)} className={device === value ? 'bg-surface-selected text-ink' : ''}>
                <Icon size={15} />
              </IconButton>
            ))}
          </div>
          <IconButton aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undoLast}>
            <Undo2 size={15} />
          </IconButton>
          <RevisionHistory basePath={basePath} onRestore={() => void load()} />
          <IconButton aria-label="Visits and orders" title="Visits and orders" onClick={() => setDialog('analytics')}>
            <BarChart3 size={15} />
          </IconButton>
          <IconButton aria-label="Share" title="Share" onClick={() => setDialog('share')}>
            <Share2 size={15} />
          </IconButton>
          <Button onClick={() => void preview()}>
            <ExternalLink size={14} aria-hidden />
            Preview
          </Button>
          <Button variant="primary" disabled={publishing} onClick={() => void publish()}>
            {publishing ? 'Publishing' : 'Publish'}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[45vh] flex-1 overflow-auto bg-surface-secondary lg:min-h-0">
          <iframe
            ref={frame}
            title="Page preview"
            srcDoc={frameHtml}
            // No allow-same-origin: the page's scripts must not reach the admin.
            sandbox="allow-scripts"
            className="zs-canvas mx-auto block h-full border-0"
            style={{ width: partWidth, maxWidth: device === 'desktop' ? '100%' : undefined }}
          />
        </div>

        <aside className="flex min-h-0 w-full flex-1 flex-col border-t border-border bg-surface lg:w-[320px] lg:flex-none lg:border-l lg:border-t-0">
          <div className="border-b border-border p-3">
            <Tabs
              label="Panel"
              value={panel}
              onChange={setPanel}
              options={[
                { value: 'page', label: 'Page' },
                { value: 'settings', label: 'SEO and tracking' },
              ]}
            />
          </div>

          {panel === 'settings' ? (
            <div className="min-h-0 flex-1">
              <LandingPageSettingsPanel
                landingPageId={id}
                seo={details.seo}
                onSeoChange={set('seo')}
                pixels={details.pixels}
                onPixelsChange={set('pixels')}
                headCode={details.headCode}
                onHeadCodeChange={set('headCode')}
                tags={details.tags}
                onTagsChange={set('tags')}
                pinned={details.pinned}
                onPinnedChange={set('pinned')}
                schedule={details.schedule}
                onScheduleChange={set('schedule')}
                passwordProtected={info.passwordProtected}
                onPasswordProtectedChange={(passwordProtected) => setInfo((i) => i && { ...i, passwordProtected })}
                unavailableRedirect={details.unavailableRedirect}
                onUnavailableRedirectChange={set('unavailableRedirect')}
                checklist={[]}
                orderWarnings={[]}
                productOutOfStock={info.productOutOfStock}
              />
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
              {part && picked ? (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink">{picked.kind === 'image' ? 'Picture' : picked.kind === 'text' ? 'Text' : 'Part of the page'}</h3>
                    <Button size="sm" variant="ghost" onClick={() => tell({ type: 'deselect' })}>
                      Done
                    </Button>
                  </div>
                  <div className="space-y-3">
                    {picked.kind === 'text' ? <p className="text-sm text-ink-secondary">Type in the page to change it.</p> : null}
                    {picked.kind === 'image' ? (
                      <>
                        <ImageField
                          key={picked.id}
                          label="Picture"
                          value={part.getAttribute('src') ?? ''}
                          onChange={(url) => (url ? editPart(picked.id, '', (el) => setPicture(el, url)) : removePart(picked.id))}
                        />
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-ink-secondary">Describe it for Google and blind shoppers</span>
                          <Input value={part.getAttribute('alt') ?? ''} onChange={(e) => editPart(picked.id, 'alt', (el) => el.setAttribute('alt', e.target.value))} />
                        </label>
                      </>
                    ) : null}
                    {link ? (
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-ink-secondary">Link (#order opens the order form)</span>
                        <Input value={link.getAttribute('href') ?? ''} onChange={(e) => editPart(link.getAttribute(ID)!, 'href', (el) => el.setAttribute('href', e.target.value))} />
                      </label>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => tell({ type: 'wider' })}>
                        Select what’s around it
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => removePart(picked.id)}>
                        <Trash2 size={14} aria-hidden />
                        Remove
                      </Button>
                    </div>
                  </div>
                </section>
              ) : (
                <p className="flex items-start gap-2 text-sm text-ink-secondary">
                  <MousePointer2 size={15} className="mt-0.5 shrink-0" aria-hidden />
                  Click any text or picture on the page to change it.
                </p>
              )}

              {checks.length || fixes.length || !page.productId ? (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-ink">Checks</h3>
                  <ul className="space-y-2 text-sm">
                    {!page.productId ? <li className="text-warning">Choose a product below, or shoppers can’t order.</li> : null}
                    {checks.map((c) => (
                      <li key={c.text} className="text-warning">
                        {c.text}
                      </li>
                    ))}
                    {fixes.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-ink-secondary">
                        <Check size={15} className="mt-0.5 shrink-0 text-success" aria-hidden />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {checks.length ? (
                    <Button size="sm" className="mt-3" onClick={() => void copyText(`Please change these things in the page and give me the complete HTML file again:\n${checks.map((c) => `- ${c.ask}`).join('\n')}`, 'Copied. Paste it to the AI that made the page.')}>
                      <Copy size={14} aria-hidden />
                      Copy fixes for AI
                    </Button>
                  ) : null}
                </section>
              ) : null}

              <PicturesPanel
                pictures={pictures}
                adding={adding}
                onShow={(p) => p.id && tell({ type: 'show', id: p.id })}
                onReplace={replacePicture}
                onAddMissing={(files) => void addMissing(files)}
              />

              <section>
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold text-ink">Page address</span>
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 text-sm text-ink-tertiary">/pages/</span>
                    <Input
                      value={address?.value ?? info.slug}
                      onChange={(e) => setAddress({ value: e.target.value, error: '' })}
                      onBlur={() => void saveAddress()}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    />
                  </div>
                </label>
                {address?.error ? <p className="mt-1 text-xs text-danger">{address.error}</p> : null}
              </section>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-ink">Order form</h3>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-ink-secondary">Product</span>
                  <Select value={page.productId} onChange={(e) => change({ productId: e.target.value })} className="w-full">
                    <option value="">Choose a product</option>
                    {products?.map((p) => (
                      <option key={p.id} value={p.handle}>
                        {p.title}
                      </option>
                    ))}
                  </Select>
                </label>
                {([['buttonColor', 'Button color'], ['buttonTextColor', 'Button text color']] as const).map(([key, label]) => (
                  <ColorField
                    key={key}
                    label={label}
                    value={page[key]}
                    onChange={(value) => {
                      change({ [key]: value });
                      tell({ type: 'button', background: latest.current.page.buttonColor, color: latest.current.page.buttonTextColor });
                    }}
                  />
                ))}
              </section>

              <section>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Code2 size={15} aria-hidden />
                  Code
                </h3>
                <p className="mb-3 text-sm text-ink-secondary">For bigger changes, get new code from Claude or Gemini. The page’s link stays the same.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setDialog('replace')}>
                    <FileCode size={14} aria-hidden />
                    Replace code
                  </Button>
                  <Button size="sm" onClick={() => void copyText(wholeFile(page, details), 'Code copied')}>
                    <Copy size={14} aria-hidden />
                    Copy code
                  </Button>
                </div>
              </section>
            </div>
          )}
        </aside>
      </div>

      {dialog === 'replace' ? (
        <Modal title="Replace the code" description="Shoppers keep seeing the published page until you press Publish." size="md" onClose={() => setDialog(null)}>
          <CodeInput action="Replace code" onImport={replaceCode} />
        </Modal>
      ) : null}
      {dialog === 'analytics' ? <LandingPageAnalyticsModal landingPageId={id} onClose={() => setDialog(null)} /> : null}
      {dialog === 'share' ? (
        <LandingPageShareModal
          url={buildStorefrontUrl(storeSlug, `/pages/${info.slug}`)}
          title={details.seo.metaTitle || details.title}
          description={details.seo.metaDescription}
          ogImage={details.seo.ogImage}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}

/** The page as one HTML file again, to carry on with in the AI. Without our checkout, which the import adds back. */
function wholeFile(page: ImportedPageSettings, details: Details): string {
  const doc = document.implementation.createHTMLDocument(details.seo.metaTitle || details.title);
  const apply = (el: Element, attrs: Record<string, string>) => Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
  apply(doc.documentElement, page.htmlAttrs);
  apply(doc.body, page.bodyAttrs);
  const charset = doc.createElement('meta');
  charset.setAttribute('charset', 'utf-8');
  doc.head.prepend(charset);
  for (const [name, content] of [['viewport', 'width=device-width, initial-scale=1'], ['description', details.seo.metaDescription]]) {
    const meta = doc.createElement('meta');
    meta.name = name;
    meta.content = content;
    doc.head.append(meta);
  }
  for (const href of page.stylesheets) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.append(link);
  }
  const style = doc.createElement('style');
  style.textContent = `\n${page.css.replace(/\[data-zs-page\]>/g, 'body > ')}\n`;
  doc.head.append(style);
  doc.body.innerHTML = page.html.replace(/(["\s,])\/api\/uploads\//g, `$1${window.location.origin}/api/uploads/`);
  doc.body.querySelectorAll('[data-zetsite-checkout], [data-zetsite-order]').forEach((el) => el.remove());
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}
