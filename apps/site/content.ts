// Repeated parts of the page, filled into index.html at build time.

interface Theme {
  id: string;
  name: string;
  blurb: string;
}

/** The theme library, in the order the page shows it. Keep in step with ThemesPage.tsx in the admin. */
export const THEMES: Theme[] = [
  { id: 'bold', name: 'Bold', blurb: 'Streetwear posters: huge headlines, scrolling tickers, hard shadows.' },
  { id: 'editorial', name: 'Editorial', blurb: 'A luxury magazine: full-width photos and large serif headlines.' },
  { id: 'minimal', name: 'Minimal', blurb: 'Quiet and airy, with a split-screen opening. Made for fashion.' },
  { id: 'funnel', name: 'Funnel', blurb: 'A dark tech launch with an order form right on the page.' },
  { id: 'ad-funnel', name: 'Ad Funnel', blurb: 'Pastel and playful: rounded photos, stickers and tilted cards.' },
  { id: 'gym', name: 'Gym', blurb: 'An athletic club: class timetable, memberships and coaches.' },
  { id: 'conversion-pro', name: 'Conversion Pro', blurb: 'Beauty and care: reviews, checklists and a buy bar that stays put.' },
  { id: 'advertorial', name: 'Advertorial', blurb: 'A news front page that tells your product’s story.' },
  { id: 'classic', name: 'Classic', blurb: 'The familiar shop layout, ready for any kind of catalogue.' },
];

const LANDING = [
  ['lb-atelier', 'ps-clinic', 'lb-street', 'ps-punchy'],
  ['ps-sunny', 'lb-noir', 'ps-fixkit', 'lb-riviera'],
  ['lb-campaign', 'ps-performance', 'lb-softform', 'ps-realstory'],
];

const img = (file: string, alt: string, width: number, height: number, cls: string, eager = false) =>
  `<img src="/src/img/${file}.avif" alt="${alt}" width="${width}" height="${height}" class="${cls}" decoding="async"${eager ? '' : ' loading="lazy"'}>`;

export const blocks: Record<string, () => string> = {
  windows: () =>
    THEMES.map((t, i) => `<li class="window">${img(`phone-${t.id}`, '', 440, 952, 'window-photo', i < 5)}</li>`).join(''),

  themeTabs: () =>
    THEMES.map(
      (t, i) =>
        `<li><button type="button" data-theme="${t.id}" aria-pressed="${i === 0}" class="theme-tab"><span class="theme-name">${t.name}</span><span class="theme-blurb">${t.blurb}</span></button></li>`,
    ).join(''),

  themeStage: () =>
    THEMES.map(
      (t, i) => `<figure data-stage="${t.id}"${i ? ' hidden' : ''}>
        ${img(`theme-${t.id}`, `A demo store in the ${t.name} theme on a computer`, 1200, 750, 'theme-desk')}
        ${img(`phone-${t.id}`, `The same store on a phone`, 440, 952, 'theme-phone')}
      </figure>`,
    ).join(''),

  landing: () =>
    LANDING.map(
      (col, i) => `<div class="landing-col landing-col-${i + 1}">${col.map((id) => img(`lp-${id}`, '', 360, 1200, 'landing-photo')).join('')}</div>`,
    ).join(''),
};
