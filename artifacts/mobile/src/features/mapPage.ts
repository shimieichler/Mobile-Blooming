/**
 * What this app adds to the web's map page, which is laid out for a browser: the map to every edge of the screen, one
 * compact bar over it, and work mode handed to the app's own. It only reads the page's test ids and classes, so a part
 * the web renames goes back to how the web draws it.
 */
const CSS = `
/* The room of the web's side menu and assistant, which are not here, holds what the phone itself puts at the sides. */
html.in-app .on-map { --nav-room: var(--app-left, 0px); --assistant-room: var(--app-right, 0px); --assistant-space: 0px; }
html.in-app[dir='rtl'] .on-map { --nav-room: var(--app-right, 0px); --assistant-room: var(--app-left, 0px); }
html.in-app .float-3d:has(> [data-testid='button-floating-agent']) { display: none; }

/* The map itself fills the page; only what is on it keeps clear of the clock and the edges. */
html.in-app [data-fill] { margin-top: -4px; padding-inline: calc(8px + var(--nav-room, 0px)) calc(8px + var(--assistant-room, 0px)); padding-top: calc(var(--app-top, 0px) + 6px); }
html.in-app [data-fill] > :has([data-testid='view-body']) { position: static; }
html.in-app [data-fill] [data-testid='overlay-view-lists'] { top: calc(var(--app-top, 0px) + 60px); inset-inline-start: calc(8px + var(--nav-room, 0px)); }

/* One bar at the top, and the counts right under it. */
html.in-app [data-fill] :has(> [data-testid='view-body']) > * { order: 2; }
html.in-app [data-fill] :has(> [data-testid='view-body']) > :nth-child(2) { order: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px; border-radius: 26px; }
html.in-app [data-fill] :has(> [data-testid='view-body']) > :first-child { order: 1; margin: 8px 0 0 !important; }
html.in-app [data-fill] :has(> [data-testid='view-body']) > :nth-child(2) > :first-child { flex: 1 0 100%; min-width: 0; padding: 0; }
html.in-app [data-fill] :has(> [data-testid='view-body']) > :nth-child(2) > :first-child:has(> div:empty) { flex: 0 0 auto; }
html.in-app [data-fill] :has(> [data-testid='view-body']) > :nth-child(2) > :last-child { flex: 1 1 0; min-width: 0; gap: 6px; }
html.in-app .one-row-title { display: none; }
html.in-app [data-fill] [data-testid='button-view-lists-dropdown'] { margin: 0; min-height: 40px; font-size: 17px; }
html.in-app [data-fill] [data-testid='view-tabs'] { margin: 0; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
html.in-app [data-fill] [data-testid='view-tabs'] > button { flex-shrink: 0; min-height: 34px; }
html.in-app [data-fill] [data-testid='view-toolbar'] { flex-wrap: nowrap; justify-content: flex-start; gap: 6px; padding: 2px 0 !important; overflow-x: auto; scrollbar-width: none; }
html.in-app [data-fill] [data-testid='view-toolbar'] > div { flex: 0 0 auto !important; flex-wrap: nowrap; gap: 6px; overflow: visible; }
html.in-app [data-fill] [data-testid='view-toolbar'] button { flex-shrink: 0; min-height: 36px; }
html.in-app [data-fill] [data-testid='view-toolbar'] :has(> [data-testid='input-view-search']) { width: 150px; min-width: 150px; flex: 0 0 auto; }
html.in-app [data-fill] [data-testid='input-view-search'] { width: 100%; }
html.in-app [data-fill] :is([data-testid='text-row-count'], [data-testid='text-refreshed'], [data-testid='button-refresh-view'], [data-testid='text-work-hint'], [data-testid='button-reset-filters']:disabled) { display: none; }
html.in-app [data-fill] [data-testid='button-map-list'] { width: 40px; height: 40px; padding: 0; gap: 0; font-size: 0; }
@media (max-width: 767px) {
  html.in-app [data-fill] [data-testid='view-toolbar'] > div { display: contents; }
  html.in-app [data-fill] [data-testid='view-toolbar'] > div > * { flex-shrink: 0; order: 3; }
  html.in-app [data-fill] [data-testid='view-toolbar'] > div > :has(> [data-testid='input-view-search']) { order: 0; flex: 1 1 96px; width: auto; min-width: 96px; }
  html.in-app [data-fill] [data-testid='view-toolbar'] > div > [data-testid='list-bottom-bar'] { order: 1; }
  html.in-app [data-fill] [data-testid='view-toolbar'] > div > [data-testid='button-filter-panel'] { order: 2; }
  html.in-app [data-fill] [data-testid='button-filter-panel'][data-count='0'], html.in-app [data-fill] [data-testid='list-bottom-bar'] button { width: 36px; padding: 0; gap: 0; font-size: 0; border-radius: 999px; }
  html.in-app [data-fill] [data-testid='list-bottom-bar'] button > span { font-size: 0; width: 0; }
}
/* On a phone the web pins this one to the bottom of its page. */
html.in-app [data-fill] [data-testid='list-bottom-bar'] { position: static; width: auto; padding: 0; border: 0; background: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
html.in-app [data-fill] [data-testid='list-bottom-bar'] button { height: 36px; min-height: 36px; padding-top: 0; padding-bottom: 0; font-size: 12px; }
html.in-app [data-fill] [data-testid='list-bottom-bar'] > div:has(> [data-testid='text-work-hint']) { display: none; }

/* 3D view, my location and walking side by side, over the row of pills. */
html.in-app .map-pills { bottom: calc(var(--app-bottom, 0px) + 26px); }
html.in-app .map-tools { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; inset-inline: calc(8px + var(--nav-room, 0px)) calc(8px + var(--end-room, 0px)); bottom: calc(var(--app-bottom, 0px) + 74px); pointer-events: none; }
html.in-app .map-tools > * { pointer-events: auto; }
html.in-app .map-tools > p { order: -1; flex: 1 0 100%; max-width: 100%; text-align: center; }
html.in-app .map-tools > .map-fab { flex: 0 1 auto; min-width: 0; gap: 4px; padding: 9px 9px; font-size: 12px; white-space: nowrap; }
/* With four of them, my location keeps only its icon, so they stay in one row. */
@media (max-width: 767px) { html.in-app .map-tools:has(> [data-testid='button-map-turn'], > [data-testid='button-map-walk-look']) > [data-testid='button-map-me'] { font-size: 0; gap: 0; } }
@media (max-width: 389px) { html.in-app .map-tools:has(> [data-testid='button-map-walk']) > [data-testid='button-map-me'] { font-size: 0; gap: 0; } }
html.in-app [data-testid='map-legend'] { top: calc(var(--app-top, 0px) + 158px); inset-inline-end: calc(10px + var(--end-room, 0px)); }
html.in-app [data-testid='view-map'] :is(.gm-bundled-control, .gm-fullscreen-control, .gm-svpc:not(.gm-bundled-control *)) { margin-right: calc(10px + var(--app-right, 0px)); margin-left: var(--app-left, 0px); }

/* A home's card leaves the home itself in sight above it. */
@media (max-width: 639px) { html.in-app [data-testid='map-pin-card'] { left: calc(8px + var(--app-left, 0px)) !important; width: auto; max-width: none; right: calc(8px + var(--app-right, 0px)); max-height: min(46%, calc(100% - var(--app-top, 0px) - var(--app-bottom, 0px) - 130px)); } }
@media (min-width: 640px) {
  html.in-app [data-testid='map-pin-card'], html.in-app [data-testid='map-lot-card'] { max-height: calc(100% - var(--app-top, 0px) - var(--app-bottom, 0px) - 136px); }
  html.in-app [data-testid='map-lot-card'] { top: calc(var(--app-top, 0px) + 116px); bottom: auto; }
}

/* Everything to read or press keeps clear of the clock, the battery and the tabs bar, on whichever side they are. */
@media (max-width: 639px) { html.in-app [data-testid='map-lot-card'] { left: calc(8px + var(--app-left, 0px)); right: calc(8px + var(--app-right, 0px)); max-height: min(60%, calc(100% - var(--app-top, 0px) - var(--app-bottom, 0px) - 130px)); } }
html.in-app [data-testid='map-list'].absolute { left: calc(8px + var(--app-left, 0px)); right: calc(8px + var(--app-right, 0px)); bottom: calc(8px + var(--app-bottom, 0px)); max-height: min(58%, calc(100% - var(--app-top, 0px) - var(--app-bottom, 0px) - 130px)); }
html.in-app [data-fill]:has([data-testid='map-list'].absolute) :is(.map-pills, .map-tools) { visibility: hidden; }
html.in-app [data-testid='map-list']:not(.absolute) { margin-bottom: 8px; max-height: none; }
html.in-app [data-testid='map-capped'], html.in-app [data-fill] [data-testid='list-empty'] { left: var(--app-left, 0px); right: var(--app-right, 0px); bottom: calc(var(--app-bottom, 0px) + 122px); }
html.in-app body > .fixed:is([role='dialog'], [role='alertdialog'])[class*='left-[50%]'] { left: calc(50% + (var(--app-left, 0px) - var(--app-right, 0px)) / 2); top: calc(50% + (var(--app-top, 0px) - var(--app-bottom, 0px)) / 2); width: calc(100% - var(--app-left, 0px) - var(--app-right, 0px) - 16px); max-height: calc(100dvh - var(--app-top, 0px) - var(--app-bottom, 0px) - 16px); overflow-y: auto; }
html.in-app [data-radix-popper-content-wrapper] > * { max-width: calc(100vw - var(--app-left, 0px) - var(--app-right, 0px) - 16px); max-height: calc(100dvh - var(--app-top, 0px) - var(--app-bottom, 0px) - 16px); overflow-y: auto; }
html.in-app ol.fixed { padding: calc(16px + var(--app-top, 0px)) calc(16px + var(--app-right, 0px)) calc(16px + var(--app-bottom, 0px)) calc(16px + var(--app-left, 0px)); }
html.in-app [data-testid='map-pin-card'] .app-see { margin-inline-end: auto; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 14px; border-radius: 999px; font-size: 13px; font-weight: 600; background: rgba(255,255,255,0.16); }
html.in-app [data-testid='map-pin-card'] .app-see svg { width: 17px; height: 17px; }

/* Work mode opens as the app's own. */
html.in-app :is(.work-active, [data-testid='work-backdrop'], [data-testid='work-loading']) { visibility: hidden; }
`;

/** Runs inside the page, so it can use nothing from this file. */
const PAGE = `(function () {
  if (window.__bloomingMap) return;
  window.__bloomingMap = true;
  var css = ${JSON.stringify(CSS)};
  var put = function () {
    var at = document.head || document.documentElement;
    if (!at) return setTimeout(put, 10);
    var s = document.createElement('style');
    s.textContent = css;
    at.appendChild(s);
    // The web's own styles come later in development; these stay last.
    setTimeout(function () { (document.head || at).appendChild(s); }, 4000);
  };
  put();
  var one = function (id, from) { return (from || document).querySelector('[data-testid="' + id + '"]'); };

  // ---------- the Google map, to move it under a card ----------
  var map = null;
  var watched = function (done) {
    return function () {
      try {
        var maps = window.google.maps;
        var load = maps.importLibrary.bind(maps);
        maps.importLibrary = function (name) {
          return load(name).then(function (lib) {
            if (name !== 'maps') return lib;
            var Made = new Proxy(lib.Map, {
              construct: function (Real, args, as) {
                var made = Reflect.construct(Real, args, as === Made ? Real : as);
                var el = args[0];
                if (el && el.closest && el.closest('[data-testid="view-map"]') && !el.closest('[role="dialog"]')) map = made;
                return made;
              },
            });
            return Object.create(lib, { Map: { value: Made } });
          });
        };
      } catch (e) {}
      return done.apply(this, arguments);
    };
  };
  var ready = window.__googleMapsReady && watched(window.__googleMapsReady);
  try {
    Object.defineProperty(window, '__googleMapsReady', { configurable: true, get: function () { return ready; }, set: function (f) { ready = f && watched(f); } });
  } catch (e) {}

  var middle = function (el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom }; };
  /** Moves the picked home to a place on the screen. */
  var bring = function (x, y) {
    var pin = document.querySelector('.map-picked');
    if (!map || !pin) return;
    var at = middle(pin);
    if (at.x || at.y) map.panBy(at.x - x, at.y - y);
  };
  var see = function () {
    var box = one('view-map');
    var tool = one('button-map-side');
    if (!box || !tool) return;
    var c = middle(box);
    bring(c.x + (room('left') - room('right')) / 2, c.y);
    setTimeout(function () {
      var close = one('button-close-pin-card');
      if (close) close.click();
      if (tool.getAttribute('aria-pressed') !== 'true') tool.click();
    }, 450);
  };
  // ---------- what the web places by the edges of the window ----------
  var room = function (side) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-' + side)) || 0; };
  var barEnd = function () {
    var strip = document.querySelector('[data-fill] :has(> [data-testid="view-body"]) > :first-child');
    var bar = document.querySelector('[data-fill] :has(> [data-testid="view-body"]) > :nth-child(2)');
    return Math.max(strip ? strip.getBoundingClientRect().bottom : 0, bar ? bar.getBoundingClientRect().bottom : 0);
  };
  /** A menu or a list of choices, moved in from the phone's own parts. */
  var fitMenu = function (el) {
    // A closed one has no place, and moving it again would never end.
    if (!el.isConnected || el.style.transform.indexOf('-200%') >= 0) return;
    var was = el.__moved || [0, 0];
    var r = el.getBoundingClientRect();
    var into = function (from, to, low, high) { return from < low || to - from > high - low ? low - from : to > high ? high - to : 0; };
    var x = Math.round(into(r.left - was[0], r.right - was[0], room('left') + 8, window.innerWidth - room('right') - 8));
    var y = Math.round(into(r.top - was[1], r.bottom - was[1], room('top') + 8, window.innerHeight - room('bottom') - 8));
    if (x === was[0] && y === was[1]) return;
    el.__moved = [x, y];
    el.style.translate = x + 'px ' + y + 'px';
  };
  /** A home's card beside its pin, on a wide screen, stays under the bar. */
  var fitCard = function (el) {
    if (!el.isConnected) return;
    var gap = window.innerWidth < 640 ? 0 : Math.max(0, Math.round(barEnd() + 8 - (parseFloat(el.style.top) || 0)));
    if (el.style.marginTop !== gap + 'px') el.style.marginTop = gap + 'px';
  };
  var kept = new WeakSet();
  var keepIn = function (el, fit) {
    if (!el || kept.has(el)) return;
    kept.add(el);
    var go = function () { fit(el); };
    new MutationObserver(go).observe(el, { attributes: true, attributeFilter: ['style'] });
    new ResizeObserver(go).observe(el);
    go();
  };

  var last = null;
  var card = function () {
    document.querySelectorAll('[data-radix-popper-content-wrapper]').forEach(function (menu) { keepIn(menu, fitMenu); });
    var el = one('map-pin-card');
    keepIn(el, fitCard);
    if (!el) return void (last = null);
    var foot = el.querySelector('footer');
    var tool = one('button-map-side');
    if (foot && tool && !foot.querySelector('.app-see')) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-see';
      // The web's own icon and words for it, in the person's language.
      if (tool.getAttribute('aria-pressed') !== 'true') {
        b.innerHTML = tool.innerHTML;
        b.onclick = see;
        foot.insertBefore(b, foot.firstChild);
      }
    }
    if (el === last) return;
    last = el;
    // Its photo and words set its height.
    setTimeout(function () {
      if (last !== el || !el.isConnected || window.innerWidth >= 640) return;
      bring((room('left') + window.innerWidth - room('right')) / 2, (barEnd() + el.getBoundingClientRect().top) / 2);
    }, 700);
  };
  new MutationObserver(card).observe(document, { childList: true, subtree: true });

  // ---------- work mode ----------
  var sent = {};
  var leave = function (tries) {
    var exit = one('button-work-exit');
    if (exit) exit.click();
    else if (tries) setTimeout(function () { leave(tries - 1); }, 50);
  };
  var set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    set.apply(this, arguments);
    if (String(key).indexOf('work-run:') !== 0) return;
    try {
      var run = JSON.parse(value);
      if (run.minimized || run.loading || sent[run.id]) return;
      sent[run.id] = true;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'work', run: { request: run.request, name: run.name, entity: run.entity, items: run.items.map(function (i) { return i.id; }), columns: run.columns, primary: run.primary, total: run.total, picked: run.from === 'selected' } }));
      leave(60);
    } catch (e) {}
  };
})(); true;`;
export const mapPageScript = PAGE;

/** The room the phone keeps at each side, which changes when an iPhone Duo is opened, closed or turned. */
export const mapRoom = (r: { top: number; bottom: number; left: number; right: number }) =>
  `(function (s) { ${(['top', 'bottom', 'left', 'right'] as const).map((k) => `s.setProperty('--app-${k}', '${Math.round(r[k])}px');`).join(' ')} })(document.documentElement.style); true;`;
