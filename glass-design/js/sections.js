/* Experience timeline, skills marquee and education lifeline. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- 3 Experience: the rail fills as you scroll; roles light up as it reaches them ---- */
  (function timeline() {
    const tl = $('#timeline'); if (!tl) return;
    const fill = $('.tl-fill', tl), items = $$('.tl-item', tl), rail = $('.tl-rail', tl);
    function update() {
      const r = rail.getBoundingClientRect(), vh = window.innerHeight;
      const line = vh * 0.62;                                    // the "pen" sits a bit below the middle of the screen
      const p = reduceMotion.matches ? 1 : Math.max(0, Math.min(1, (line - r.top) / r.height));
      fill.style.setProperty('--p', p.toFixed(4));
      const reach = r.top + p * r.height;
      items.forEach(it => {
        const dot = $('.tl-dot', it).getBoundingClientRect();
        it.classList.toggle('on', reduceMotion.matches || dot.top + 4 <= reach + 1);
      });
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();

    items.forEach(it => {
      const btn = $('.tl-more', it), detail = $('.tl-detail', it);
      detail.id = detail.id || 'tl-d-' + Math.random().toString(36).slice(2, 8);
      btn.setAttribute('aria-controls', detail.id);
      btn.addEventListener('click', () => {
        const open = !it.classList.contains('open');
        it.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
        $('span', btn).textContent = open ? 'Less' : 'Details';
        setTimeout(update, 520);                                 // the rail grows with the opened text
      });
    });
  })();

  /* ---- 4 Skills: seamless marquee rows ---- */
  (function marquee() {
    const card = $('.skills-card'); if (!card) return;
    $$('.mq', card).forEach(mq => {
      const row = $('.mq-row', mq);
      $$('li', row).forEach(li => {
        const ic = document.createElement('span');
        ic.className = 'mq-ic'; ic.setAttribute('aria-hidden', 'true');
        ic.textContent = li.textContent.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 2);
        li.prepend(ic);
      });
      const view = document.createElement('div');
      view.className = 'mq-view';
      row.replaceWith(view); view.appendChild(row);
      if (reduceMotion.matches) return;
      // duplicate the chips so the loop has no seam; the copies are hidden from screen readers
      $$('li', row).forEach(li => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); row.appendChild(c); });
      const speed = 28;                                          // px per second, calm
      row.style.setProperty('--dur', (row.scrollWidth / 2 / speed).toFixed(1) + 's');
      row.classList.add('run');
    });
    if (reduceMotion.matches) return;
    // moving content gets a pause button
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mq-toggle'; btn.setAttribute('aria-label', 'Pause skill animation');
    const pauseIcon = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="2.6" height="9" rx="1"/><rect x="7.4" y="1.5" width="2.6" height="9" rx="1"/></svg>';
    const playIcon = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.6-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5z"/></svg>';
    btn.innerHTML = pauseIcon;
    btn.addEventListener('click', () => {
      const paused = card.classList.toggle('paused');
      btn.innerHTML = paused ? playIcon : pauseIcon;
      btn.setAttribute('aria-label', paused ? 'Play skill animation' : 'Pause skill animation');
    });
    card.appendChild(btn);
    // stop the rows while they are off screen
    new IntersectionObserver(([e]) => {
      $$('.mq-row', card).forEach(r => (r.style.animationPlayState = e.isIntersecting ? '' : 'paused'));
    }).observe(card);
  })();

  /* ---- 6 Education: lifeline ruler ---- */
  (function lifeline() {
    const life = $('#lifeline'); if (!life) return;
    const cs = getComputedStyle(life), from = +cs.getPropertyValue('--from'), to = +cs.getPropertyValue('--to');
    const pct = y => ((y - from) / (to - from)) * 100;
    const years = $$('.life-years li', life);
    years.forEach(li => { li.style.left = pct(+li.textContent) + '%'; });
    $$('.life-bar', life).forEach(b => {
      const s = +b.style.getPropertyValue('--s'), e = +b.style.getPropertyValue('--e');
      b.style.left = `calc(${pct(s)}% + ${s === from ? 0 : 2}px)`;
      b.style.width = `calc(${pct(e) - pct(s)}% - ${s === from ? 2 : 4}px)`;
      b.style.marginLeft = '0';
    });
    function highlight(k) {
      $$('.life-bar', life).forEach(b => b.classList.toggle('hot', b.dataset.k === k));
      $$('.life-item', life).forEach(i => i.classList.toggle('hot', i.dataset.k === k));
      const bar = k != null ? $(`.life-bar[data-k="${k}"]`, life) : null;
      const s = bar ? +bar.style.getPropertyValue('--s') : NaN, e = bar ? +bar.style.getPropertyValue('--e') : NaN;
      years.forEach(li => { const y = +li.textContent; li.classList.toggle('hot', y === s || y === e); });
    }
    $$('.life-item', life).forEach(it => {
      it.addEventListener('mouseenter', () => highlight(it.dataset.k));
      it.addEventListener('focus', () => highlight(it.dataset.k));
    });
    life.addEventListener('mouseleave', () => highlight('2'));
    life.addEventListener('focusout', e => { if (!life.contains(e.relatedTarget)) highlight('2'); });
    if (reduceMotion.matches || !('IntersectionObserver' in window)) { life.classList.add('drawn'); highlight('2'); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      life.classList.add('drawn'); io.disconnect();
      setTimeout(() => highlight('2'), 1300);                    // settle on the degree once the bars have drawn
    }, { rootMargin: '0px 0px -20% 0px' });
    io.observe(life);
  })();
})();
