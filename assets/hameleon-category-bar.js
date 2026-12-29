/* Хамелеон: category bar + mega panel (sections/hameleon-category-bar.liquid).
   Desktop: hover or click the button; hover a category to show its sub-categories.
   Touch screens 990px+ (tablets in landscape): the first tap on a category shows its sub-categories,
   the second opens it. Phone (< 990px): drawer; a category with sub-categories drills in, "Назад" goes back.
   The panel is not laid out until the visitor first reaches for the bar (.is-cold, see the CSS). */
(() => {
  const DESKTOP = window.matchMedia('(min-width: 990px)');
  const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');
  const hoverMode = () => DESKTOP.matches && FINE.matches;

  document.querySelectorAll('[data-hm-catbar]').forEach((bar) => {
    if (bar.dataset.ready) return;
    bar.dataset.ready = '1';

    const toggle = bar.querySelector('[data-hm-cat-toggle]');
    const card = bar.querySelector('[data-hm-cat-card]');
    const list = bar.querySelector('.hm-catpanel__list');
    const subs = bar.querySelector('.hm-catpanel__subs');
    const mtitle = bar.querySelector('[data-hm-cat-mtitle]');
    const items = [...bar.querySelectorAll('[data-hm-cat-item]')];
    const groups = [...bar.querySelectorAll('[data-hm-cat-group]')];
    let active = items.findIndex((el) => el.classList.contains('is-active'));
    let openTimer;
    let closeTimer;
    let hoverTimer;
    let hoverOpenedAt = 0;

    const warm = () => bar.classList.remove('is-cold');
    bar.addEventListener('pointerenter', warm, { once: true });
    bar.addEventListener('focusin', warm, { once: true });
    bar.addEventListener('touchstart', warm, { once: true, passive: true });

    const activate = (index) => {
      if (index === active) return;
      if (items[active]) items[active].classList.remove('is-active');
      if (groups[active]) groups[active].classList.remove('is-active');
      active = index;
      if (items[index]) items[index].classList.add('is-active');
      if (groups[index]) groups[index].classList.add('is-active');
      if (subs) subs.scrollTop = 0;
      const group = groups[index];
      if (group) group.scrollTop = 0;
    };

    const open = (byHover) => {
      clearTimeout(closeTimer);
      if (bar.classList.contains('is-open')) return;
      if (bar.classList.contains('is-cold')) {
        warm();
        void card?.offsetWidth; // lay the panel out once so its opening transition still runs
      }
      bar.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      if (byHover) hoverOpenedAt = Date.now();
      if (!DESKTOP.matches) document.documentElement.style.overflow = 'hidden';
    };

    const close = () => {
      clearTimeout(openTimer);
      clearTimeout(hoverTimer);
      if (!bar.classList.contains('is-open')) return;
      bar.classList.remove('is-open', 'is-drilled');
      toggle.setAttribute('aria-expanded', 'false');
      document.documentElement.style.overflow = '';
      if (mtitle) mtitle.textContent = mtitle.dataset.default;
    };

    /* A click right after the hover opened the panel keeps it open (it used to close it again). */
    toggle.addEventListener('click', () => {
      if (!bar.classList.contains('is-open')) return open(false);
      if (hoverMode() && Date.now() - hoverOpenedAt < 800) return;
      close();
    });

    // Desktop hover: open after a short pause, close when the pointer leaves the button and the panel.
    [toggle, card].forEach((zone) => {
      if (!zone) return;
      zone.addEventListener('mouseenter', () => {
        if (!hoverMode()) return;
        clearTimeout(closeTimer);
        if (zone === toggle && !bar.classList.contains('is-open')) openTimer = setTimeout(() => open(true), 120);
      });
      zone.addEventListener('mouseleave', () => {
        if (!hoverMode()) return;
        clearTimeout(openTimer);
        closeTimer = setTimeout(close, 280);
      });
    });

    /* Pointer heading for the sub-categories: the categories it crosses on the way do not take over
       (the "diagonal" problem). Same idea as Amazon's menu: wait while it moves towards the right panel. */
    let last = null;
    let prev = null;
    list?.addEventListener('mousemove', (event) => {
      prev = last;
      last = { x: event.clientX, y: event.clientY };
    });
    const headingToSubs = () => {
      if (!prev || !last || !subs) return false;
      const r = subs.getBoundingClientRect();
      const slope = (a, b) => (b.y - a.y) / (b.x - a.x || 0.001);
      const top = { x: r.left, y: r.top - 40 };
      const bottom = { x: r.left, y: r.bottom + 40 };
      return last.x > prev.x && slope(last, top) < slope(prev, top) && slope(last, bottom) > slope(prev, bottom);
    };

    items.forEach((item, index) => {
      const hasSubs = item.hasAttribute('data-has-subs');
      item.addEventListener('mouseenter', () => {
        if (!DESKTOP.matches) return;
        clearTimeout(hoverTimer);
        const delay = headingToSubs() ? 260 : 40;
        hoverTimer = setTimeout(() => {
          if (item.matches(':hover')) activate(index);
        }, delay);
      });
      item.addEventListener('focus', () => {
        if (DESKTOP.matches) activate(index);
      });
      item.addEventListener('click', (event) => {
        if (!hasSubs) return;
        if (DESKTOP.matches) {
          // Touch screen at desktop width: first tap shows the sub-categories, second tap opens the category.
          if (!FINE.matches && active !== index) {
            event.preventDefault();
            activate(index);
          }
          return;
        }
        event.preventDefault();
        activate(index);
        bar.classList.add('is-drilled');
        if (mtitle) mtitle.textContent = groups[index]?.dataset.title || mtitle.dataset.default;
      });
    });

    bar.querySelector('[data-hm-cat-back]')?.addEventListener('click', () => {
      bar.classList.remove('is-drilled');
      if (mtitle) mtitle.textContent = mtitle.dataset.default;
    });

    bar.querySelectorAll('[data-hm-cat-close]').forEach((el) => el.addEventListener('click', close));

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && bar.classList.contains('is-open')) {
        close();
        toggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (bar.classList.contains('is-open') && !bar.contains(event.target)) close();
    });

    /* Back button: the browser can restore this page from its cache with the drawer still open and
       the page locked. Close it whenever the page is shown again. */
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) close();
    });

    DESKTOP.addEventListener('change', close);
  });
})();
