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
        this.setOrderLink(found.code);
        return true;
      }

      setOrderLink(code) {
        const base = this.dataset.catalogueUrl;
        if (!base || !code || this.hasAttribute('data-fixed-link')) return;
        const url = new URL(base, window.location.origin);
        url.searchParams.set('color', code);
        this.order.href = url.pathname + url.search;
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
        this.timer = setInterval(() => {
          if (this.onScreen && !document.hidden) show();
        }, 2800);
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
        clearInterval(this.timer);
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
        if (found) this.setOrderLink(found.code);
      }
    }
  );
}
