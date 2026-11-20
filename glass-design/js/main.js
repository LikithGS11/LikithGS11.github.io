/* Page wiring: artwork, glass scenes, rotating role, floating dock, reveals, sheet lift. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const T = window.Textures, G = window.Glass;

  $('#year').textContent = new Date().getFullYear();

  /* ---- artwork: work icons and tiles ---- */
  $$('.work-icon[data-sphere]').forEach(img => { img.src = G.snapshot(T.sphere(+img.dataset.sphere), 72); });
  $$('.tile[data-tile]').forEach(fig => {
    const art = T.tile(+fig.dataset.tile), c = document.createElement('canvas');
    c.width = art.width; c.height = art.height; c.getContext('2d').drawImage(art, 0, 0);
    c.setAttribute('aria-hidden', 'true');
    fig.prepend(c);
  });

  /* ---- glass scenes ---- */
  const ringOrder = [0, 1, 13, 12, 3, 5, 9, 7];
  const ring = G.ringScene($('#ring'), $('.hero'), ringOrder.map(T.sphere));

  const sheet = $('#sheet'), fieldCanvas = $('#field'), space = $('#fieldSpace');
  const fieldVisible = () => sheet.getBoundingClientRect().bottom < window.innerHeight + 4;
  const fieldOrder = [2, 6, 11, 4, 8, 10, 0, 1, 13, 12, 3, 5, 9, 7, 6, 2, 4, 11, 10, 8, 1, 13, 0, 5, 12, 9, 3, 7];
  const field = G.fieldScene(fieldCanvas, fieldOrder.map(T.sphere), fieldVisible);

  function onScroll() {
    const bottom = sheet.getBoundingClientRect().bottom, vh = window.innerHeight;
    const lift = Math.max(0, Math.min(1, (vh - bottom) / Math.max(1, space.offsetHeight * 0.6)));
    sheet.style.setProperty('--lift', lift.toFixed(3));
    if (bottom < vh + 4) field.kick();
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---- rotating role under the signature ---- */
  (function roles() {
    const el = $('#role'); if (!el) return;
    const list = el.dataset.roles.split('|'); let i = 0;
    setInterval(() => {
      if (reduceMotion.matches || document.hidden) return;
      el.classList.add('is-out');
      setTimeout(() => {
        i = (i + 1) % list.length; el.textContent = list[i];
        el.classList.remove('is-out'); el.classList.add('is-pre');
        void el.offsetWidth;
        el.classList.remove('is-pre');
      }, 360);
    }, 3000);
  })();

  /* ---- dock ---- */
  (function dock() {
    const nav = $('#dock'), panels = $$('.dock-panel', nav), openers = $$('[data-open]', nav);
    function show(view, focus) {
      nav.dataset.view = view;
      openers.forEach(b => b.setAttribute('aria-expanded', String(b.dataset.open === view)));
      panels.forEach(p => { p.inert = p.dataset.panel !== view; });
      if (view === 'bar') {
        nav.style.removeProperty('--dw'); nav.style.setProperty('--dh', '52px'); nav.style.setProperty('--dr', '26px');
        if (focus) $(`[data-open="${focus}"]`, nav)?.focus({ preventScroll: true });
      } else {
        const p = panels.find(p => p.dataset.panel === view);
        nav.style.setProperty('--dw', p.offsetWidth + 'px'); nav.style.setProperty('--dh', p.offsetHeight + 'px'); nav.style.setProperty('--dr', '24px');
        p.querySelector('a, button')?.focus({ preventScroll: true });
      }
    }
    openers.forEach(b => b.addEventListener('click', e => { e.stopPropagation(); show(b.dataset.open); }));
    $$('[data-back]', nav).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); show('bar', nav.dataset.view); }));
    $$('[data-panel="sections"] a', nav).forEach(a => a.addEventListener('click', () => show('bar')));
    $$('[data-panel="socials"] a', nav).forEach(a => a.addEventListener('click', () => setTimeout(() => show('bar'), 150)));
    $('[data-home]', nav).addEventListener('click', e => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      history.replaceState(null, '', location.pathname);
    });
    document.addEventListener('click', e => { if (nav.dataset.view !== 'bar' && !nav.contains(e.target)) show('bar'); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.dataset.view !== 'bar') show('bar', nav.dataset.view); });
  })();

  /* ---- light / dark ---- */
  (function theme() {
    const btn = $('[data-theme-toggle]'); if (!btn) return;
    const root = document.documentElement, sys = window.matchMedia('(prefers-color-scheme: dark)');
    const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : sys.matches;
    const label = () => btn.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode');
    btn.addEventListener('click', () => {
      const next = isDark() ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (e) {}
      label();
    });
    sys.addEventListener('change', label);
    label();
  })();

  /* ---- reveals ---- */
  const targets = $$('.section-title, .section-body > p, .work, .deck, .rows > *, .folders');
  targets.forEach(el => el.classList.add('reveal'));
  if ('IntersectionObserver' in window && !reduceMotion.matches) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(el => io.observe(el));
  } else targets.forEach(el => el.classList.add('in'));

  /* ---- start: wait briefly for the signature font so it writes in once ---- */
  const go = () => { if (document.body.classList.contains('ready')) return; document.body.classList.add('ready'); ring.restart(); };
  (document.fonts && document.fonts.load ? document.fonts.load('68px "Mrs Saint Delafield"') : Promise.resolve()).then(go, go);
  setTimeout(go, 1200);
})();
