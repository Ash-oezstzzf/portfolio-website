// Small progressive enhancements: the page works and reads fine without this file.
(function () {
  'use strict';
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Theme toggle -------------------------------------------------------
  var toggle = document.querySelector('.theme-toggle');
  function showTheme() {
    var dark = root.dataset.theme === 'dark';
    toggle.setAttribute('aria-pressed', String(dark));
    document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#120a22' : '#fff6ee');
  }
  toggle.addEventListener('click', function () {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
    showTheme();
  });
  showTheme();

  // ---- Stack explorer: ARIA tabs with arrow-key support -------------------
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.explorer-tabs [role="tab"]'));
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !selected;
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab, false); });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); selectTab(next, true); }
    });
  });

  // ---- Project carousel and filter ------------------------------------------
  // The cards sit in one horizontal track. To loop forever without copying cards (copies would
  // repeat ids and the live board), the track moves the first card to the end (or the last card to
  // the front) and shifts the scroll position by the same width, so nothing seems to move.
  var track = document.querySelector('.project-grid');
  var cards = Array.prototype.slice.call(track.querySelectorAll('.project-card'));
  var controls = document.querySelector('.carousel-controls');
  var pauseButton = controls.querySelector('[data-carousel="pause"]');
  var filters = Array.prototype.slice.call(document.querySelectorAll('.filter'));
  var filterStatus = document.getElementById('filter-status');
  var AUTOPLAY_MS = 6000;
  var userPaused = reduceMotion, hovering = false, focusInside = false, onScreen = false, autoTimer = null;

  // Visible cards in their current order on the page (the loop reorders them).
  function shown() { return Array.prototype.filter.call(track.children, function (c) { return !c.hidden; }); }
  function gap() { return parseFloat(getComputedStyle(track).columnGap) || 0; }
  function stepWidth() { var c = shown()[0]; return c ? c.offsetWidth + gap() : track.clientWidth; }
  // Looping needs a card parked fully off each edge besides the two peeking neighbours, so it
  // needs four or more; with fewer it just scrolls and snaps.
  function canLoop() { return shown().length > 3 && track.scrollWidth >= track.clientWidth + stepWidth() - 2; }
  // The card nearest the middle is the open page; its neighbours are drawn a little smaller.
  function current() {
    var box = track.getBoundingClientRect(), mid = box.left + box.width / 2, best = null, bestDistance = Infinity;
    shown().forEach(function (card) {
      var r = card.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestDistance) { bestDistance = d; best = card; }
    });
    return best;
  }
  var markFrame = 0;
  function markCurrent() {
    markFrame = 0;
    var open = current();
    var list = shown(), at = list.indexOf(open);
    track.classList.toggle('paged', list.length > 2);
    list.forEach(function (card, i) {
      if (i !== at && card.classList.contains('expanded')) setExpanded(card, false, true);
      card.classList.toggle('is-current', i === at);
      card.classList.toggle('before', i < at);
      card.classList.toggle('after', i > at);
    });
  }
  // Scrolling the mouse wheel or trackpad over the carousel moves one project per gesture. It only
  // takes over while the carousel covers the middle of the screen, and after the last project (or
  // before the first, in the original order) the wheel scrolls the page again, so nobody gets stuck.
  var wheelBusy = false, wheelStarted = 0, wheelQuiet = null;
  track.addEventListener('wheel', function (e) {
    // An opened tile may be taller than the screen: the wheel scrolls the page to read it.
    if (!track.classList.contains('paged') || e.ctrlKey || track.querySelector('.expanded')) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // sideways swipes already scroll natively
    var box = track.getBoundingClientRect(), middle = window.innerHeight / 2;
    if (box.top > middle || box.bottom < middle) return;
    var list = cards.filter(function (c) { return !c.hidden; }), at = list.indexOf(current());
    var direction = e.deltaY > 0 ? 1 : -1;
    if ((direction > 0 && at === list.length - 1) || (direction < 0 && at === 0)) return;
    e.preventDefault();
    // A trackpad sends a burst of small events for one swipe: move once, then wait for the burst
    // to end (and at least half a second) before the next move.
    clearTimeout(wheelQuiet);
    wheelQuiet = setTimeout(function () { if (Date.now() - wheelStarted > 450) wheelBusy = false; else wheelQuiet = setTimeout(function () { wheelBusy = false; }, 450); }, 160);
    if (wheelBusy) return;
    wheelBusy = true;
    wheelStarted = Date.now();
    go(direction);
    schedule();
  }, { passive: false });

  // Every tile is the same height; "More details" opens the rest of the open project.
  cards.forEach(function (card) {
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'more-button';
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<span>More details</span>';
    more.addEventListener('click', function () { setExpanded(card, !card.classList.contains('expanded')); });
    card.appendChild(more);
    // Tabbing to a link hidden under the fade opens the tile, so focus is never out of sight.
    card.addEventListener('focusin', function (e) {
      if (e.target === more || card.classList.contains('expanded')) return;
      if (e.target.getBoundingClientRect().bottom > more.getBoundingClientRect().top) setExpanded(card, true);
    });
  });
  // Height cannot animate to "auto" in CSS, so the tile is pinned at its current pixel height,
  // switched, measured, and then eased to the new height; afterwards it goes back to auto.
  function setExpanded(card, open, instant) {
    var more = card.querySelector('.more-button');
    var from = card.offsetHeight;
    card.classList.toggle('expanded', open);
    if (!instant && !reduceMotion) {
      card.style.height = '';
      var to = card.offsetHeight;
      // Pin the old height with transitions off, or pinning would itself start an animation.
      card.style.transition = 'none';
      card.style.height = from + 'px';
      void card.offsetHeight;
      card.style.transition = '';
      card.style.height = to + 'px';
      clearTimeout(card.heightTimer);
      card.heightTimer = setTimeout(function () { card.style.height = ''; }, 480);
    } else {
      card.style.height = '';
    }
    more.setAttribute('aria-expanded', String(open));
    more.firstChild.textContent = open ? 'Show less' : 'More details';
    schedule();
  }

  // Clicking a small neighbour brings it to the middle at full size instead of following its links.
  track.addEventListener('click', function (e) {
    var card = e.target.closest('.project-card');
    if (!card || !track.classList.contains('paged') || card.classList.contains('is-current')) return;
    e.preventDefault();
    go(card.classList.contains('after') ? 1 : -1);
    schedule();
  });
  // Tabbing into a small neighbour brings it to the middle too, so focus is never on a half-size card.
  track.addEventListener('focusin', function (e) {
    var card = e.target.closest('.project-card');
    if (card && track.classList.contains('paged') && !card.classList.contains('is-current')) go(card.classList.contains('after') ? 1 : -1);
  });
  track.addEventListener('scroll', function () { if (!markFrame) markFrame = requestAnimationFrame(markCurrent); }, { passive: true });
  function canScroll() { return track.scrollWidth > track.clientWidth + 4; }
  function jump(left) {
    // An instant move with snapping off, so the browser does not pull it back to a snap point.
    track.classList.add('no-snap');
    track.scrollLeft = left;
    void track.offsetWidth;
    track.classList.remove('no-snap');
  }
  // Only cards that are fully out of view are moved, so nothing visible ever jumps.
  function firstToEnd() {
    var first = shown()[0], box = track.getBoundingClientRect();
    if (first.getBoundingClientRect().right > box.left + 1) return false;
    var width = first.offsetWidth + gap(), left = track.scrollLeft;
    track.appendChild(first);
    jump(left - width);
    return true;
  }
  function lastToFront() {
    var list = shown(), last = list[list.length - 1], box = track.getBoundingClientRect();
    if (last.getBoundingClientRect().left < box.right - 1) return false;
    var width = last.offsetWidth + gap(), left = track.scrollLeft;
    track.insertBefore(last, track.firstElementChild);
    jump(left + width);
    return true;
  }
  // Make room for the next move before scrolling: a card after the target (or before it).
  function roomAhead(step) {
    var guard = cards.length;
    while (guard-- > 0 && track.scrollLeft + step + track.clientWidth > track.scrollWidth - 1 && firstToEnd()) {}
  }
  function roomBehind(step) {
    var guard = cards.length;
    while (guard-- > 0 && track.scrollLeft - step < -1 && lastToFront()) {}
  }
  function go(direction) {
    if (!canScroll()) return;
    var step = stepWidth();
    if (canLoop()) { if (direction > 0) roomAhead(step); else roomBehind(step); }
    track.scrollBy({ left: direction * step, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  // Swiping or trackpad scrolling keeps going too: once the scroll settles, cards are moved so
  // there is always one more on each side. Never while focus is inside the track: moving the
  // focused card would drop keyboard focus.
  var settleTimer = null;
  function settle() {
    if (!canLoop() || focusInside) return;
    var step = stepWidth();
    roomAhead(step);
    roomBehind(step);
  }
  track.addEventListener('scroll', function () { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 160); }, { passive: true });

  // Slow autoplay. It waits while the pointer or keyboard focus is on the carousel, while it is
  // off screen or the tab is hidden, and stops for good with the pause button. Off by default for
  // visitors who ask for reduced motion.
  function autoplayAllowed() { return !userPaused && !hovering && !focusInside && onScreen && !document.hidden && canLoop() && !track.querySelector('.expanded'); }
  function schedule() {
    clearTimeout(autoTimer);
    if (autoplayAllowed()) autoTimer = setTimeout(function () { go(1); schedule(); }, AUTOPLAY_MS);
  }
  function showPause() { pauseButton.setAttribute('aria-pressed', String(userPaused)); }

  controls.addEventListener('click', function (e) {
    var button = e.target.closest('[data-carousel]');
    if (!button) return;
    var action = button.dataset.carousel;
    if (action === 'pause') { userPaused = !userPaused; showPause(); }
    else go(action === 'next' ? 1 : -1);
    schedule();
  });
  [track, controls].forEach(function (el) {
    el.addEventListener('pointerenter', function () { hovering = true; schedule(); });
    el.addEventListener('pointerleave', function () { hovering = false; schedule(); });
  });
  track.addEventListener('focusin', function () { focusInside = true; schedule(); });
  track.addEventListener('focusout', function (e) { if (!track.contains(e.relatedTarget)) { focusInside = false; schedule(); } });
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) {
    // On screen means it crosses the middle half of the window (slides can be taller than a phone).
    new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; schedule(); }, { rootMargin: '-25% 0px -25% 0px' }).observe(track);
  } else {
    onScreen = true;
  }

  // Start on the first project with the last one parked just off the left edge, so a swipe
  // backwards from the start also loops.
  function rewind() {
    jump(0);
    if (canLoop()) roomBehind(stepWidth());
    markCurrent();
  }
  function refreshControls() {
    track.classList.toggle('few', shown().length <= 2);
    controls.hidden = false;
    controls.querySelectorAll('[data-carousel="prev"], [data-carousel="next"]').forEach(function (b) { b.disabled = !canScroll(); });
    pauseButton.disabled = !canLoop();
    markCurrent();
    schedule();
  }
  window.addEventListener('resize', function () { clearTimeout(settleTimer); settleTimer = setTimeout(refreshControls, 200); });

  filters.forEach(function (button) {
    button.addEventListener('click', function () {
      var tag = button.dataset.filter;
      filters.forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
      var count = 0;
      cards.forEach(function (card) {
        var match = tag === 'all' || card.dataset.tags.split(' ').indexOf(tag) >= 0;
        // Hidden rather than faded: faded text would fail contrast, and screen readers skip hidden cards.
        card.hidden = !match;
        if (match) count++;
        track.appendChild(card); // back to the original order, starting from the first project
      });
      track.classList.toggle('few', count <= 2);
      rewind();
      refreshControls();
      filterStatus.textContent = tag === 'all' ? 'Showing all projects.' : count + ' of ' + cards.length + ' projects use ' + button.textContent + '.';
    });
  });
  showPause();
  track.classList.toggle('few', shown().length <= 2);
  rewind();
  refreshControls();

  // ---- Count-up numbers ----------------------------------------------------
  function countUp(el) {
    var target = Number(el.dataset.count), suffix = el.dataset.suffix || '';
    if (reduceMotion) return;
    var start = null;
    function frame(time) {
      if (start === null) start = time;
      var progress = Math.min(1, (time - start) / 900);
      el.textContent = Math.round(target * (1 - Math.pow(1 - progress, 3))) + suffix;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ---- Reveal on scroll ----------------------------------------------------
  var revealTargets = document.querySelectorAll('.stats > div, .section-heading, .carousel-bar, .project-grid, .approach-title, .steps li, .contact-section');
  // Where the browser can tie animations to the scrollbar, styles.css does the reveal continuously
  // (.scroll-linked); this observer then only starts the count-up numbers.
  var scrollLinked = window.CSS && CSS.supports && CSS.supports('animation-timeline: view()');
  if (scrollLinked) root.classList.add('scroll-linked');
  if ('IntersectionObserver' in window && !reduceMotion) {
    if (!scrollLinked) root.classList.add('reveal-ready');
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        entry.target.querySelectorAll('[data-count]').forEach(countUp);
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    revealTargets.forEach(function (el) { observer.observe(el); });
  }

  // ---- Parallax ------------------------------------------------------------
  // Glow layers drift at different speeds, the hero copy and code window separate slightly, and
  // screenshots slide inside their frames. Transforms only, batched into one frame per scroll.
  // Off when the visitor prefers reduced motion.
  if (!reduceMotion) {
    var layers = Array.prototype.slice.call(document.querySelectorAll('.backdrop [data-depth]'));
    var heroCopy = document.querySelector('.hero-copy');
    var heroCode = document.querySelector('.hero .explorer');
    var shots = Array.prototype.slice.call(document.querySelectorAll('.project-visual.shot img'));
    var twoColumnHero = window.matchMedia('(min-width: 1051px)');
    var ticking = false;
    function parallax() {
      ticking = false;
      var y = window.scrollY, vh = window.innerHeight;
      layers.forEach(function (layer) {
        layer.style.transform = 'translate3d(0,' + (y * Number(layer.dataset.depth)).toFixed(1) + 'px,0)';
      });
      // Only when the hero is two columns: stacked, the copy would slide into the code window.
      if (y < vh * 1.2 && twoColumnHero.matches) {
        if (heroCopy) heroCopy.style.transform = 'translate3d(0,' + (y * 0.14).toFixed(1) + 'px,0)';
        if (heroCode) heroCode.style.transform = 'translate3d(0,' + (y * -0.05).toFixed(1) + 'px,0)';
      }
      shots.forEach(function (img) {
        var frame = img.parentElement.getBoundingClientRect();
        if (frame.bottom < 0 || frame.top > vh) return;
        var extra = frame.height * 0.12;
        var progress = (frame.top + frame.height / 2) / (vh + frame.height);
        var shift = -extra * Math.min(1, Math.max(0, 1 - progress));
        img.style.setProperty('--shift', shift.toFixed(1) + 'px');
      });
    }
    function requestParallax() {
      if (!ticking) { ticking = true; requestAnimationFrame(parallax); }
    }
    window.addEventListener('scroll', requestParallax, { passive: true });
    window.addEventListener('resize', function () {
      if (!twoColumnHero.matches) {
        if (heroCopy) heroCopy.style.transform = '';
        if (heroCode) heroCode.style.transform = '';
      }
      requestParallax();
    });
    root.classList.add('parallax-ready');
    parallax();
  }

  // ---- Live Swiss departures (loads only after a click) -------------------
  var API = 'https://transport.opendata.ch/v1/stationboard';
  var loadButton = document.getElementById('live-load');
  var select = document.getElementById('live-station');
  var table = document.querySelector('.live-table');
  var tbody = table.querySelector('tbody');
  var placeholder = document.querySelector('.live-placeholder');
  var status = document.querySelector('.live-status');
  var caption = document.getElementById('live-caption');
  var timer = null, started = false, controller = null;
  var clock = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  var clockSeconds = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

  function text(value, max) {
    return (typeof value === 'string' || typeof value === 'number') ? String(value).slice(0, max || 60) : '';
  }
  function swissTime(value) {
    var ms = typeof value === 'string' ? Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) : NaN;
    return isFinite(ms) ? ms : null;
  }
  function line(category, number) {
    category = text(category, 8); number = text(number, 8);
    if (!number || /^0\d{3,}$/.test(number)) return category;
    if (/^(B|T|BUS|TRAM)$/i.test(category)) return number;
    return category + number;
  }
  function cell(row, content, className) {
    var td = document.createElement('td');
    if (className) td.className = className;
    if (content instanceof Node) td.appendChild(content); else td.textContent = content;
    row.appendChild(td);
  }

  function render(data) {
    var list = data && Array.isArray(data.stationboard) ? data.stationboard : [];
    tbody.textContent = '';
    list.slice(0, 6).forEach(function (journey) {
      var stop = journey && journey.stop ? journey.stop : {};
      var planned = swissTime(stop.departure);
      if (planned === null) return;
      var row = document.createElement('tr');
      var time = document.createElement('span');
      time.textContent = clock.format(planned);
      var delay = typeof stop.delay === 'number' && stop.delay > 0 ? stop.delay : 0;
      if (delay) {
        var late = document.createElement('span');
        late.className = 'late';
        late.textContent = ' +' + delay;
        late.setAttribute('aria-label', delay + ' minutes late');
        time.appendChild(late);
      }
      cell(row, time, 'time');
      var badge = document.createElement('span');
      badge.className = 'line';
      badge.textContent = line(journey.category, journey.number);
      cell(row, badge);
      cell(row, text(journey.to));
      var prognosis = stop.prognosis || {};
      cell(row, text(prognosis.platform || stop.platform, 8), prognosis.platform && prognosis.platform !== stop.platform ? 'changed' : '');
      tbody.appendChild(row);
    });
    var name = data && data.station ? text(data.station.name) : select.options[select.selectedIndex].text;
    caption.textContent = 'Next departures from ' + name;
    placeholder.hidden = true;
    table.hidden = false;
    status.textContent = 'Live data from ' + clockSeconds.format(Date.now()) + ' · refreshes every 30 s';
  }

  function load() {
    if (document.hidden) return;
    if (controller) controller.abort();
    controller = new AbortController();
    status.textContent = 'Loading...';
    fetch(API + '?id=' + encodeURIComponent(select.value) + '&limit=8', { signal: controller.signal })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(render)
      .catch(function (e) { if (e.name !== 'AbortError') status.textContent = 'The Swiss timetable service did not answer. Trying again shortly.'; });
  }

  function start() {
    started = true;
    load();
    clearInterval(timer);
    // The service's real-time data changes every 30 seconds; asking more often only adds load.
    timer = setInterval(load, 30000);
  }
  loadButton.addEventListener('click', start);
  select.addEventListener('change', function () { if (started) start(); });
  document.addEventListener('visibilitychange', function () { if (started && !document.hidden) load(); });

  // ---- Stromblick: live price strip -------------------------------------------
  // Reads the hourly data file Stromblick publishes on this same site; no third-party request.
  // Off GitHub Pages (local preview) the file is missing and the strip simply stays hidden.
  var strip = document.querySelector('.strom-live');
  if (strip && window.fetch) {
    var dataUrl = location.hostname.endsWith('github.io') ? '/stromblick/data/de.json' : 'https://ash-oezstzzf.github.io/stromblick/data/de.json';
    var dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
    var clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var ct = function (eur) { return (eur / 10).toFixed(2); };
    var loadStrom = function () {
      fetch(dataUrl).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (d) {
        var p = d && d.price;
        if (!p || !Array.isArray(p.values) || !p.step) return;
        var now = Date.now(), today = dayFmt.format(now), points = [];
        p.values.forEach(function (v, i) {
          var t = (p.start + i * p.step) * 1000;
          if (typeof v === 'number' && dayFmt.format(t) === today) points.push({ t: t, v: v });
        });
        if (points.length < 8) return;
        var current = points.filter(function (q) { return now >= q.t && now < q.t + p.step * 1000; })[0];
        var low = points.reduce(function (a, b) { return b.v < a.v ? b : a; });
        var max = Math.max.apply(null, points.map(function (q) { return q.v; }));
        var min = Math.min(0, low.v);
        var svg = strip.querySelector('svg');
        var w = 240, h = 44, bw = w / points.length, ns = 'http://www.w3.org/2000/svg';
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        points.forEach(function (q, i) {
          var r = document.createElementNS(ns, 'rect');
          var top = h - ((Math.max(0, q.v) - min) / (max - min || 1)) * h;
          r.setAttribute('x', (i * bw).toFixed(2));
          r.setAttribute('width', Math.max(1, bw - 0.6).toFixed(2));
          r.setAttribute('y', top.toFixed(2));
          r.setAttribute('height', Math.max(1, h - top).toFixed(2));
          if (q === current) r.setAttribute('class', 'now');
          else if (q === low) r.setAttribute('class', 'low');
          svg.appendChild(r);
        });
        strip.querySelector('.strom-now').textContent = current ? ct(current.v) + ' ct/kWh' : '–';
        strip.querySelector('.strom-low').textContent = ct(low.v) + ' ct/kWh at ' + clockFmt.format(low.t);
        strip.hidden = false;
      }).catch(function () { /* leave the strip hidden */ });
    };
    if ('IntersectionObserver' in window) {
      var seen = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { seen.disconnect(); loadStrom(); }
      }, { rootMargin: '200px' });
      seen.observe(strip.parentNode);
    } else {
      loadStrom();
    }
  }
})();
