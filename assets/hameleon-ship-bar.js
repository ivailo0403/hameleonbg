/* "X € до безплатна доставка" bar. The cart re-renders the bar on every change; this grows the
   stripe from where it was, counts the amount down and throws paint drops when the goal is reached. */
if (!customElements.get('hm-ship-bar')) {
  const KEY = 'hm-ship';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = (cents) =>
    new Intl.NumberFormat('bg-BG', { style: 'currency', currency: 'EUR' }).format(Math.max(cents, 0) / 100);
  const readPrev = () => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY)) || null;
    } catch (e) {
      return window.__hmShip || null;
    }
  };
  const save = (v) => {
    window.__hmShip = v;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(v));
    } catch (e) {}
  };

  customElements.define(
    'hm-ship-bar',
    class extends HTMLElement {
      connectedCallback() {
        const pct = Number(this.dataset.pct) || 0;
        const left = Number(this.dataset.left) || 0;
        const state = this.dataset.state;
        const gift = Number(this.dataset.gift) || 0;
        const prev = readPrev();
        save({ pct, left, state, gift });
        if (reduce) return;

        // Start from the last width (or empty on a fresh visit), then let the CSS transition run.
        const from = prev ? prev.pct : 0;
        this.style.setProperty('--p', from);
        this.getBoundingClientRect();
        requestAnimationFrame(() => this.style.setProperty('--p', pct));

        if (state === 'free' && (!prev || prev.state !== 'free')) this.classList.add('is-celebrate');
        // A new gift level reached: drops from the roller and a pop on the gift card.
        if (gift > 0 && (!prev || (prev.gift || 0) < gift)) this.classList.add('is-celebrate', 'is-gift');

        const out = this.querySelector('.hm-ship__left');
        if (out && prev && prev.left > left && prev.state !== 'free') this.countDown(out, prev.left, left);
      }

      countDown(out, from, to) {
        const final = out.textContent;
        const start = performance.now();
        const step = (now) => {
          const t = Math.min((now - start) / 900, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          out.textContent = t < 1 ? money(Math.round(from + (to - from) * eased)) : final;
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    }
  );
}
