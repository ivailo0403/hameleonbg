/*
  Хамелеон: home hero (sections/hameleon-hero.liquid).
  The room's wall cycles through the "wall colours" until the visitor picks one from the colour
  rail on the right. The label shows the Vitex code when the colour is in the catalogue, and its
  "Поръчайте" link opens the catalogue on that colour. Colours come from assets/hameleon-colors.js.
*/
if (!customElements.get('hameleon-hero')) {
  customElements.define(
    'hameleon-hero',
    class HameleonHero extends HTMLElement {
      connectedCallback() {
        this.nameEl = this.querySelector('[data-hm-wall-name]');
        this.codeEl = this.querySelector('[data-hm-wall-code]');
        this.order = this.querySelector('[data-hm-wall-order]');
        this.swatches = [...this.querySelectorAll('[data-hm-rail]')];

        this.swatches.forEach((swatch) => swatch.addEventListener('click', () => this.pick(swatch)));
        this.initCodeSearch();
        if (this.hasAttribute('data-from-link') && this.fromLink()) return;
        this.startCycle();
      }

      /* Ad landing pages: ?color=0675 in the link paints the wall in that Vitex colour and stops the cycle.
         The calculator on the same page reads the same parameter itself. */
      fromLink() {
        const code = new URLSearchParams(window.location.search).get('color');
        const V = window.Hameleon && window.Hameleon.vitex;
        const found = code && V && window.HameleonColors ? V.find(code) : null;
        if (!found) return false;
        this.style.setProperty('--wall', found.hex);
        this.nameEl.textContent = found.name || found.code;
        this.codeEl.textContent = found.name ? `№ ${found.code}` : '';
        this.setOrderLink(found.code, this.tabOf(found));
        return true;
      }

      /* The catalogue tab a colour lives in: global (default), colourful or motivo. */
      tabOf(color) {
        if (!color) return '';
        if (color.catalogue === 'Motivo') return 'motivo';
        return color.collection === 'Colourful Collection' ? 'colourful' : '';
      }

      setOrderLink(code, tab) {
        const base = this.dataset.catalogueUrl;
        if (!base || !code || !this.order || this.hasAttribute('data-fixed-link')) return;
        const url = new URL(base, window.location.origin);
        url.searchParams.set('color', code);
        if (tab) url.searchParams.set('tab', tab);
        this.order.href = url.pathname + url.search;
      }

      /* Hero "Код в ръката": a typed code or name previews on the wall as soon as it matches, in any
         catalogue (Vitex Global or Colourful, Motivo S-/G-/T-; "220-30" is Colourful 220-30 YR). Search opens the catalogue on that colour; anything
         that does not match opens the catalogue with the text in its search box (?q=). */
      lookup(text) {
        const value = String(text || '').trim();
        if (!value || !window.Hameleon) return null;
        if (/^(ss|gg|tt|s|g|t)\s*-?\s*\d{1,3}$/i.test(value) && window.HameleonMotivo) {
          return window.Hameleon.motivo.find(value);
        }
        const vitex = window.Hameleon.vitex && window.HameleonColors ? window.Hameleon.vitex.findLoose(value) : null;
        /* RAL is searchable too (not a catalogue): "RAL 7016", or a bare 4-digit RAL Classic code no Vitex colour has. */
        return vitex || (window.Hameleon.ral ? window.Hameleon.ral.find(value, /^\d{4}$/.test(value)) : null);
      }

      initCodeSearch() {
        const form = this.querySelector('[data-hm-code-form]');
        if (!form) return;
        const input = form.querySelector('[data-hm-code]');
        const note = this.querySelector('[data-hm-code-found]');
        let timer;
        input.addEventListener('input', () => {
          clearTimeout(timer);
          if (window.Hameleon && window.Hameleon.ral && !window.HameleonRal) window.Hameleon.ral.load().then((data) => data && input.dispatchEvent(new Event('input')));
          timer = setTimeout(() => {
            const found = this.lookup(input.value);
            if (note) note.textContent = '';
            if (!found) return;
            this.stop();
            this.style.setProperty('--wall', found.hex);
            this.nameEl.textContent = found.ral ? found.name || found.code : found.catalogue === 'Motivo' ? found.code : found.name || `№ ${found.code}`;
            this.codeEl.textContent = found.ral ? (found.name ? found.code : '') : found.catalogue === 'Motivo' ? found.name : found.name ? `№ ${found.code}` : '';
            this.swatches.forEach((s) => s.setAttribute('aria-pressed', 'false'));
            this.setOrderLink(found.code, this.tabOf(found));
            const where = found.ral ? `RAL ${found.collection}` : found.catalogue === 'Motivo' ? 'Motivo' : `Vitex ${found.collection}`;
            if (note) note.textContent = `${found.code} от ${where} е на стената. Натиснете »Търси«, за да го поръчате.`;
          }, 180);
        });
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const value = input.value.trim();
          const base = this.dataset.catalogueUrl || form.getAttribute('action');
          const url = new URL(base, window.location.origin);
          const found = this.lookup(value);
          if (found) {
            url.searchParams.set('color', found.code);
            const tab = this.tabOf(found);
            if (tab) url.searchParams.set('tab', tab);
          } else if (value) {
            url.searchParams.set('q', value);
          }
          window.location.href = url.pathname + url.search;
        });
      }

      startCycle() {
        if (!this.swatches.length) return;
        let i = 0;
        const show = () => {
          this.paint(this.swatches[i % this.swatches.length], false);
          i++;
        };
        show();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        /* Skip the colour change while the hero is scrolled away or the tab is hidden: nobody sees it,
           and each change repaints the room. It carries on from the same colour when it is back. */
        this.onScreen = true;
        if ('IntersectionObserver' in window) {
          new IntersectionObserver((entries) => {
            this.onScreen = entries[entries.length - 1].isIntersecting;
          }).observe(this);
        }
        /* The colours start changing on the visitor's first touch, scroll, key or mouse move, or 8 s
           after the page has loaded, whichever comes first. While the page is still loading, every wall
           repaint competes with it (and PageSpeed counts each colour change as the page still loading). */
        const run = () => {
          if (this.timer || this.stopped) return;
          events.forEach((type) => window.removeEventListener(type, run, true));
          this.timer = setInterval(() => {
            if (this.onScreen && !document.hidden) show();
          }, 2800);
        };
        const events = ['pointermove', 'pointerdown', 'touchstart', 'scroll', 'keydown', 'wheel'];
        events.forEach((type) => window.addEventListener(type, run, { capture: true, passive: true }));
        const later = () => setTimeout(run, 8000);
        if (document.readyState === 'complete') later();
        else window.addEventListener('load', later, { once: true });
      }

      stop() {
        this.stopped = true;
        clearInterval(this.timer);
      }

      findByHex(hex) {
        const families = (window.HameleonColors && window.HameleonColors.families) || [];
        const value = String(hex).replace('#', '').toUpperCase();
        for (const family of families) {
          const item = family.items.find((c) => c[2] === value);
          if (item) return { code: String(item[0]), name: item[1] };
        }
        return null;
      }

      pick(swatch) {
        this.stop();
        this.paint(swatch, true);
        if (!this.hasAttribute('data-to-calc')) return;
        const found = this.findByHex(swatch.dataset.hmRail);
        const color = found && window.Hameleon.findColor ? window.Hameleon.findColor(found.code) : null;
        if (color) document.dispatchEvent(new CustomEvent('hameleon:color', { detail: color }));
      }

      paint(swatch, picked) {
        const hex = swatch.dataset.hmRail;
        const found = this.findByHex(hex);
        this.style.setProperty('--wall', hex);
        this.nameEl.textContent = found ? found.name : swatch.dataset.name;
        this.codeEl.textContent = found ? `№ ${found.code}` : '';
        this.swatches.forEach((s) => s.setAttribute('aria-pressed', String(picked && s === swatch)));
        if (found) this.setOrderLink(found.code, '');
      }
    }
  );
}
