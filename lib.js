/* Shop helpers — pure functions shared by the page and the tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShopLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 86400000;

  function parsePrice(input) {
    if (typeof input === 'number') return isFinite(input) ? input : null;
    if (input == null) return null;
    const s = String(input).replace(/[$,\s]/g, '');
    if (s === '') return null;
    const n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  function formatPrice(n) {
    if (n === null || n === undefined || n === '') return 'Ask';
    n = Number(n);
    if (!isFinite(n)) return 'Ask';
    if (n === 0) return 'Free';
    return '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  }


  /* ---------- search engine ---------- */
  const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'with', 'for', 'of', 'in', 'on', 'to', 'by', 'x', 'pcs', 'pc', 'pack', 'set', 'new', 'is', 'it', 'my', 'your']);
  const SYNONYM_GROUPS = [
    'pen pencil marker crayon highlighter notebook journal paper stationery notepad sketchbook',
    'phone mobile cellphone cell iphone samsung smartphone android',
    'charger cable usb adapter powerbank plug cord',
    'earbud earphone headphone headset airpod speaker bluetooth wireless',
    'light lamp led bulb lighting lantern nightlight',
    'kid child children baby toddler toy boy girl',
    'kitchen cook cooking pan pot utensil fryer blender frother kettle',
    'car vehicle auto truck',
    'makeup beauty cosmetic hair skin nail curler',
    'clothes clothing shirt dress jacket shoe sock fashion',
    'tv television monitor screen',
    'storage organizer box container basket shelf rack',
    'clean cleaning mop vacuum brush duster',
    'garden outdoor plant solar yard patio',
    'bag backpack purse handbag wallet',
    'watch clock smartwatch',
    'bed pillow blanket sheet bedding',
    'bottle cup mug tumbler flask',
    'tool drill screwdriver hammer wrench',
    'game gaming controller console',
  ];

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function tokens(text) {
    return String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/).filter(Boolean).map(stem).filter(w => !STOP.has(w));
  }
  const SYN = {};
  SYNONYM_GROUPS.forEach(function (g, gi) { g.split(' ').map(stem).forEach(function (w) { (SYN[w] = SYN[w] || []).push(gi); }); });
  function groupsOf(w) { return SYN[w] || []; }

  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function fuzzyLimit(q) { return q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0; }

  // how well one query word matches one item word: 3 exact, 2 start of word, 1.5 typo, 0 none
  function wordMatch(q, w) {
    if (q === w) return 3;
    if (q.length >= 2 && w.indexOf(q) === 0 && q.length / w.length >= 0.6) return 2;
    if (w.length >= 4 && q.indexOf(w) === 0 && w.length / q.length >= 0.75) return 2;
    const lim = fuzzyLimit(q);
    if (lim && editDistance(q, w, lim) <= lim) return 1.5;
    return 0;
  }

  function itemFields(item) {
    return {
      title: tokens(item.title),
      other: tokens([item.description, item.category, item.condition].join(' ')),
    };
  }

  // score an item against query words. strict = every word found; loose = related-word score
  function scoreItem(item, qs) {
    const f = itemFields(item);
    let strict = 0, all = true, loose = 0;
    qs.forEach(function (q) {
      let best = 0;
      f.title.forEach(function (w) { best = Math.max(best, wordMatch(q, w) * 3); });
      f.other.forEach(function (w) { best = Math.max(best, wordMatch(q, w)); });
      if (!best) all = false;
      strict += best;
      const gq = groupsOf(q);
      if (gq.length) {
        let rel = 0;
        f.title.forEach(function (w) { if (groupsOf(w).some(g => gq.indexOf(g) >= 0)) rel = Math.max(rel, 2); });
        f.other.forEach(function (w) { if (groupsOf(w).some(g => gq.indexOf(g) >= 0)) rel = Math.max(rel, 1); });
        loose += rel;
      }
      loose += best ? 1 : 0;
    });
    return { strict: all ? strict : 0, loose: loose };
  }

  function vocabulary(items) {
    const v = {};
    (items || []).forEach(function (i) {
      tokens([i.title, i.description, i.category].join(' ')).forEach(function (w) { if (w.length >= 3) v[w] = (v[w] || 0) + 1; });
    });
    return v;
  }

  function newest(a, b) { return (Number(b.created) || 0) - (Number(a.created) || 0); }

  // returns { results, similar, suggestion, fallback }
  function searchItems(items, query, limit) {
    limit = limit || 8;
    const qs = tokens(query);
    items = items || [];
    if (!qs.length) return { results: items.slice(), similar: [], suggestion: null, fallback: false };
    const scored = items.map(function (i) { return { i: i, s: scoreItem(i, qs) }; });
    const results = scored.filter(x => x.s.strict > 0)
      .sort((a, b) => b.s.strict - a.s.strict || newest(a.i, b.i)).map(x => x.i);
    let similar = [], suggestion = null, fallback = false;
    if (!results.length) {
      similar = scored.filter(x => x.s.loose > 0 && x.i.status !== 'sold')
        .sort((a, b) => b.s.loose - a.s.loose || newest(a.i, b.i)).map(x => x.i).slice(0, limit);
      const vocab = vocabulary(items);
      let changed = false;
      const fixed = qs.map(function (q) {
        const lim = fuzzyLimit(q) + (q.length >= 6 ? 1 : 0);
        if (vocab[q] || q.length < 4) return q;
        let best = null, bestD = lim + 1;
        Object.keys(vocab).forEach(function (w) {
          const d = editDistance(q, w, lim);
          if (d < bestD || (d === bestD && best && vocab[w] > vocab[best])) { bestD = d; best = w; }
        });
        if (best && bestD <= lim) { changed = true; return best; }
        return q;
      });
      if (changed && fixed.join(' ') !== qs.join(' ')) suggestion = fixed.join(' ');
      if (!similar.length) {
        fallback = true;
        similar = items.filter(i => i.status !== 'sold').slice().sort(newest).slice(0, limit);
      }
    }
    return { results: results, similar: similar, suggestion: suggestion, fallback: fallback };
  }

  const PRICE_RANGES = {
    u10: [0, 10], '10-25': [10, 25], '25-50': [25, 50], '50+': [50, Infinity],
  };

  function priceKey(i) {
    const p = parsePrice(i.price);
    return p === null ? Infinity : p;
  }

  function filterItems(items, opts) {
    opts = opts || {};
    let out = (items || []).filter(function (i) {
      if (opts.category && opts.category !== 'All' && i.category !== opts.category) return false;
      if (opts.hideSold && i.status === 'sold') return false;
      const r = PRICE_RANGES[opts.price];
      if (r) { const p = parsePrice(i.price); if (p === null || p < r[0] || p >= r[1]) return false; }
      return true;
    });
    const hasQuery = tokens(opts.query).length > 0;
    if (hasQuery) out = searchItems(out, opts.query).results; // already best-match order
    const sort = opts.sort || (hasQuery ? 'best' : 'new');
    if (sort === 'best' && hasQuery) return out;
    out = out.slice().sort(function (a, b) {
      if (sort === 'priceAsc') return priceKey(a) - priceKey(b);
      if (sort === 'priceDesc') {
        const pa = parsePrice(a.price), pb = parsePrice(b.price);
        return (pb === null ? -1 : pb) - (pa === null ? -1 : pa);
      }
      const sa = a.status === 'sold' ? 1 : 0, sb = b.status === 'sold' ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return newest(a, b);
    });
    return out;
  }

  function isNew(item, now) {
    now = now || Date.now();
    const c = Number(item && item.created);
    return !!c && now - c < 7 * DAY;
  }

  function primaryPhoto(item) {
    return item && Array.isArray(item.photos) && item.photos.length ? item.photos[0] : null;
  }

  function cleanUsername(u) {
    return String(u || '').trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^(www\.)?(m\.me|facebook\.com|fb\.com|messenger\.com\/t)\//i, '')
      .replace(/[/?#].*$/, '')
      .replace(/^@/, '');
  }

  function messengerLink(username, text) {
    const u = cleanUsername(username);
    if (!u) return null;
    return 'https://m.me/' + encodeURIComponent(u) + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function itemMessage(item, question) {
    let m = 'Hi! I saw "' + item.title + '" (' + formatPrice(parsePrice(item.price)) + ') on your shop page.';
    if (question) m += ' ' + question;
    return m;
  }

  function overlap(a, b) {
    let n = 0; const set = {}; b.forEach(w => { set[w] = 1; });
    a.forEach(w => { if (set[w]) n++; });
    return n;
  }
  function groupOverlap(a, b) {
    const gb = {}; b.forEach(w => groupsOf(w).forEach(g => { gb[g] = 1; }));
    let n = 0; const seen = {};
    a.forEach(w => groupsOf(w).forEach(g => { if (gb[g] && !seen[g]) { seen[g] = 1; n++; } }));
    return n;
  }
  function priceCloseness(a, b) {
    const pa = parsePrice(a.price), pb = parsePrice(b.price);
    if (pa === null || pb === null) return 0;
    const hi = Math.max(pa, pb, 1);
    return 1 - Math.min(1, Math.abs(pa - pb) / hi);
  }

  // "You may also like": shared words, related words, same category, similar price, newness
  function related(items, item, n, history) {
    n = n || 4;
    const base = tokens([item.title, item.description].join(' '));
    const viewed = {}; (history || []).forEach(id => { viewed[String(id)] = 1; });
    return (items || []).filter(i => i.id !== item.id && i.status !== 'sold').map(function (i) {
      const t = tokens([i.title, i.description].join(' '));
      let s = Math.min(overlap(base, t), 3) * 2.5 + Math.min(groupOverlap(base, t), 2) * 2;
      if (i.category && i.category === item.category) s += 3;
      s += priceCloseness(i, item) * 1.5;
      if (isNew(i)) s += 0.5;
      if (i.status === 'pending') s -= 1;
      if (viewed[String(i.id)]) s -= 0.75;
      return { i: i, s: s };
    }).sort((a, b) => b.s - a.s || newest(a.i, b.i)).slice(0, n).map(x => x.i);
  }

  // "Picked for you": based on what this buyer looked at and saved
  function forYou(items, historyIds, savedIds, n) {
    n = n || 8;
    const byId = {}; (items || []).forEach(i => { byId[String(i.id)] = i; });
    const seen = (historyIds || []).map(String), saved = (savedIds || []).map(String);
    const liked = seen.slice(0, 8).concat(saved).map(id => byId[id]).filter(Boolean);
    if (!liked.length) return [];
    const catW = {}; let words = [];
    liked.forEach(function (i, k) {
      const w = saved.indexOf(String(i.id)) >= 0 ? 2 : (k < 3 ? 1.5 : 1);
      catW[i.category] = (catW[i.category] || 0) + w;
      words = words.concat(tokens([i.title, i.description].join(' ')));
    });
    const skip = {}; seen.concat(saved).forEach(id => { skip[id] = 1; });
    return (items || []).filter(i => !skip[String(i.id)] && i.status !== 'sold').map(function (i) {
      const t = tokens([i.title, i.description].join(' '));
      const s = (catW[i.category] || 0) * 2 + Math.min(overlap(words, t), 3) * 1.5 + Math.min(groupOverlap(words, t), 2) + (isNew(i) ? 0.5 : 0);
      return { i: i, s: s };
    }).filter(x => x.s >= 1).sort((a, b) => b.s - a.s || newest(a.i, b.i)).slice(0, n).map(x => x.i);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  return { parsePrice, formatPrice, filterItems, searchItems, tokens, isNew, primaryPhoto, messengerLink, cleanUsername, itemMessage, related, forYou, escapeHtml };
});
