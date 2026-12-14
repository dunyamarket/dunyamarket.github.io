/* =========================================================
   SHOP APP
   1) Paste your Google Apps Script web app URL below.
   2) Leave it empty to run in preview mode (sample items,
      owner password: demo, changes saved only on this phone).
   ========================================================= */
const API_URL = 'https://script.google.com/macros/s/AKfycbyBxV08qRZ2nt3SnITXbMXGJjviwIKvj2sIuF1YHRWqIduGoAgcKtHVUzFnZY1e0ROUxw/exec';

(function () {
  'use strict';
  const L = window.ShopLib;
  const esc = L.escapeHtml;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const DEMO = !API_URL;
  const MAX_PHOTOS = 10;
  const MAX_VIDEO_SECONDS = 60;

  /* ---------- storage helpers (never throw) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} },
  };

  /* ---------- state ---------- */
  const state = {
    items: [],
    settings: {},
    loaded: false,
    query: '',
    category: 'All',
    sort: 'new',
    sortTouched: false,
    price: 'any',
    hideSold: store.get('shop_hideSold', false),
    saved: store.get('shop_saved', []),
    recent: store.get('shop_recent', []),
    token: session.get('shop_token'),
    editing: null,
    editPhotos: [],
    editVideo: '',
    videoBusy: false,
    catDraft: [],
    askQuestion: 'Is it still available?',
  };

  /* =========================================================
     API
     ========================================================= */
  async function api(action, payload) {
    if (DEMO) return demoApi(action, payload || {});
    const body = JSON.stringify(Object.assign({ action }, payload || {}));
    const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
    if (!res.ok) throw new Error('network');
    return res.json();
  }

  async function loadCatalog() {
    if (DEMO) return demoApi('list', {});
    const res = await fetch(API_URL + (API_URL.includes('?') ? '&' : '?') + 't=' + Date.now(), { redirect: 'follow' });
    if (!res.ok) throw new Error('network');
    return res.json();
  }

  /* ---------- preview-mode backend (localStorage) ---------- */
  const DAY = 86400000;
  // sample photos for preview mode: simple drawn pictures, several per item so swiping can be tried
  function demoPhotos(title, hue, n) {
    const out = [];
    const labels = ['Front', 'Side', 'Close-up', 'In use', 'In the box'];
    for (let k = 0; k < n; k++) {
      const h = (hue + k * 18) % 360;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + h + ',55%,88%)"/><stop offset="1" stop-color="hsl(' + h + ',45%,72%)"/></linearGradient></defs>' +
        '<rect width="600" height="600" fill="url(#g)"/>' +
        '<rect x="' + (150 + k * 12) + '" y="' + (130 + k * 8) + '" width="' + (300 - k * 24) + '" height="' + (300 - k * 10) + '" rx="' + (40 + k * 30) + '" fill="hsl(' + h + ',40%,35%)" opacity=".85"/>' +
        '<circle cx="' + (420 - k * 40) + '" cy="' + (190 + k * 30) + '" r="' + (38 + k * 6) + '" fill="#fff" opacity=".7"/>' +
        '<text x="300" y="520" font-family="Arial,sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="hsl(' + h + ',40%,22%)">' + labels[k % labels.length] + ' (sample photo)</text></svg>';
      out.push('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    }
    return out;
  }
  function demoSeed() {
    const n = Date.now();
    const it = (id, title, price, category, description, status, days, hue, pics) =>
      ({ id, title, price, category, condition: 'New', description, photos: demoPhotos(title, hue, pics), status, created: n - days * DAY, video: '' });
    return {
      settings: {
        shopName: 'Dunya Market', tagline: 'The world in one shopping bag',
        messenger: '', phone: '', whatsapp: '', pickupArea: 'Ajax, ON',
        deliveryNote: 'Delivery is available for an extra fee. Message us your address and we will quote a price based on distance.',
        about: 'A small family shop in Ajax. Every item is checked before you pick it up.',
        categories: 'Home, Kitchen, Electronics, Beauty, Kids, Car, Outdoor, Office, Other', email: '',
      },
      items: [
        it('d1', 'Digital Air Fryer 5L, 8 presets', 45, 'Kitchen', 'Brand new in box.\n- 5 litre basket, fits a whole chicken\n- Non-stick, dishwasher safe\n- 8 one-touch presets', 'available', 1, 150, 4),
        it('d2', 'LED Strip Lights 10m with remote', 15, 'Home', '16 colours, music sync, app control. Sticky back, cut to size.', 'available', 2, 270, 3),
        it('d3', 'Magnetic car phone mount', 8, 'Car', 'Strong magnet, fits air vents. Works with all phones.', 'pending', 3, 210, 2),
        it('d4', 'Kids night light projector', 18, 'Kids', 'Stars and ocean modes, timer, USB rechargeable.', 'available', 4, 300, 3),
        it('d5', 'Wireless earbuds with charging case', 22, 'Electronics', 'Bluetooth 5.3, touch control, 24h battery with case.', 'sold', 9, 190, 2),
        it('d6', 'Electric milk frother', 10, 'Kitchen', 'Handheld, battery powered, stainless whisk.', 'available', 12, 30, 2),
        it('d7', 'Heatless hair curler set', 12, 'Beauty', 'Soft satin rod, scrunchies and clips. Curl overnight.', 'available', 15, 340, 3),
        it('d8', 'Solar garden lights, 8 pack', 28, 'Outdoor', 'Auto on at dusk, waterproof, warm white.', 'available', 20, 90, 2),
        it('d9', 'Spiral notebooks A5, 3 pack', 9, 'Office', 'Lined paper, 80 sheets each.', 'available', 5, 50, 2),
        it('d10', 'Desk lamp with USB charging port', 24, 'Home', 'Touch dimmer, 3 colour modes, eye-care light.', 'available', 6, 240, 3),
      ],
    };
  }
  function demoDb() { return store.get('shop_demo_db_v2', null) || demoSeed(); }
  function demoApi(action, p) {
    const db = demoDb();
    const authed = p.token === 'demo-token';
    const publicSettings = Object.assign({}, db.settings); delete publicSettings.email;
    switch (action) {
      case 'list': return Promise.resolve({ ok: true, items: db.items, settings: publicSettings });
      case 'login': return Promise.resolve(p.password === 'demo' ? { ok: true, token: 'demo-token' } : { ok: false, error: 'auth' });
      // preview mode keeps videos only until the page is reloaded (phones have too little storage for them)
      case 'privateSettings': return Promise.resolve(authed ? { ok: true, settings: db.settings } : { ok: false, error: 'auth' });
      case 'save': {
        if (!authed) return Promise.resolve({ ok: false, error: 'auth' });
        const it = p.item; if (!String(it.title || '').trim()) return Promise.resolve({ ok: false, error: 'title_required' });
        const idx = db.items.findIndex(x => x.id === it.id);
        const now = Date.now();
        const saved = Object.assign({}, it, { id: it.id || 'd' + now, price: L.parsePrice(it.price), photos: (it.photos || []).slice(0, MAX_PHOTOS), created: idx >= 0 ? db.items[idx].created : now, updated: now });
        if (saved.category) {
          const cats = String(db.settings.categories || '').split(',').map(c => c.trim()).filter(Boolean);
          const hit = cats.find(c => c.toLowerCase() === saved.category.toLowerCase());
          if (hit) saved.category = hit; else { cats.push(saved.category); db.settings.categories = cats.join(', '); }
        }
        if (idx >= 0) db.items[idx] = saved; else db.items.push(saved);
        if (!store.set('shop_demo_db_v2', db)) return Promise.resolve({ ok: false, error: 'storage_full' });
        return Promise.resolve({ ok: true, item: saved });
      }
      case 'delete':
        if (!authed) return Promise.resolve({ ok: false, error: 'auth' });
        db.items = db.items.filter(x => x.id !== p.id); store.set('shop_demo_db_v2', db);
        return Promise.resolve({ ok: true });
      case 'settings':
        if (!authed) return Promise.resolve({ ok: false, error: 'auth' });
        Object.assign(db.settings, p.settings); store.set('shop_demo_db_v2', db);
        return Promise.resolve({ ok: true, settings: db.settings });
      case 'message':
        if (!String(p.text || '').trim()) return Promise.resolve({ ok: false, error: 'invalid_message' });
        return Promise.resolve({ ok: true });
      default: return Promise.resolve({ ok: false, error: 'unknown_action' });
    }
  }

  /* =========================================================
     UTIL
     ========================================================= */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
      ta.remove(); return ok;
    }
  }
  const ICON = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    msgr: '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><path d="M12 2C6.4 2 2 6.1 2 11.6c0 2.9 1.2 5.4 3.2 7.1v3.3l3-1.7c1.2.3 2.5.5 3.8.5 5.6 0 10-4.1 10-9.6S17.6 2 12 2zm1 12.9-2.5-2.7-5 2.7 5.5-5.8 2.6 2.7 4.9-2.7-5.5 5.8z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c.3 2.2 2.3 4.2 4.5 4.6l1.2-1.1 1.8.9-.4 1.3c-3.6.4-7.5-3.4-7.2-7.1L10.2 7l.9 1.8z"/></svg>',
    sms: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z"/><path d="M8 10h8M8 13h5"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg>',
    cash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7 10 17l-5-5"/></svg>',
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><path d="M8 5v14l11-7z"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
  };
  function placeholder(item) {
    const ch = (String(item.title || '?').trim()[0] || '?').toUpperCase();
    return '<div class="ph" aria-hidden="true">' + esc(ch) + '</div>';
  }
  function img(src, alt, eager) {
    return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" ' + (eager ? '' : 'loading="lazy" ') + 'decoding="async" data-fallback>';
  }
  // swap broken images for a placeholder
  document.addEventListener('error', e => {
    const t = e.target;
    if (t.tagName === 'IMG' && t.hasAttribute('data-fallback')) {
      const ph = document.createElement('div'); ph.className = 'ph'; ph.textContent = (t.alt || '?')[0].toUpperCase();
      t.replaceWith(ph);
    }
  }, true);

  const byId = id => state.items.find(i => String(i.id) === String(id));
  const isSaved = id => state.saved.includes(String(id));
  function categories() {
    const fromSettings = String(state.settings.categories || '').split(',').map(s => s.trim()).filter(Boolean);
    const used = state.items.map(i => i.category).filter(Boolean);
    const all = fromSettings.concat(used.filter(c => !fromSettings.includes(c)));
    return Array.from(new Set(all));
  }
  function shopUrl(hash) { return location.origin + location.pathname + (hash || ''); }
  function messengerFor(text) { return L.messengerLink(state.settings.messenger, text); }

  /* =========================================================
     RENDER: shop
     ========================================================= */
  function applySettings() {
    const s = state.settings;
    const name = s.shopName || 'Shop';
    $('#shopName').textContent = name;
    $('#shopTagline').textContent = s.tagline || '';
    document.title = name + ' — see everything we sell';
    $('#pickupArea').textContent = (s.pickupArea || 'Ajax').replace(/,.*$/, '');
    $$('.js-area').forEach(el => { el.textContent = s.pickupArea || 'Ajax'; });
    $$('.js-delivery').forEach(el => { el.textContent = s.deliveryNote || 'Delivery is available for an extra fee. Message us your address and we will quote a price based on distance.'; });
    $('#aboutText').textContent = s.about || '';
    renderContactActions();
  }

  function cardHTML(item, opts) {
    opts = opts || {};
    const photo = L.primaryPhoto(item);
    let badge = '';
    if (item.status === 'sold') badge = '<span class="badge sold">Sold</span>';
    else if (item.status === 'pending') badge = '<span class="badge pending">Pending</span>';
    else if (L.isNew(item)) badge = '<span class="badge new">New</span>';
    const saved = isSaved(item.id);
    return '<article class="card-item' + (item.status === 'sold' ? ' is-sold' : '') + '">' +
      '<a href="#item=' + encodeURIComponent(item.id) + '" class="thumb" aria-label="' + esc(item.title + ', ' + L.formatPrice(item.price)) + '">' +
        (photo ? img(photo, item.title) : placeholder(item)) + badge + mediaCount(item) + '</a>' +
      (opts.noHeart ? '' : '<button class="heart" data-heart="' + esc(item.id) + '" aria-pressed="' + saved + '" aria-label="' + (saved ? 'Remove from saved' : 'Save item') + '">' + ICON.heart + '</button>') +
      '<a href="#item=' + encodeURIComponent(item.id) + '" class="card-body" tabindex="-1" style="color:inherit;text-decoration:none">' +
        '<span class="price-tag">' + esc(L.formatPrice(item.price)) + '</span>' +
        '<div class="card-title">' + esc(item.title) + '</div>' +
        (opts.compact ? '' : '<div class="card-meta">' + esc([item.condition, item.category].filter(Boolean).join(', ')) + '</div>') +
      '</a></article>';
  }

  function mediaCount(item) {
    const n = Array.isArray(item.photos) ? item.photos.length : 0;
    const parts = [];
    if (n > 1) parts.push('<span>' + ICON.cam + n + '</span>');
    if (item.video) parts.push('<span>' + ICON.play + 'Video</span>');
    return parts.length ? '<div class="media-count">' + parts.join('') + '</div>' : '';
  }

  function videoSlide(url) {
    if (/^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview$/.test(url))
      return '<div class="slide-video"><iframe src="' + esc(url) + '" loading="lazy" allow="autoplay; fullscreen" allowfullscreen title="Item video"></iframe></div>';
    return '<div class="slide-video"><video src="' + esc(url) + '" controls playsinline preload="metadata"></video></div>';
  }

  function skeletons(n) {
    let h = '';
    for (let i = 0; i < n; i++) h += '<div class="card-item skeleton"><div class="thumb"></div><div class="card-body"><div class="sk-line" style="width:40%"></div><div class="sk-line"></div><div class="sk-line" style="width:70%"></div></div></div>';
    return h;
  }

  function renderChips() {
    const used = new Set(state.items.map(i => i.category));
    const cats = ['All'].concat(categories().filter(c => used.has(c)));
    if (!cats.includes(state.category)) state.category = 'All';
    $('#chips').innerHTML = cats.map(c => '<button class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (c === state.category) + '">' + esc(c) + '</button>').join('');
  }

  function renderShop() {
    if (!state.loaded && !state.items.length) {
      $('#grid').innerHTML = skeletons(6);
      return;
    }
    renderChips();
    const hasQuery = L.tokens(state.query).length > 0;
    const filtering = hasQuery || state.category !== 'All' || state.price !== 'any';
    const sortOpt = $('#sortSelect option[value=best]');
    sortOpt.hidden = !hasQuery;
    let sort = state.sort;
    if (sort === 'best' && !hasQuery) sort = 'new';
    const opts = { query: state.query, category: state.category, hideSold: state.hideSold, sort: hasQuery && state.sort === 'new' && !state.sortTouched ? 'best' : sort, price: state.price };
    const list = L.filterItems(state.items, opts);
    $('#grid').innerHTML = list.map(i => cardHTML(i)).join('');
    const n = list.length;
    $('#resultsTitle').textContent = hasQuery ? n + ' result' + (n === 1 ? '' : 's') + ' for "' + state.query + '"'
      : state.category !== 'All' ? state.category : 'All items';

    const empty = $('#emptyState');
    const simWrap = $('#similarSection');
    simWrap.hidden = true;
    if (!n) {
      empty.hidden = false;
      if (!state.items.length) {
        empty.innerHTML = '<p>New items are coming soon. Message us to ask what we have.</p><button class="btn btn-primary" data-go="contact">Message us</button>';
      } else if (hasQuery) {
        // search inside the current category/price first, then everywhere
        const scope = L.filterItems(state.items, { category: state.category, price: state.price });
        let r = L.searchItems(scope, state.query);
        if (!r.results.length && (state.category !== 'All' || state.price !== 'any')) {
          const wide = L.searchItems(state.items, state.query);
          if (wide.results.length) r = { results: [], similar: wide.results.slice(0, 8), suggestion: null, fallback: false, elsewhere: true };
        }
        const ask = messengerFor('Hi! Do you have ' + state.query + '? I couldn\'t find it on your shop page.');
        empty.innerHTML =
          (r.suggestion ? '<p class="dym">Did you mean <button class="link-strong" data-suggest="' + esc(r.suggestion) + '">' + esc(r.suggestion) + '</button>?</p>' : '') +
          '<p class="muted small">We add new items often, and we may be able to get it for you.</p>' +
          (ask ? '<a class="btn btn-msgr btn-small" href="' + esc(ask) + '" target="_blank" rel="noopener">' + ICON.msgr + '<span>Ask us for "' + esc(state.query) + '"</span></a>'
               : '<button class="btn btn-ghost btn-small" data-go="contact">Ask us for it</button>');
        if (r.similar.length) {
          simWrap.hidden = false;
          $('#similarTitle').textContent = r.elsewhere ? 'Found in other categories' : r.fallback ? 'Popular right now' : 'Similar matches';
          $('#similarGrid').innerHTML = r.similar.map(i => cardHTML(i)).join('');
        }
      } else {
        empty.innerHTML = '<p>No items match these filters.</p><button class="btn btn-ghost" id="resetFilters">Show all items</button>';
      }
    } else empty.hidden = true;

    // rails only on the unfiltered home view
    const fresh = L.filterItems(state.items, { hideSold: true, sort: 'new' }).filter(i => L.isNew(i)).slice(0, 10);
    $('#newSection').hidden = filtering || fresh.length < 2;
    $('#newRail').innerHTML = fresh.map(i => cardHTML(i, { compact: true, noHeart: true })).join('');
    const picks = L.forYou(state.items, state.recent, state.saved, 10);
    $('#forYouSection').hidden = filtering || picks.length < 2;
    $('#forYouRail').innerHTML = picks.map(i => cardHTML(i, { compact: true, noHeart: true })).join('');
    const recent = state.recent.map(byId).filter(Boolean).slice(0, 10);
    $('#recentSection').hidden = filtering || !recent.length;
    $('#recentRail').innerHTML = recent.map(i => cardHTML(i, { compact: true, noHeart: true })).join('');
    $('#sortSelect').value = opts.sort === 'best' ? 'best' : state.sort;
    $('#priceSelect').value = state.price;
    $('#hideSold').checked = state.hideSold;
  }

  function renderSaved() {
    const list = state.saved.map(byId).filter(Boolean);
    $('#savedGrid').innerHTML = list.map(i => cardHTML(i)).join('');
    $('#savedEmpty').hidden = list.length > 0;
    const c = $('#savedCount'); c.hidden = !state.saved.length; c.textContent = state.saved.length;
  }

  function toggleSave(id) {
    id = String(id);
    state.saved = isSaved(id) ? state.saved.filter(x => x !== id) : [id].concat(state.saved);
    store.set('shop_saved', state.saved);
    toast(isSaved(id) ? 'Saved. Find it in the Saved tab.' : 'Removed from saved');
    $$('[data-heart="' + CSS.escape(id) + '"]').forEach(b => { b.setAttribute('aria-pressed', isSaved(id)); });
    const sb = $('#saveItemBtn'); if (sb && sb.dataset.id === id) sb.setAttribute('aria-pressed', isSaved(id));
    renderSaved();
  }

  /* =========================================================
     RENDER: item sheet
     ========================================================= */
  const QUESTIONS = ['Is it still available?', 'Can you deliver it to me?', 'When can I pick it up?', 'Is the price negotiable?'];

  function openItem(id) {
    const item = byId(id);
    if (!item) { if (state.loaded) { toast('That item is no longer listed'); go('shop', true); } return; }
    state.recent = [String(item.id)].concat(state.recent.filter(x => x !== String(item.id))).slice(0, 12);
    store.set('shop_recent', state.recent);
    state.askQuestion = item.status === 'sold' ? 'Do you have anything similar?' : QUESTIONS[0];

    const photos = Array.isArray(item.photos) ? item.photos : [];
    const statusPill = item.status === 'sold' ? '<span class="status-pill sold">Sold</span>'
      : item.status === 'pending' ? '<span class="status-pill pending">Pending pickup</span>'
      : '<span class="status-pill">Available</span>';
    const delivery = state.settings.deliveryNote || 'Delivery is available for an extra fee. Message us your address and we will quote a price based on distance.';
    const slides = photos.map((p, i) => img(p, item.title + ' photo ' + (i + 1), i === 0)).concat(item.video ? [videoSlide(item.video)] : []);
    const total = slides.length;
    const more = L.related(state.items, item, 6, state.recent.slice(1));
    const qs = item.status === 'sold' ? ['Do you have anything similar?', 'Will you get more of these?'] : QUESTIONS;

    $('#itemInner').innerHTML =
      '<div class="gallery">' +
        '<div class="gallery-track" id="galleryTrack">' +
          (total ? slides.join('') : placeholder(item)) +
        '</div>' +
        (total > 1 ? '<button class="nav prev" data-slide="-1" aria-label="Previous photo" disabled>' + ICON.left + '</button><button class="nav next" data-slide="1" aria-label="Next photo">' + ICON.right + '</button>' : '') +
        (item.video && photos.length ? '<button class="watch-chip" data-slide="video">' + ICON.play + 'Watch video</button>' : '') +
        '<button class="float-btn back" data-close aria-label="Back to all items">' + ICON.back + '</button>' +
        '<button class="float-btn share" data-share="' + esc(item.id) + '" aria-label="Share this item">' + ICON.share + '</button>' +
        (total > 1 ? '<div class="dots" id="dots">' + slides.map((_, i) => '<i class="' + (i ? '' : 'on') + '"></i>').join('') + '</div><span class="photo-count" id="photoCount">1/' + total + '</span>' : '') +
      '</div>' +
      '<div class="detail">' +
        '<div class="status-line"><span class="price-tag big">' + esc(L.formatPrice(item.price)) + '</span>' + statusPill + '</div>' +
        '<h1 id="itemTitle">' + esc(item.title) + '</h1>' +
        '<div class="muted">' + esc([item.condition, item.category].filter(Boolean).join(', ')) + '</div>' +
        (item.description ? '<p class="desc">' + esc(item.description) + '</p>' : '') +
        '<div class="facts">' +
          '<div class="fact">' + ICON.home + '<div><b>Pickup in ' + esc(state.settings.pickupArea || 'Ajax') + '</b><span>We send the exact address on Messenger.</span></div></div>' +
          '<div class="fact">' + ICON.truck + '<div><b>Delivery for an extra fee</b><span>' + esc(delivery) + '</span></div></div>' +
          '<div class="fact">' + ICON.cash + '<div><b>Cash or e-transfer</b><span>Pay when you receive the item, after you\'ve checked it. No card or online payment.</span></div></div>' +
        '</div>' +
        '<div class="ask"><h3>Ask about this item</h3><div class="ask-chips" id="askChips">' +
          qs.map((q, i) => '<button data-q="' + esc(q) + '" aria-pressed="' + (i === 0) + '">' + esc(q) + '</button>').join('') +
        '</div></div>' +
      '</div>' +
      (more.length ? '<div class="more"><h3>You may also like</h3><div class="grid">' + more.map(i => cardHTML(i)).join('') + '</div></div>' : '');

    renderBuyBar(item);
    showSheet('#itemSheet');
    $('#itemSheet').scrollTop = 0;

    const track = $('#galleryTrack');
    if (total > 1) {
      track.addEventListener('scroll', () => {
        const i = Math.round(track.scrollLeft / track.clientWidth);
        $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === i));
        const pc = $('#photoCount'); if (pc) pc.textContent = (i + 1) + '/' + total;
        const pv = $('.gallery .prev'), nx = $('.gallery .next');
        if (pv) pv.disabled = i === 0;
        if (nx) nx.disabled = i === total - 1;
        const wc = $('.watch-chip'); if (wc) wc.hidden = i === total - 1;
      }, { passive: true });
    }
    track.addEventListener('click', e => { if (e.target.tagName === 'IMG') openZoom(e.target.src); });
  }

  function slideTo(step) {
    const track = $('#galleryTrack'); if (!track) return;
    const total = track.children.length, cur = Math.round(track.scrollLeft / track.clientWidth);
    const i = step === 'video' ? total - 1 : Math.max(0, Math.min(total - 1, cur + step));
    track.scrollTo({ left: i * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function renderBuyBar(item) {
    const text = L.itemMessage(item, state.askQuestion) + '\n' + shopUrl('#item=' + encodeURIComponent(item.id));
    const href = messengerFor(text);
    const label = item.status === 'sold' ? 'Ask for something similar' : 'Message about this item';
    $('#buyBar').innerHTML =
      (href
        ? '<a class="btn btn-msgr" href="' + esc(href) + '" target="_blank" rel="noopener">' + ICON.msgr + '<span>' + label + '</span></a>'
        : '<button class="btn btn-msgr" data-contact-item="' + esc(item.id) + '">' + ICON.msgr + '<span>' + label + '</span></button>') +
      '<button class="btn btn-ghost square" id="saveItemBtn" data-heart="' + esc(item.id) + '" data-id="' + esc(item.id) + '" aria-pressed="' + isSaved(item.id) + '" aria-label="Save item">' + ICON.heart + '</button>';
  }

  function openZoom(src) {
    const z = document.createElement('div');
    z.className = 'zoom fit';
    z.innerHTML = '<button class="close" aria-label="Close photo">×</button><img src="' + esc(src) + '" alt="">';
    z.addEventListener('click', e => {
      if (e.target.closest('.close')) z.remove();
      else if (e.target.tagName === 'IMG') z.classList.toggle('fit');
    });
    document.body.appendChild(z);
  }

  async function shareItem(id) {
    const item = id ? byId(id) : null;
    const url = item ? shopUrl('#item=' + encodeURIComponent(item.id)) : shopUrl('');
    const title = item ? item.title + ' — ' + L.formatPrice(item.price) : (state.settings.shopName || 'Shop');
    const text = item ? 'Look at this on ' + (state.settings.shopName || 'this shop') : 'See everything ' + (state.settings.shopName || 'this shop') + ' sells';
    if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    if (await copyText(url)) toast('Link copied');
  }

  /* =========================================================
     CONTACT
     ========================================================= */
  function renderContactActions(item) {
    const s = state.settings;
    const text = item ? L.itemMessage(item, 'Is it still available?') : 'Hi! I have a question about your shop.';
    const parts = [];
    const m = messengerFor(text);
    if (m) parts.push('<a class="btn btn-msgr" href="' + esc(m) + '" target="_blank" rel="noopener">' + ICON.msgr + '<span>Message us on Messenger</span></a>');
    const wa = String(s.whatsapp || '').replace(/\D/g, '');
    if (wa) parts.push('<a class="btn btn-wa" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(text) + '" target="_blank" rel="noopener">' + ICON.wa + '<span>WhatsApp</span></a>');
    const ph = String(s.phone || '').replace(/[^\d+]/g, '');
    if (ph) parts.push('<a class="btn btn-ghost" href="sms:' + ph + '?&body=' + encodeURIComponent(text) + '">' + ICON.sms + '<span>Send a text message</span></a>');
    $('#contactActions').innerHTML = parts.join('');
    $('#contactActions').hidden = !parts.length;
  }

  function prepareContact(itemId) {
    const item = itemId ? byId(itemId) : null;
    const f = $('#contactForm');
    $('#aboutItemLabel').hidden = !item;
    f.itemTitle.value = item ? item.title + ' (' + L.formatPrice(item.price) + ')' : '';
    if (item && !f.text.value) f.text.value = 'Hi! Is the ' + item.title + ' still available?';
    renderContactActions(item);
  }

  async function submitContact(e) {
    e.preventDefault();
    const f = e.target, st = $('#contactStatus'), btn = f.querySelector('button[type=submit]');
    const text = f.text.value.trim();
    if (!text) { st.className = 'form-status err'; st.textContent = 'Write a message first.'; f.text.focus(); return; }
    if (!f.contact.value.trim()) { st.className = 'form-status err'; st.textContent = 'Add a phone number or email so we can reply.'; f.contact.focus(); return; }
    btn.disabled = true; st.className = 'form-status'; st.textContent = 'Sending…';
    try {
      const r = await api('message', { name: f.name.value, contact: f.contact.value, text, itemTitle: f.itemTitle.value, website: f.website.value });
      if (!r.ok) throw new Error(r.error);
      f.text.value = ''; st.className = 'form-status ok'; st.textContent = 'Message sent. We\'ll reply soon.';
    } catch (err) {
      st.className = 'form-status err'; st.textContent = 'Message not sent. Check your connection and try again, or use Messenger.';
    } finally { btn.disabled = false; }
  }

  /* =========================================================
     OWNER
     ========================================================= */
  function renderOwner() {
    const signedIn = !!state.token;
    $('#ownerLogin').hidden = signedIn;
    $('#ownerPanel').hidden = !signedIn;
    if (!signedIn) { setTimeout(() => { const p = $('#loginForm input[name=password]'); if (p) p.focus(); }, 50); return; }
    const q = $('#ownerSearch').value;
    const list = L.filterItems(state.items, { query: q, sort: 'new' });
    $('#ownerList').innerHTML = list.length ? list.map(i =>
      '<button class="owner-row" data-edit="' + esc(i.id) + '">' +
        '<div class="mini">' + (L.primaryPhoto(i) ? img(L.primaryPhoto(i), i.title) : placeholder(i)) + '</div>' +
        '<div class="info"><div class="t">' + esc(i.title) + '</div><div class="s">' + esc(L.formatPrice(i.price) + ', ' + (i.status === 'sold' ? 'Sold' : i.status === 'pending' ? 'Pending' : 'Available')) + '</div></div>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>' +
      '</button>').join('')
      : '<div class="empty"><p>' + (q ? 'No items match.' : 'No items yet. Tap "Add item" to post your first one.') + '</p></div>';
  }

  async function login(e) {
    e.preventDefault();
    const st = $('#loginStatus'), btn = e.target.querySelector('button');
    btn.disabled = true; st.className = 'form-status'; st.textContent = 'Checking…';
    try {
      const r = await api('login', { password: e.target.password.value });
      if (r.ok) { state.token = r.token; session.set('shop_token', r.token); e.target.reset(); st.textContent = ''; renderOwner(); }
      else {
        st.className = 'form-status err';
        st.textContent = r.error === 'locked' ? 'Too many wrong tries. Wait 30 minutes, then try again.'
          : r.error === 'weak_password' ? 'Your owner password is too weak. In Apps Script, set OWNER_PASSWORD to at least 12 characters with letters and numbers (see SETUP.md step 1.4).'
          : 'Wrong password. Try again.';
      }
    } catch (err) { st.className = 'form-status err'; st.textContent = 'Could not connect. Check your internet and try again.'; }
    finally { btn.disabled = false; }
  }

  function authFailed() {
    state.token = null; session.set('shop_token', null);
    hideSheets(); go('owner', true); renderOwner();
    toast('Signed out. Sign in again to keep editing.');
  }

  function openEditor(id) {
    const item = id ? byId(id) : null;
    state.editing = item ? item.id : null;
    state.editPhotos = item && Array.isArray(item.photos) ? item.photos.slice(0, MAX_PHOTOS) : [];
    state.editVideo = item && item.video ? item.video : '';
    $('#fNewCategory').hidden = true; $('#fNewCategory').value = '';
    const f = $('#editorForm');
    f.reset();
    $('#editorTitle').textContent = item ? 'Edit item' : 'Add item';
    const cats = categories();
    $('#fCategory').innerHTML = cats.map(c => '<option>' + esc(c) + '</option>').join('') + '<option value="__new">+ New category…</option>';
    if (item) {
      f.title.value = item.title || '';
      f.price.value = item.price == null ? '' : item.price;
      if (item.category && !cats.includes(item.category)) $('#fCategory').insertAdjacentHTML('beforeend', '<option>' + esc(item.category) + '</option>');
      f.category.value = item.category || cats[0] || '';
      if (item.condition) {
        if (!$$('#fCondition option').some(o => o.value === item.condition)) $('#fCondition').insertAdjacentHTML('beforeend', '<option>' + esc(item.condition) + '</option>');
        f.condition.value = item.condition;
      }
      f.description.value = item.description || '';
      const r = f.querySelector('input[name=status][value="' + (item.status || 'available') + '"]'); if (r) r.checked = true;
    }
    $('#deleteBtn').hidden = !item; delete $('#deleteBtn').dataset.armed; $('#deleteBtn').textContent = 'Delete';
    $('#editorStatus').textContent = '';
    renderPhotoList();
    renderVideoBox();
    showSheet('#editorSheet');
    $('#editorSheet').scrollTop = 0;
  }

  function renderPhotoList() {
    $('#photoList').innerHTML = state.editPhotos.map((p, i) =>
      '<div class="pthumb"><img src="' + esc(p) + '" alt="Photo ' + (i + 1) + '">' +
      (i === 0 ? '<span class="cover">Cover</span>' : '<button type="button" class="first" data-first="' + i + '">Make cover</button>') +
      '<button type="button" class="rm" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></div>').join('');
    const full = state.editPhotos.length >= MAX_PHOTOS;
    $('#photoBtns').hidden = full;
    $('#photoHint').textContent = full ? 'You have 10 photos, the most Facebook allows. Remove one to add another.'
      : state.editPhotos.length + ' of 10 photos. The first photo is the cover.';
  }

  function resizeImage(file, max, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const scale = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.round(im.naturalWidth * scale), h = Math.round(im.naturalHeight * scale);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
      im.src = url;
    });
  }

  async function addPhotos(files) {
    const room = MAX_PHOTOS - state.editPhotos.length;
    const list = Array.from(files).filter(f => /^image\//.test(f.type)).slice(0, room);
    if (files.length > room) toast('Only 10 photos per item, like Facebook');
    for (const f of list) {
      try { state.editPhotos.push(await resizeImage(f, DEMO ? 900 : 1280, DEMO ? 0.7 : 0.82)); }
      catch (e) { toast('One photo could not be read. Try a JPG or PNG.'); }
      renderPhotoList();
    }
  }

  /* ---------- video: up to 1 minute, made smaller on the phone before upload ---------- */
  const VIDEO_DIRECT_MAX = 18 * 1024 * 1024;   // smaller files upload as they are
  const VIDEO_UPLOAD_MAX = 35 * 1024 * 1024;

  function renderVideoBox(statusHtml) {
    const v = state.editVideo;
    $('#videoBox').innerHTML = statusHtml || (v
      ? (v.startsWith('https://') ? '<iframe src="' + esc(v) + '" title="Item video" allow="fullscreen"></iframe>' : '<video src="' + esc(v) + '" controls playsinline preload="metadata"></video>') +
        '<button type="button" class="rm" id="removeVideo" aria-label="Remove video">×</button>'
      : '');
    $('#videoBox').style.background = statusHtml ? 'transparent' : '';
    $('#videoAdd').hidden = !!v || state.videoBusy;
  }

  function videoDuration(url) {
    return new Promise((resolve, reject) => {
      const v = document.createElement('video');
      v.preload = 'metadata'; v.muted = true;
      v.onloadedmetadata = () => { const d = v.duration; v.removeAttribute('src'); v.load(); resolve(d); };
      v.onerror = () => reject(new Error('video'));
      v.src = url;
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }

  // re-records the video at phone-friendly quality (about 1.5 Mbps, 720p) in real time
  function shrinkVideo(url, onProgress) {
    return new Promise((resolve, reject) => {
      if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return reject(new Error('unsupported'));
      const v = document.createElement('video');
      v.src = url; v.playsInline = true; v.preload = 'auto';
      v.onerror = () => reject(new Error('video'));
      v.onloadedmetadata = async () => {
        const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * scale / 2) * 2; c.height = Math.round(v.videoHeight * scale / 2) * 2;
        const ctx = c.getContext('2d');
        const stream = c.captureStream(30);
        let audioCtx = null;
        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const src = audioCtx.createMediaElementSource(v);
          const dest = audioCtx.createMediaStreamDestination();
          src.connect(dest);           // sound goes into the recording, not the speaker
          dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
          await audioCtx.resume();
        } catch (e) { v.muted = true; }
        const types = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
        const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
        let rec;
        try { rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1500000, audioBitsPerSecond: 96000 }); }
        catch (e) { return reject(e); }
        const chunks = [];
        rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = () => {
          if (audioCtx) audioCtx.close();
          resolve(new Blob(chunks, { type: (mimeType || 'video/webm').split(';')[0] }));
        };
        let raf;
        const draw = () => {
          ctx.drawImage(v, 0, 0, c.width, c.height);
          onProgress(Math.min(1, v.currentTime / (v.duration || 1)));
          if (!v.ended) raf = requestAnimationFrame(draw);
        };
        v.onended = () => { cancelAnimationFrame(raf); ctx.drawImage(v, 0, 0, c.width, c.height); setTimeout(() => rec.stop(), 150); };
        rec.start(1000);
        try { await v.play(); } catch (e) { rec.stop(); return reject(e); }
        draw();
      };
    });
  }

  async function addVideo(file) {
    if (!file || !/^video\//.test(file.type)) { toast('Choose a video file'); return; }
    const url = URL.createObjectURL(file);
    let secs;
    try { secs = await videoDuration(url); }
    catch (e) { URL.revokeObjectURL(url); toast('This video could not be opened. Try another one.'); return; }
    if (secs > MAX_VIDEO_SECONDS + 1) {
      URL.revokeObjectURL(url);
      renderVideoBox('<p class="video-status">This video is ' + Math.round(secs) + ' seconds long. Videos can be up to 1 minute. Trim it in your phone\'s gallery, then add it again.</p>');
      $('#videoAdd').hidden = false;
      return;
    }
    if (DEMO) { state.editVideo = url; renderVideoBox(); toast('In preview mode the video is kept until you reload the page'); return; }
    state.videoBusy = true;
    try {
      let blob = file;
      if (file.size > (window.__VIDEO_DIRECT_MAX != null ? window.__VIDEO_DIRECT_MAX : VIDEO_DIRECT_MAX)) {
        renderVideoBox('<p class="video-status">Making the video smaller for fast loading. Keep this screen open…</p><div class="progress"><i id="videoProg"></i></div>');
        try {
          blob = await shrinkVideo(url, p => { const b = $('#videoProg'); if (b) b.style.width = Math.round(p * 100) + '%'; });
        } catch (e) { blob = file; }
      }
      if (blob.size > VIDEO_UPLOAD_MAX) throw new Error('too_big');
      state.editVideo = await blobToDataUrl(blob);
      renderVideoBox();
    } catch (e) {
      state.editVideo = '';
      renderVideoBox('<p class="video-status">This video is too large to upload. Try a shorter clip, or record at 720p in your camera settings.</p>');
      $('#videoAdd').hidden = false;
    } finally {
      state.videoBusy = false;
      URL.revokeObjectURL(url);
      if (state.editVideo) renderVideoBox();
    }
  }

  function editorData() {
    const f = $('#editorForm');
    return {
      id: state.editing || undefined,
      title: f.title.value.trim(),
      price: f.price.value.trim(),
      category: f.category.value === '__new' ? f.querySelector('#fNewCategory').value.trim() : f.category.value,
      condition: f.condition.value,
      description: f.description.value.trim(),
      status: (f.querySelector('input[name=status]:checked') || {}).value || 'available',
      photos: state.editPhotos,
      video: state.editVideo,
    };
  }

  async function saveItem(e) {
    e.preventDefault();
    const st = $('#editorStatus'), btn = $('#saveBtn');
    const data = editorData();
    if (!data.title) { st.className = 'form-status err'; st.textContent = 'Add a title first.'; $('#fTitle').focus(); return; }
    if ($('#fCategory').value === '__new' && !data.category) { st.className = 'form-status err'; st.textContent = 'Type the new category name.'; $('#fNewCategory').focus(); return; }
    if (state.videoBusy) { st.className = 'form-status err'; st.textContent = 'Wait for the video to finish getting ready.'; return; }
    if (data.price && L.parsePrice(data.price) === null) { st.className = 'form-status err'; st.textContent = 'Price must be a number, like 25 or 24.99.'; $('#fPrice').focus(); return; }
    btn.disabled = true; st.className = 'form-status';
    st.textContent = (data.video || '').startsWith('data:') ? 'Uploading video and photos. This can take a minute…'
      : data.photos.some(p => p.startsWith('data:')) ? 'Uploading photos and saving…' : 'Saving…';
    try {
      const r = await api('save', { token: state.token, item: data });
      if (!r.ok) {
        if (r.error === 'auth') return authFailed();
        throw new Error(r.error === 'storage_full' ? 'Preview storage is full. Use fewer photos in preview mode.' : 'Could not save (' + r.error + ').');
      }
      const idx = state.items.findIndex(i => i.id === r.item.id);
      if (idx >= 0) state.items[idx] = r.item; else state.items.push(r.item);
      if (DEMO && (state.editVideo || '').startsWith('blob:')) r.item.video = state.editVideo;
      const cats = String(state.settings.categories || '').split(',').map(c => c.trim()).filter(Boolean);
      if (r.item.category && !cats.some(c => c.toLowerCase() === r.item.category.toLowerCase())) {
        cats.push(r.item.category); state.settings.categories = cats.join(', ');
      }
      cacheCatalog(); hideSheets(); renderAll(); renderOwner();
      toast(idx >= 0 ? 'Item updated' : 'Item added to your shop');
    } catch (err) {
      st.className = 'form-status err'; st.textContent = err.message && !/fetch|network/i.test(err.message) ? err.message : 'Could not connect. Check your internet and try again.';
    } finally { btn.disabled = false; }
  }

  async function deleteItem() {
    const item = byId(state.editing);
    const btn = $('#deleteBtn');
    if (!item) return;
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1'; btn.textContent = 'Tap again to delete';
      $('#editorStatus').className = 'form-status err';
      $('#editorStatus').textContent = 'Deleting cannot be undone. Tip: mark it Sold instead to keep it visible.';
      clearTimeout(btn._t); btn._t = setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Delete'; $('#editorStatus').textContent = ''; }, 4000);
      return;
    }
    delete btn.dataset.armed; btn.textContent = 'Delete';
    try {
      const r = await api('delete', { token: state.token, id: item.id });
      if (!r.ok) { if (r.error === 'auth') return authFailed(); throw new Error(); }
      state.items = state.items.filter(i => i.id !== item.id);
      cacheCatalog(); hideSheets(); renderAll(); renderOwner(); toast('Item deleted');
    } catch (e) { $('#editorStatus').className = 'form-status err'; $('#editorStatus').textContent = 'Could not delete. Try again.'; }
  }

  async function openSettings() {
    const f = $('#settingsForm');
    const fill = s => Object.keys(s).forEach(k => { if (f.elements[k]) f.elements[k].value = s[k] == null ? '' : s[k]; });
    const fillAll = s => { fill(s); state.catDraft = String(f.categories.value || '').split(',').map(c => c.trim()).filter(Boolean); renderCatList(); };
    fillAll(state.settings);
    $('#settingsStatus').textContent = '';
    showSheet('#settingsSheet');
    try { const r = await api('privateSettings', { token: state.token }); if (r.ok) fillAll(r.settings); else if (r.error === 'auth') authFailed(); } catch (e) {}
  }

  function renderCatList() {
    $('#catList').innerHTML = state.catDraft.length
      ? state.catDraft.map((c, i) => '<span class="cat-pill">' + esc(c) + '<button type="button" data-rmcat="' + i + '" aria-label="Remove ' + esc(c) + '">×</button></span>').join('')
      : '<span class="muted small">No categories yet.</span>';
    $('#settingsForm').categories.value = state.catDraft.join(', ');
  }
  function addCatFromInput() {
    const inp = $('#catNew'), v = inp.value.trim().replace(/,/g, ' ');
    if (!v) return;
    if (state.catDraft.some(c => c.toLowerCase() === v.toLowerCase())) { toast('That category already exists'); return; }
    state.catDraft.push(v); inp.value = ''; renderCatList(); inp.focus();
  }

  async function saveSettings(e) {
    e.preventDefault();
    const f = e.target, st = $('#settingsStatus');
    const s = {};
    if ($('#catNew').value.trim()) addCatFromInput();
    f.categories.value = state.catDraft.join(', ');
    Array.from(f.elements).forEach(el => { if (el.name) s[el.name] = el.value.trim(); });
    s.messenger = L.cleanUsername(s.messenger);
    st.className = 'form-status'; st.textContent = 'Saving…';
    try {
      const r = await api('settings', { token: state.token, settings: s });
      if (!r.ok) { if (r.error === 'auth') return authFailed(); throw new Error(); }
      state.settings = Object.assign({}, r.settings); delete state.settings.email;
      cacheCatalog(); applySettings(); renderAll();
      st.className = 'form-status ok'; st.textContent = 'Settings saved.';
    } catch (err) { st.className = 'form-status err'; st.textContent = 'Could not save. Try again.'; }
  }

  /* =========================================================
     NAVIGATION
     ========================================================= */
  function showSheet(sel) {
    $$('.sheet').forEach(s => { s.hidden = s !== $(sel); });
    document.body.classList.add('locked', 'sheet-open');
  }
  function hideSheets() {
    $$('.sheet').forEach(s => { s.hidden = true; });
    document.body.classList.remove('locked', 'sheet-open');
  }

  let lastView = 'shop';
  function go(view, replace) {
    const hash = view === 'shop' ? '' : '#' + view;
    if (replace) history.replaceState(null, '', location.pathname + location.search + hash);
    else if (location.hash !== hash) location.hash = hash;
    route();
  }

  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    const [key, val] = h.split('=');
    if (key === 'item') { if (state.items.length || state.loaded) openItem(val); return; }
    hideSheets();
    const view = ['saved', 'contact', 'owner'].includes(key) ? key : 'shop';
    $$('.view').forEach(v => { v.hidden = v.id !== 'view' + view[0].toUpperCase() + view.slice(1); });
    $('.top').hidden = view !== 'shop';
    $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.go === view));
    if (view === 'shop') renderShop();
    if (view === 'saved') renderSaved();
    if (view === 'contact') prepareContact(val);
    if (view === 'owner') renderOwner();
    if (view !== lastView) window.scrollTo(0, 0);
    lastView = view;
  }

  function closeItem() {
    if (window.__navigatedInApp) { window.__navigatedInApp = false; history.back(); }
    else go(lastView, true);
  }

  /* =========================================================
     DATA
     ========================================================= */
  function cacheCatalog() { store.set('shop_cache', { items: state.items, settings: state.settings }); }

  function renderAll() { renderShop(); renderSaved(); }

  async function refresh() {
    try {
      const r = await loadCatalog();
      if (!r || !r.ok) throw new Error();
      state.items = r.items || []; state.settings = r.settings || {}; state.loaded = true;
      state.saved = state.saved.filter(id => byId(id)); store.set('shop_saved', state.saved);
      cacheCatalog(); applySettings(); renderAll();
      if (location.hash.startsWith('#item=')) route();
    } catch (e) {
      state.loaded = true;
      if (!state.items.length) {
        $('#grid').innerHTML = '';
        const empty = $('#emptyState'); empty.hidden = false;
        empty.innerHTML = '<p>Items could not load. Check your internet connection.</p><button class="btn btn-primary" id="retryLoad">Try again</button>';
      } else toast('Showing saved copy. Check your connection.');
    }
  }

  /* =========================================================
     EVENTS
     ========================================================= */
  let searchTimer;
  $('#searchInput').addEventListener('input', e => {
    clearTimeout(searchTimer);
    $('#clearSearch').hidden = !e.target.value;
    searchTimer = setTimeout(() => { state.query = e.target.value.trim(); if (!state.query) state.sortTouched = false; renderShop(); }, 150);
  });
  $('#searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#clearSearch').addEventListener('click', () => { $('#searchInput').value = ''; state.query = ''; $('#clearSearch').hidden = true; renderShop(); $('#searchInput').focus(); });
  $('#sortSelect').addEventListener('change', e => { state.sort = e.target.value; state.sortTouched = true; renderShop(); });
  $('#priceSelect').addEventListener('change', e => { state.price = e.target.value; renderShop(); });
  $('#hideSold').addEventListener('change', e => { state.hideSold = e.target.checked; store.set('shop_hideSold', state.hideSold); renderShop(); });
  $('#ownerSearch').addEventListener('input', renderOwner);
  $('#contactForm').addEventListener('submit', submitContact);
  $('#loginForm').addEventListener('submit', login);
  $('#editorForm').addEventListener('submit', saveItem);
  $('#settingsForm').addEventListener('submit', saveSettings);
  $('#deleteBtn').addEventListener('click', deleteItem);
  $('#addItemBtn').addEventListener('click', () => openEditor(null));
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#logoutBtn').addEventListener('click', () => { state.token = null; session.set('shop_token', null); renderOwner(); toast('Signed out'); });
  $('#ownerLink').addEventListener('click', () => go('owner'));
  $('#shareShopBtn').addEventListener('click', () => shareItem(null));
  $('#photoInput').addEventListener('change', e => { addPhotos(e.target.files); e.target.value = ''; });
  $('#cameraInput').addEventListener('change', e => { addPhotos(e.target.files); e.target.value = ''; });
  $('#videoInput').addEventListener('change', e => { addVideo(e.target.files[0]); e.target.value = ''; });
  $('#fCategory').addEventListener('change', e => {
    const isNew = e.target.value === '__new';
    $('#fNewCategory').hidden = !isNew;
    if (isNew) $('#fNewCategory').focus();
  });
  $('#catAddBtn').addEventListener('click', addCatFromInput);
  $('#catNew').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCatFromInput(); } });
  $('#copyAllBtn').addEventListener('click', async () => {
    const d = editorData();
    const txt = [d.title, d.price ? L.formatPrice(L.parsePrice(d.price)) : '', '', d.description].join('\n').trim();
    toast(await copyText(txt) ? 'Copied. Paste it into Facebook.' : 'Copy failed. Select the text and copy it.');
  });

  document.addEventListener('click', async e => {
    const t = e.target;
    const heart = t.closest('[data-heart]');
    if (heart) { e.preventDefault(); toggleSave(heart.dataset.heart); return; }
    const chip = t.closest('[data-cat]');
    if (chip) { state.category = chip.dataset.cat; renderShop(); window.scrollTo({ top: 0 }); return; }
    const goBtn = t.closest('[data-go]');
    if (goBtn) { go(goBtn.dataset.go); return; }
    if (t.closest('#resetFilters')) { state.query = ''; state.category = 'All'; state.price = 'any'; $('#searchInput').value = ''; $('#clearSearch').hidden = true; renderShop(); return; }
    const sug = t.closest('[data-suggest]');
    if (sug) { $('#searchInput').value = sug.dataset.suggest; state.query = sug.dataset.suggest; renderShop(); return; }
    if (t.closest('#retryLoad')) { $('#emptyState').hidden = true; state.loaded = false; renderShop(); refresh(); return; }
    const close = t.closest('[data-close]');
    if (close) {
      if (close.closest('#itemSheet')) closeItem();
      else { hideSheets(); }
      return;
    }
    const share = t.closest('[data-share]');
    if (share) { shareItem(share.dataset.share); return; }
    const q = t.closest('[data-q]');
    if (q) {
      state.askQuestion = q.dataset.q;
      $$('#askChips button').forEach(b => b.setAttribute('aria-pressed', b === q));
      const id = (location.hash.match(/item=([^&]+)/) || [])[1];
      const item = id && byId(decodeURIComponent(id));
      if (item) renderBuyBar(item);
      return;
    }
    const ci = t.closest('[data-contact-item]');
    if (ci) { $('#contactForm').text.value = ''; go('contact=' + ci.dataset.contactItem); const f = $('#contactForm'); f.text.value = L.itemMessage(byId(ci.dataset.contactItem), state.askQuestion); return; }
    const ed = t.closest('[data-edit]');
    if (ed) { openEditor(ed.dataset.edit); return; }
    const sl = t.closest('[data-slide]');
    if (sl) { slideTo(sl.dataset.slide === 'video' ? 'video' : Number(sl.dataset.slide)); return; }
    if (t.closest('#removeVideo')) { state.editVideo = ''; renderVideoBox(); return; }
    const rc = t.closest('[data-rmcat]');
    if (rc) { state.catDraft.splice(Number(rc.dataset.rmcat), 1); renderCatList(); return; }
    const rm = t.closest('[data-rm]');
    if (rm) { state.editPhotos.splice(Number(rm.dataset.rm), 1); renderPhotoList(); return; }
    const first = t.closest('[data-first]');
    if (first) { const i = Number(first.dataset.first); state.editPhotos.unshift(state.editPhotos.splice(i, 1)[0]); renderPhotoList(); return; }
    const cp = t.closest('[data-copy]');
    if (cp) {
      const el = document.getElementById(cp.dataset.copy);
      let v = el.value.trim();
      if (el.id === 'fPrice' && L.parsePrice(v) !== null) v = String(L.parsePrice(v));
      if (!v) { toast('Nothing to copy yet'); return; }
      if (await copyText(v)) { cp.textContent = 'Copied'; cp.classList.add('done'); setTimeout(() => { cp.textContent = 'Copy'; cp.classList.remove('done'); }, 1500); }
      return;
    }
    // in-app links to items: remember we navigated inside the app so Back works
    if (t.closest('a[href^="#item="]')) window.__navigatedInApp = true;
  });

  document.addEventListener('keydown', e => {
    if (!$('#itemSheet').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      slideTo(e.key === 'ArrowLeft' ? -1 : 1); return;
    }
    if (e.key === 'Escape') {
      const z = $('.zoom'); if (z) { z.remove(); return; }
      if (!$('#itemSheet').hidden) closeItem();
      else hideSheets();
    }
  });
  window.addEventListener('hashchange', route);

  window.__shopTest = { shrinkVideo: shrinkVideo };

  /* ---------- start ---------- */
  if (DEMO) $('#demoBanner').hidden = false;
  const cached = store.get('shop_cache', null);
  if (cached && !DEMO) { state.items = cached.items || []; state.settings = cached.settings || {}; }
  applySettings(); renderAll(); route();
  refresh();
})();
