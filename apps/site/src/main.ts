import '@fontsource-variable/geist';
import '@zetsite/design-system/archivo-speed.css';
import './styles.css';
import { createSpeedTrack, watchOpenTime } from '@zetsite/design-system/speed-track';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---- Hero: how fast this page really opened -------------------------------
{
  const parts = { band: $('#hero'), canvas: $<HTMLCanvasElement>('#track'), lane: $('#lane'), digits: $('#open-digits'), number: $('#open-number') };
  let track = createSpeedTrack({ ...parts, open: null });
  watchOpenTime((open) => {
    track.destroy();
    $('#opened').classList.remove('invisible');
    track = createSpeedTrack({ ...parts, open });
  });
  $('#replay').addEventListener('click', () => track.replay());
}

// ---- The race: real page sizes over a chosen connection ---------------------
{
  /** Middle of our nine themes' home pages on a phone, demo photos included (358 to 637 KB). */
  const OURS_KB = 406;
  const size = $<HTMLInputElement>('#size');
  const lanes = {
    ours: { bar: $('#ours-bar'), time: $('#ours-time') },
    theirs: { bar: $('#theirs-bar'), time: $('#theirs-time') },
  };
  let frame = 0;

  const seconds = (kb: number) => {
    const mbps = Number(document.querySelector<HTMLInputElement>('input[name=net]:checked')!.value);
    return (kb * 1024 * 8) / (mbps * 1e6);
  };
  const draw = (at: number) => {
    const times = { ours: seconds(OURS_KB), theirs: seconds(Number(size.value)) };
    const longest = Math.max(times.ours, times.theirs);
    for (const key of ['ours', 'theirs'] as const) {
      const t = Math.min(at, times[key]);
      lanes[key].bar.style.setProperty('--done', String(t / times[key]));
      lanes[key].bar.style.setProperty('--long', String(times[key] / longest));
      lanes[key].time.textContent = t.toFixed(t < 10 ? 2 : 1);
    }
    return at >= longest;
  };
  const finish = () => {
    cancelAnimationFrame(frame);
    draw(Infinity);
    const mb = Number(size.value) / 1024;
    $('#size-out').textContent = mb.toFixed(1);
    size.setAttribute('aria-valuetext', `${mb.toFixed(1)} megabytes`);
    size.style.setProperty('--at', String((Number(size.value) - Number(size.min)) / (Number(size.max) - Number(size.min))));
  };
  const race = () => {
    if (still.matches) return finish();
    cancelAnimationFrame(frame);
    let start = 0;
    const run = (now: number) => {
      start ||= now;
      if (!draw((now - start) / 1000)) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
  };

  size.addEventListener('input', finish);
  document.querySelectorAll('input[name=net]').forEach((el) => el.addEventListener('change', race));
  $('#race').addEventListener('click', race);
  finish();
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      race();
    },
    { threshold: 0.6 },
  );
  seen.observe($('#lanes'));
}

// ---- Themes -----------------------------------------------------------------
{
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-theme]')];
  const stages = [...document.querySelectorAll<HTMLElement>('[data-stage]')];
  const show = (id: string) => {
    tabs.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.theme === id)));
    stages.forEach((stage) => (stage.hidden = stage.dataset.stage !== id));
  };
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => show(tab.dataset.theme!));
    tab.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show(tab.dataset.theme!));
  });
  // Fetch the other pictures as the section comes near, so switching is instant.
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      stages.forEach((stage) => stage.querySelectorAll('img').forEach((image) => (image.loading = 'eager')));
    },
    { rootMargin: '600px' },
  );
  near.observe($('#themes'));
}

// ---- Try an order: nothing leaves the page ----------------------------------
{
  const PRICE = 1850;
  const form = $<HTMLFormElement>('#order');
  const list = $('#orders');
  const money = (n: number) => `৳${n.toLocaleString('en-US')}`;
  let quantity = 1;
  let number = 1042;

  const total = () => PRICE * quantity + Number(new FormData(form).get('area'));
  const refresh = () => {
    $('#qty').textContent = String(quantity);
    $('#total').textContent = money(total());
    $<HTMLButtonElement>('#less').disabled = quantity === 1;
  };
  $('#less').addEventListener('click', () => {
    quantity = Math.max(1, quantity - 1);
    refresh();
  });
  $('#more').addEventListener('click', () => {
    quantity = Math.min(9, quantity + 1);
    refresh();
  });
  form.addEventListener('change', refresh);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const row = $<HTMLTemplateElement>('#order-row').content.firstElementChild!.cloneNode(true) as HTMLElement;
    const set = (name: string, text: string) => (row.querySelector(`[data-${name}]`)!.textContent = text);
    set('name', String(new FormData(form).get('name')).trim() || 'A customer');
    set('detail', `#${number++} · Knit top × ${quantity} · just now`);
    set('total', money(total()));
    const status = row.querySelector<HTMLElement>('[data-status]')!;
    const button = row.querySelector('button')!;
    button.addEventListener('click', () => {
      const confirmed = button.textContent === 'Confirm';
      button.textContent = confirmed ? 'Undo' : 'Confirm';
      button.classList.toggle('order-undo', confirmed);
      status.textContent = confirmed ? 'Confirmed' : 'New';
    });
    $('#no-orders')?.remove();
    list.prepend(row);
    while (list.children.length > 4) list.lastElementChild!.remove();
    $('#order-said').textContent = 'Order placed. It is in the order list.';
    if (window.innerWidth < 1024) list.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  });
  refresh();
}

// ---- The close: what this page weighed ---------------------------------------
{
  const weight = $('#weight');
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    seen.disconnect();
    const files = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')] as PerformanceResourceTiming[];
    const sizes = new Map(files.map((file) => [file.name, file.encodedBodySize]));
    // On a return visit the browser may not report every file; then say nothing rather than too little.
    const shown = [...document.images].filter((image) => image.complete && image.currentSrc);
    if (!shown.every((image) => sizes.get(image.currentSrc))) return;
    const kb = [...sizes.values()].reduce((sum, size) => sum + size, 0) / 1024;
    weight.textContent = `You’ve just scrolled a whole website. All of it, pictures included, came to ${Math.round(kb).toLocaleString('en-US')} KB.`;
  });
  seen.observe(weight);
}
