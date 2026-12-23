/* Popto theme layer for Postiz: brand changes that CSS alone cannot do.
   Loaded on every page by Caddy; Postiz itself is not modified.
   All DOM changes wait until React has hydrated the page, so they never
   cause a hydration mismatch. Logos are swapped in popto.css, not here. */
(function () {
  'use strict';

  // One look: always use Postiz's light mode, which popto.css recolours.
  // Setting the cookie touches no DOM, so it is safe to do right away.
  try {
    if (!/(^|;\s*)mode=light/.test(document.cookie)) {
      document.cookie = 'mode=light; path=/; max-age=31536000; SameSite=Lax';
    }
    localStorage.setItem('mode', 'light');
  } catch (e) { /* storage may be blocked */ }

  function forceLight() {
    var b = document.body;
    if (b && b.classList.contains('dark')) { b.classList.remove('dark'); b.classList.add('light'); }
  }

  function favicon() {
    document.querySelectorAll('link[rel~="icon"]').forEach(function (l) {
      if (l.getAttribute('href') !== '/popto/favicon.svg') {
        l.setAttribute('href', '/popto/favicon.svg');
        l.setAttribute('type', 'image/svg+xml');
      }
    });
  }

  function heroOnSignIn() {
    var panel = document.querySelector('[class*="bg-[#0E0E0E]"] > [class*="text-[36px]"]');
    if (!panel || panel.querySelector('.popto-hero')) return;
    var hero = document.createElement('div');
    hero.className = 'popto-hero';
    hero.innerHTML =
      '<span class="popto-kicker">SOCIAL PUBLISHING FOR TEAMS THAT POST A LOT</span>' +
      '<h2>Write <span class="popto-pill">once.</span><br>Post<br>everywhere.</h2>' +
      '<p>Connect every account, queue a month of content in one sitting, and let each post go out on time.</p>' +
      '<div class="popto-chips"><span>INSTAGRAM</span><span>TIKTOK</span><span>LINKEDIN</span>' +
      '<span>THREADS</span><span>FACEBOOK</span><span>YOUTUBE</span><span>BLUESKY</span></div>';
    panel.appendChild(hero);
  }

  // Replace the visible brand name in text, never inside inputs or editors.
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
  function renameText(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p || SKIP[p.nodeName] || (p.closest && p.closest('[contenteditable="true"]'))) return NodeFilter.FILTER_REJECT;
        return /Postiz/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    var n, list = [];
    while ((n = walker.nextNode())) list.push(n);
    list.forEach(function (t) { t.nodeValue = t.nodeValue.replace(/Postiz/g, 'Popto'); });
  }
  // Postiz's sign-up form links to Postiz's own terms; Popto has its own.
  var LEGAL = { 'https://postiz.com/terms': 'https://popto.app/terms', 'https://postiz.com/privacy': 'https://popto.app/privacy' };
  function fixLegalLinks() {
    document.querySelectorAll('a[href^="https://postiz.com/"]').forEach(function (a) {
      var to = LEGAL[a.getAttribute('href').replace(/\/+$/, '')];
      if (to) a.setAttribute('href', to);
    });
  }

  // Postiz is AGPL-3.0: everyone who uses Popto must be offered the source code of the version we run.
  // The link sits under the sign-in forms and at the bottom of the left menu. Do not remove it.
  var SOURCE_URL = 'https://github.com/ossauk-Ekin/popto-source';
  function sourceLink() {
    var nav = document.querySelector('a[href="/launches"]');
    var menu = nav && nav.closest('[class*="pb-[20px]"]');
    var form = document.querySelector('[class*="bg-[#1A1919]"] > [class*="max-w-[440px]"]');
    [menu && menu.lastElementChild, form].forEach(function (box) {
      if (!box || box.querySelector('.popto-source')) return;
      var a = document.createElement('a');
      a.className = 'popto-source';
      a.href = SOURCE_URL;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Source code';
      box.appendChild(a);
    });
  }

  function renameTitle() {
    if (/Postiz|Gitroom/.test(document.title)) document.title = document.title.replace(/Postiz|Gitroom/g, 'Popto');
  }

  // ---- Admin stats page (super admin only): which platforms are switched on, and how many channels each has ----
  // Every platform Postiz v2.26.0 can connect, in the order the panel lists them.
  var PLATFORMS = [
    ['facebook', 'Facebook Page'], ['instagram', 'Instagram (Facebook)'], ['instagram-standalone', 'Instagram (direct)'],
    ['threads', 'Threads'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn'],
    ['linkedin-page', 'LinkedIn Page'], ['pinterest', 'Pinterest'], ['x', 'X'], ['bluesky', 'Bluesky'],
    ['mastodon', 'Mastodon'], ['telegram', 'Telegram'], ['discord', 'Discord'], ['slack', 'Slack'],
    ['gmb', 'Google Business Profile'], ['reddit', 'Reddit'], ['tiktok-business', 'TikTok (Business API)'],
    ['dribbble', 'Dribbble'], ['tumblr', 'Tumblr'], ['twitch', 'Twitch'], ['kick', 'Kick'], ['vk', 'VK'],
    ['whop', 'Whop'], ['mewe', 'MeWe'], ['wrapcast', 'Farcaster'], ['lemmy', 'Lemmy'], ['wordpress', 'WordPress'],
    ['listmonk', 'Listmonk'], ['nostr', 'Nostr'], ['medium', 'Medium'], ['devto', 'Dev.to'], ['hashnode', 'Hashnode'],
    ['moltbook', 'Moltbook'], ['skool', 'Skool']
  ];
  // The counts come from Postiz's admin stats over all history, which scans every post, so fetch them
  // once when the admin opens the page (cached for 10 minutes), and again only on the Refresh button.
  var PLAT_KEY = 'popto-platforms-v1', PLAT_TTL = 10 * 60 * 1000;
  var plat = { loading: false, failed: false, at: 0, data: null, onPage: false };

  function readPlatCache() {
    try {
      var c = JSON.parse(sessionStorage.getItem(PLAT_KEY) || 'null');
      if (c && c.data && c.at && Date.now() - c.at < PLAT_TTL) return c;
    } catch (e) { /* storage may be blocked */ }
    return null;
  }

  function loadPlatforms() {
    if (plat.loading) return;
    plat.loading = true;
    plat.failed = false;
    placePanel();
    var getJson = function (url) {
      return fetch(url, { credentials: 'include' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    };
    var to = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    Promise.all([getJson('/api/integrations'), getJson('/api/admin/stats?from=2000-01-01&to=' + to)])
      .then(function (res) {
        var on = {}, counts = {};
        ((res[0] && res[0].social) || []).forEach(function (p) { on[p.identifier] = String(p.name || '').replace(/\s+/g, ' '); });
        (((res[1] || {}).connected || {}).perSocial || []).forEach(function (s) { counts[s.provider] = s.count; });
        plat.data = { on: on, counts: counts, total: ((res[1] || {}).connected || {}).total || 0 };
        plat.at = Date.now();
        try { sessionStorage.setItem(PLAT_KEY, JSON.stringify({ at: plat.at, data: plat.data })); } catch (e) { /* ignore */ }
      })
      .catch(function () { plat.failed = true; })   // keep the last good numbers on screen
      .then(function () { plat.loading = false; if (plat.onPage) placePanel(); });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function hhmm(t) {
    var d = new Date(t);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function platformsPanel() {
    var d = plat.data;
    var box = el('section', 'popto-plat');
    box.id = 'popto-platforms';

    var status = el('div', 'popto-plat-status');
    var msg = plat.loading ? (d ? 'Refreshing…' : 'Loading…')
      : plat.failed ? (d ? 'Refresh failed, showing ' + hhmm(plat.at) : 'Could not load the numbers')
      : 'Updated ' + hhmm(plat.at);
    status.appendChild(el('span', null, msg));
    var again = el('button', 'popto-plat-refresh', 'Refresh');
    again.type = 'button';
    again.disabled = plat.loading;
    again.addEventListener('click', loadPlatforms);
    status.appendChild(again);

    if (!d) {
      var empty = el('div', 'popto-plat-head');
      empty.appendChild(el('div', 'popto-plat-kicker', 'PLATFORMS'));
      empty.appendChild(status);
      box.appendChild(empty);
      return box;
    }

    var known = {}, rows = [];
    PLATFORMS.forEach(function (p) { known[p[0]] = 1; rows.push({ id: p[0], name: p[1] }); });
    Object.keys(d.on).forEach(function (id) { if (!known[id]) { known[id] = 1; rows.push({ id: id, name: d.on[id] || id }); } });
    Object.keys(d.counts).forEach(function (id) { if (!known[id]) { known[id] = 1; rows.push({ id: id, name: id }); } });
    var enabled = rows.filter(function (r) { return Object.prototype.hasOwnProperty.call(d.on, r.id); });
    var off = rows.filter(function (r) { return !Object.prototype.hasOwnProperty.call(d.on, r.id); });

    var head = el('div', 'popto-plat-head');
    var left = el('div');
    left.appendChild(el('div', 'popto-plat-kicker', 'PLATFORMS'));
    var big = el('div', 'popto-plat-big');
    big.appendChild(el('b', null, String(enabled.length)));
    big.appendChild(document.createTextNode(' of ' + rows.length + ' switched on'));
    left.appendChild(big);
    head.appendChild(left);
    var sum = el('div', 'popto-plat-sum');
    sum.appendChild(el('b', null, String(d.total)));
    sum.appendChild(document.createTextNode(d.total === 1 ? ' channel connected' : ' channels connected'));
    sum.appendChild(el('span', null, 'all customers'));
    sum.appendChild(status);
    head.appendChild(sum);
    box.appendChild(head);

    var group = function (title, list, isOn) {
      if (!list.length) return;
      // "Switched on" is always open; the (long) "Not switched on" list can be folded, and starts folded on phones.
      var wrap = isOn ? box : el('details', 'popto-plat-more');
      if (!isOn) {
        wrap.open = !(window.matchMedia && window.matchMedia('(max-width: 600px)').matches);
        box.appendChild(wrap);
      }
      wrap.appendChild(el(isOn ? 'div' : 'summary', 'popto-plat-sub', title + ' · ' + list.length));
      var grid = el('div', 'popto-plat-grid');
      list.forEach(function (r) {
        var n = d.counts[r.id] || 0;
        var item = el('div', 'popto-plat-item' + (isOn ? ' is-on' : ''));
        var img = el('img');
        img.src = '/icons/platforms/' + encodeURIComponent(r.id) + '.png';
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = function () { img.style.visibility = 'hidden'; };
        item.appendChild(img);
        item.appendChild(el('span', 'popto-plat-name', r.name));
        item.appendChild(el('span', 'popto-plat-count' + (n ? ' has' : ''), n ? n + (n === 1 ? ' channel' : ' channels') : '–'));
        item.appendChild(el('span', 'popto-plat-pill', isOn ? 'On' : 'Off'));
        item.title = isOn ? 'Customers can pick this under Add Channel' : 'Hidden from Add Channel';
        grid.appendChild(item);
      });
      wrap.appendChild(grid);
    };
    group('Switched on', enabled, true);
    group('Not switched on', off, false);
    box.appendChild(el('p', 'popto-plat-foot', 'On = customers can pick it under Add Channel. Channel counts include every customer, and also channels that are switched off, need reconnecting or were never finished. To change which platforms are on, run choose-channels.sh on the server.'));
    return box;
  }

  // Put the panel under the page header, or swap it in place (same height, so no jump, and the fold stays as it was).
  function placePanel() {
    if (!plat.data && !plat.failed && !plat.loading) return;
    var fresh = platformsPanel();
    var old = document.getElementById('popto-platforms');
    if (old) {
      var od = old.querySelector('details'), nd = fresh.querySelector('details');
      if (od && nd) nd.open = od.open;
      old.replaceWith(fresh);
      return;
    }
    // The page header: title on the left, date range on the right.
    var title = document.querySelector('[class~="text-[20px]"][class~="font-[600]"]');
    var header = title && title.parentElement;
    if (!header || !header.parentElement || !/justify-between/.test(header.className)) return;
    header.parentElement.insertBefore(fresh, header.nextSibling);
  }

  function adminPlatforms() {
    if (location.pathname.replace(/\/+$/, '') !== '/admin/stats') { plat.onPage = false; return; }
    if (!plat.onPage) {   // just arrived on the page
      plat.onPage = true;
      var c = readPlatCache();
      if (c) { plat.data = c.data; plat.at = c.at; plat.failed = false; } else { loadPlatforms(); }
    }
    if (!document.getElementById('popto-platforms')) placePanel();
  }

  var queued = false;
  function apply() {
    queued = false;
    forceLight();
    favicon();
    heroOnSignIn();
    renameText(document.body);
    fixLegalLinks();
    sourceLink();
    renameTitle();
    adminPlatforms();
  }
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(apply, 50);
  }

  function start() {
    apply();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class']
    });
  }

  // Wait for the page to load and React to hydrate before touching the DOM.
  function afterHydration() { setTimeout(start, 400); }
  if (document.readyState === 'complete') afterHydration();
  else window.addEventListener('load', afterHydration, { once: true });
})();
