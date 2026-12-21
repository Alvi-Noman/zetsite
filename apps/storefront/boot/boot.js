// @ts-nocheck -- plain browser script with build-time placeholders, not part of the app bundle.
// Storefront boot script. vite.config.ts inlines it into <head> of index.html,
// so it runs while the main JavaScript bundle is still downloading.
//
// Without it, every page is a chain of round trips: HTML -> app JS -> page
// data -> theme code -> fonts -> hero image. This script starts the page data
// requests at the first byte of HTML, and as soon as the data lands it starts
// the theme code and the hero image too, so they all download in parallel
// with the app instead of after it.
//
// It also wraps window.fetch so the app picks up those responses instead of
// asking again, and identical storefront GETs made close together share one
// request. Requests that change something wait while the page is only being
// prerendered (see the speculation rules in index.html).
//
// Placeholders filled in by vite.config.ts: __ZS_ROOT_DOMAIN__,
// __ZS_DEV_STORE__, __ZS_THEME_CHUNKS__ ({ themeId: [asset urls] }, build only).
(function () {
  var W = window;
  var D = document;
  var L = location;
  if (!W.fetch || !W.Promise) return;

  var ROOT = __ZS_ROOT_DOMAIN__;
  var DEV_STORE = __ZS_DEV_STORE__;
  var THEME_CHUNKS = __ZS_THEME_CHUNKS__;
  // Must match DEFAULT_IMAGE_SIZES / externalImageSrcSet in packages/theme-kit.
  var SIZES = '(max-width: 640px) 100vw, 800px';
  var EXTERNAL_WIDTHS = [480, 828, 1200, 1600];
  var API = '/api/v1/storefront/';
  var REUSE_MS = 10000;

  var nativeFetch = W.fetch.bind(W);
  var cache = {};

  // A prerendered page may never be shown: hold back anything that writes
  // (orders, tracking, pixel events) until the shopper actually opens it.
  var activated = null;
  if (D.prerendering) {
    activated = new Promise(function (resolve) {
      D.addEventListener('prerenderingchange', function () {
        activated = null;
        resolve();
      }, { once: true });
    });
  }

  function remember(url) {
    var entry = cache[url];
    if (entry && (entry.pending || Date.now() - entry.done < REUSE_MS)) return entry.p;
    var p = nativeFetch(url, { credentials: 'omit' });
    entry = cache[url] = { p: p, pending: true, done: 0 };
    p.then(
      function (res) {
        entry.pending = false;
        entry.done = Date.now();
        if (!res.ok && res.status !== 404) delete cache[url];
      },
      function () {
        delete cache[url];
      },
    );
    return p;
  }

  function plainInit(init) {
    if (!init) return true;
    for (var k in init) {
      if (k !== 'credentials' && k !== 'method') return false;
    }
    return true;
  }

  W.fetch = function (input, init) {
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && activated) {
      return activated.then(function () {
        return nativeFetch(input, init);
      });
    }
    if (method === 'GET' && typeof input === 'string' && input.indexOf(API) === 0 && plainInit(init) && !/\/(preview|landing-preview)\//.test(input)) {
      return remember(input).then(function (res) {
        return res.clone();
      });
    }
    return nativeFetch(input, init);
  };

  function json(url) {
    return remember(url)
      .then(function (res) {
        return res.ok ? res.clone().json() : null;
      })
      .catch(function () {
        return null;
      });
  }

  function addLink(attrs) {
    var l = D.createElement('link');
    for (var k in attrs) l.setAttribute(k, attrs[k]);
    D.head.appendChild(l);
  }

  function preloadTheme(id) {
    var files = THEME_CHUNKS && THEME_CHUNKS[id];
    if (!files) return;
    for (var i = 0; i < files.length; i++) addLink({ rel: 'modulepreload', href: files[i], crossorigin: '' });
  }

  // Mirrors CoverImage.tsx in packages/theme-kit.
  function coverSizes(src) {
    var w = Number((/[?&]w=(\d+)/.exec(src) || [])[1]);
    var h = Number((/[?&]h=(\d+)/.exec(src) || [])[1]);
    return w && h >= w ? '100vw' : '(max-width: 640px) 160vw, 100vw';
  }

  // Same candidates ResponsiveImage will render, so the preloaded file is the
  // one the <img> picks.
  function preloadImage(src, sizes) {
    if (typeof src !== 'string' || !src) return;
    var attrs = { rel: 'preload', as: 'image' };
    if (/-md\.webp$/.test(src)) {
      var base = src.replace(/-md\.webp$/, '');
      attrs.type = 'image/avif';
      attrs.imagesrcset = base + '-thumb.avif 200w, ' + base + '-md.avif 800w, ' + base + '-lg.avif 1600w';
      attrs.imagesizes = sizes || SIZES;
    } else if (/^https:\/\/images\.unsplash\.com\//.test(src)) {
      try {
        var original = new URL(src).searchParams;
        var ratio = Number(original.get('h')) / Number(original.get('w'));
        attrs.imagesrcset = EXTERNAL_WIDTHS.map(function (w) {
          var u = new URL(src);
          if (ratio) u.searchParams.set('h', String(Math.round(w * ratio)));
          u.searchParams.set('w', String(w));
          u.searchParams.set('q', '75');
          u.searchParams.set('auto', 'format');
          if (!ratio) u.searchParams.set('fit', 'max');
          return u.toString() + ' ' + w + 'w';
        }).join(', ');
        attrs.imagesizes = sizes || SIZES;
      } catch (e) {
        return;
      }
    } else {
      attrs.href = src;
    }
    addLink(attrs);
  }

  function visitorId() {
    try {
      var key = 'zetsite_visitor_id';
      var id = localStorage.getItem(key);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(key, id);
      }
      return id;
    } catch (e) {
      return '';
    }
  }

  function storeSlug() {
    var q = new URLSearchParams(L.search);
    var slug = q.get('store') || DEV_STORE;
    var host = L.hostname;
    if (!slug && ROOT && host.length > ROOT.length + 1 && host.slice(-(ROOT.length + 1)) === '.' + ROOT) {
      slug = host.slice(0, -(ROOT.length + 1));
    }
    if (!slug && /\.localhost$/.test(host)) slug = host.slice(0, -'.localhost'.length);
    if (slug) return Promise.resolve(slug);
    // A merchant's own domain: the slug comes from the API (App.tsx asks the same URL).
    return json(API + 'resolve-domain?host=' + encodeURIComponent(host)).then(function (d) {
      return d && d.slug ? d.slug : null;
    });
  }

  // Server-rendered page: it's already visible but React hasn't attached yet.
  // Remember button presses and form submits made in that gap; main.tsx
  // repeats them once the page is live, so an early tap is never lost. Links
  // work natively and are left alone.
  if (W.__zsSsr) {
    var early = (W.__zsEarly = { last: null });
    early.onEvent = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (e.type === 'submit') {
        if (t.closest('[data-zs-page]')) return;
        e.preventDefault();
        early.last = { form: t };
        return;
      }
      var b = t.closest('button,[role=button]');
      // A page made as code handles its own buttons, except the store's add-to-cart (CodedStorePage).
      if (!b || t.closest('a[href]') || (t.closest('[data-zs-page]') && !b.hasAttribute('data-zs-add'))) return;
      e.preventDefault();
      early.last = { button: b };
    };
    D.addEventListener('submit', early.onEvent, true);
    D.addEventListener('click', early.onEvent, true);
    // The page data is embedded in the HTML; nothing to fetch ahead.
    return;
  }

  var boot = (W.__zsBoot = {});
  var params = new URLSearchParams(L.search);
  if (params.has('preview')) return;

  boot.ready = storeSlug().then(function (slug) {
    if (!slug) return;
    var base = API + slug + '/';
    var parts = L.pathname.split('/').filter(Boolean).map(function (p) {
      try {
        return decodeURIComponent(p);
      } catch (e) {
        return p;
      }
    });

    // Every page: store header/footer, pixel settings, popup.
    json(base + 'page/home').then(function (d) {
      if (parts.length === 0 && d) boot.page = d;
    });
    json(base + 'pixel-settings');
    try {
      if (sessionStorage.getItem('zetsite:popup-dismissed') !== '1') json(base + 'page/popup');
    } catch (e) {
      /* storage blocked */
    }

    if (parts.length === 0) {
      return json(base + 'page/home').then(function (d) {
        if (d) preloadTheme(d.themeId || 'minimal');
      });
    }

    if (parts[0] === 'pages' && parts[1]) {
      var url = base + 'landing/' + parts[1] + '?' + new URLSearchParams({ visitor: visitorId() }).toString();
      return json(url).then(function (page) {
        if (!page || !page.sections) return;
        var imported = page.sections[0] && page.sections[0].type === 'importedPage';
        if (!imported) boot.page = page;
        if (!imported) preloadTheme(page.themeId);
        var sections = page.sections.slice(0, 3);
        for (var i = 0; i < sections.length; i++) {
          var s = sections[i].settings || {};
          if (/hero/i.test(sections[i].type)) {
            if (!s.videoUrl && !s.mobileImageUrl) preloadImage(s.imageUrl, /^hero(FullBleed)?$/.test(sections[i].type) && coverSizes(s.imageUrl));
            break;
          }
        }
        for (var j = 0; j < page.sections.length; j++) {
          var t = page.sections[j];
          if ((t.type === 'lpOrder' || t.type === 'orderForm' || t.type === 'importedPage') && t.settings && t.settings.productId) {
            json(base + 'products/' + t.settings.productId);
            json(base + 'checkout-settings');
            json(base + 'shipping-settings');
            break;
          }
        }
      });
    }

    if (parts[0] === 'products' && parts[1]) {
      var theme = json(base + 'theme').then(function (d) {
        if (d) boot.page = d;
        preloadTheme((d && d.themeId) || 'minimal');
      });
      json(base + 'products');
      json(base + 'checkout-settings');
      json(base + 'shipping-settings');
      var product = json(base + 'products/' + parts[1]).then(function (d) {
        var media = d && d.product && d.product.media;
        if (media && media[0] && media[0].type !== 'video') preloadImage(media[0].url);
      });
      return Promise.all([theme, product]);
    }

    if (parts[0] === 'collections') {
      if (parts[1]) json(base + 'collections/' + parts[1]);
      return json(base + 'theme').then(function (d) {
        if (d) boot.page = d;
        preloadTheme((d && d.themeId) || 'minimal');
      });
    }

    if (parts[0] === 'cart') json(base + 'checkout-settings');
    if (parts[0] === 'checkout') {
      json(base + 'products');
      json(base + 'checkout-settings');
      json(base + 'shipping-settings');
    }
  });
})();
