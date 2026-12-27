/* Selected work as a card deck (option 1, "photo deck").
   Reads the plain <article class="work"> list (which stays as the no-JS fallback)
   and turns it into one compact deck: tilted cards stacked behind each other,
   the front card flies off on next, the text slides in fresh, counter 01 / 04.
   Driven by scrolling: the deck pins in place and each stretch of scroll throws
   the front card off to the left (scrolling back up brings it back).
   ← → keys and drag/swipe also work; they just scroll the page to that card. */
(function () {
  const root = document.querySelector('#work .section-body');
  const articles = root ? [...root.querySelectorAll(':scope > article.work')] : [];
  if (articles.length < 2) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pad = n => String(n).padStart(2, '0');
  const n = articles.length;

  // seat for each depth in the stack: [x px, y px, rotate deg, scale]
  const SEATS = [[0, 0, 0, 1], [6, -14, 2.4, 0.955], [-5, -26, -2, 0.915], [3, -36, 1.2, 0.875]];
  const seat = d => SEATS[Math.min(d, SEATS.length - 1)];
  const OFF = [-118, 0, -12, 1];   // where a card goes when it is thrown off (percent x)

  /* ---- build ---- */
  const deck = document.createElement('div');
  deck.className = 'deck';
  deck.tabIndex = 0;
  deck.setAttribute('role', 'region');
  deck.setAttribute('aria-roledescription', 'carousel');
  deck.setAttribute('aria-label', 'Selected work. Use the arrow keys or swipe to switch projects.');

  const stack = document.createElement('div');
  stack.className = 'deck-stack';
  const info = document.createElement('div');
  info.className = 'deck-info';
  info.setAttribute('aria-live', 'polite');

  const cards = articles.map((a, i) => {
    const card = document.createElement('div');
    card.className = 'deck-card';
    card.setAttribute('aria-hidden', i ? 'true' : 'false');
    const tile = a.querySelector('.tile');
    if (tile) card.appendChild(tile);
    stack.appendChild(card);

    const panel = document.createElement('div');
    panel.className = 'deck-panel';
    panel.setAttribute('aria-roledescription', 'slide');
    panel.setAttribute('aria-label', `${i + 1} of ${n}`);
    [...a.children].filter(el => !el.classList.contains('gallery')).forEach(el => panel.appendChild(el));
    info.appendChild(panel);
    return { card, panel };
  });

  const foot = document.createElement('div');
  foot.className = 'deck-foot';
  foot.innerHTML = `
    <p class="deck-count"><span class="deck-cur"><span>01</span></span><span class="deck-of"> / ${pad(n)}</span></p>
    <div class="deck-progress" role="tablist" aria-label="Projects">
      ${cards.map((c, i) => `<button type="button" class="deck-dot" role="tab" aria-label="Project ${i + 1}" aria-selected="${i === 0}" data-go="${i}"><i></i></button>`).join('')}
    </div>`;

  deck.append(stack, info, foot);
  articles.forEach(a => a.remove());
  const track = document.createElement('div');
  track.className = 'deck-track';
  track.appendChild(deck);
  root.appendChild(track);
  document.documentElement.classList.add('has-deck');

  /* ---- state ---- */
  let order = cards.map((_, i) => i);      // order[0] is the front card
  let busy = false;
  const cur = foot.querySelector('.deck-cur');

  function place(c, d, opts = {}) {
    const [x, y, r, s] = seat(d);
    c.card.style.zIndex = String(20 - d);
    c.card.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;
    c.card.style.opacity = d > 3 ? '0' : '1';
    c.card.classList.toggle('is-front', d === 0);
    c.card.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
    if (opts.instant) c.card.style.transition = 'none';
  }
  function layout(instant) { order.forEach((ci, d) => place(cards[ci], d, { instant })); }

  function showText(i, dir) {
    cards.forEach((c, k) => {
      const on = k === i;
      c.panel.classList.toggle('is-active', on);
      c.panel.classList.toggle('from-left', on && dir < 0);
      c.panel.inert = !on;
    });
    foot.querySelectorAll('.deck-dot').forEach((d, k) => d.setAttribute('aria-selected', String(k === i)));
    // roll the counter digits
    const old = cur.firstElementChild, neu = document.createElement('span');
    neu.textContent = pad(i + 1);
    neu.className = dir < 0 ? 'in-down' : 'in-up';
    old.className = dir < 0 ? 'out-down' : 'out-up';
    cur.appendChild(neu);
    setTimeout(() => old.remove(), 420);
  }

  const MS = () => (reduceMotion.matches ? 0 : 420);

  function next(fromX = 0) {
    if (busy) return; busy = true;
    const front = cards[order[0]];
    front.card.classList.add('is-leaving');
    front.card.style.zIndex = '30';          // stays on top while it flies off
    front.card.style.transform = `translate(calc(${OFF[0]}% + ${fromX}px), ${OFF[1]}px) rotate(${OFF[2]}deg) scale(${OFF[3]})`;
    front.card.style.opacity = '0';
    order = order.slice(1).concat(order[0]);
    order.slice(0, -1).forEach((ci, d) => place(cards[ci], d));
    showText(order[0], 1);
    setTimeout(() => {
      front.card.classList.remove('is-leaving');
      place(front, n - 1, { instant: true });
      void front.card.offsetWidth;
      front.card.style.transition = '';
      busy = false;
      pump();
    }, MS());
  }

  function prev() {
    if (busy) return; busy = true;
    const back = cards[order[n - 1]];
    // start the returning card off to the left, then bring it to the front
    back.card.style.transition = 'none';
    back.card.style.zIndex = '30';
    back.card.style.transform = `translate(${OFF[0]}%, ${OFF[1]}px) rotate(${OFF[2]}deg) scale(${OFF[3]})`;
    back.card.style.opacity = '0';
    void back.card.offsetWidth;
    back.card.style.transition = '';
    order = [order[n - 1]].concat(order.slice(0, -1));
    layout();
    showText(order[0], -1);
    setTimeout(() => { busy = false; pump(); }, MS());
  }

  /* ---- scroll drives the deck ---- */
  let target = 0, step = 1, pinTop = 0;
  const current = () => order[0];
  // walk one card at a time toward the card the scroll position asks for
  function pump() {
    if (busy) return;
    if (target > current()) next();
    else if (target < current()) prev();
  }
  function measure() {
    step = Math.round(window.innerHeight * 0.55);                       // scroll distance per card
    const room = window.innerHeight - deck.offsetHeight;
    pinTop = Math.max(16, Math.round(Math.min(room / 2, room - 84)));   // centred, but clear of the floating dock
    deck.style.top = pinTop + 'px';
    track.style.height = (deck.offsetHeight + step * (n - 1)) + 'px';
    onScroll();
  }
  function onScroll() {
    const pinned = pinTop - track.getBoundingClientRect().top;          // how far we have scrolled while pinned
    const t = Math.max(0, Math.min(n - 1, Math.floor(pinned / step + 0.5)));
    if (t !== target) { target = t; pump(); }
  }
  // keys, dots and drag move the page to that card's scroll position; the scroll does the rest
  function goTo(i) {
    i = Math.max(0, Math.min(n - 1, i));
    const y = window.scrollY + track.getBoundingClientRect().top - pinTop + i * step;
    window.scrollTo({ top: y, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }
  const go = dir => goTo(target + dir);
  foot.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goTo(+b.dataset.go)));
  deck.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  /* ---- drag / swipe on the front card ---- */
  let drag = null;
  stack.addEventListener('pointerdown', e => {
    if (busy || e.button !== 0) return;
    const front = cards[order[0]].card;
    if (!front.contains(e.target)) return;
    drag = { x: e.clientX, y: e.clientY, dx: 0, t: performance.now(), id: e.pointerId, card: front, axis: null };
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.axis === 'x') { drag.card.setPointerCapture?.(e.pointerId); drag.card.classList.add('is-dragging'); }
    }
    if (drag.axis !== 'x') return;
    drag.dx = dx;
    drag.card.style.transition = 'none';
    drag.card.style.transform = `translate(${dx}px, ${Math.abs(dx) * -0.04}px) rotate(${dx * 0.035}deg)`;
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    if (d.axis !== 'x') return;
    d.card.classList.remove('is-dragging');
    d.card.style.transition = '';
    const v = d.dx / Math.max(1, performance.now() - d.t);   // px per ms
    place(cards[order[0]], 0);
    if (d.dx < -70 || v < -0.6) go(1);
    else if (d.dx > 70 || v > 0.6) go(-1);
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  // a drag shouldn't also count as a click on the card
  stack.addEventListener('click', e => { if (stack.querySelector('.is-dragging')) e.preventDefault(); }, true);

  layout(true);
  requestAnimationFrame(() => cards.forEach(c => (c.card.style.transition = '')));
  cards.forEach((c, k) => { c.panel.classList.toggle('is-active', k === 0); c.panel.inert = k !== 0; });
  measure();
})();
