/*
  Хамелеон: paint calculator (snippets/hameleon-paint-calc.liquid).
  litres = area × coats ÷ (m² per litre), then the mix of the product's pack sizes
  (plaster: always 1 coat, plus 1 coat of primer tinted to the plaster's formula, from Theme settings)
  that costs the least when the sizes have prices (least left over, then fewest packs, without prices).
  The colour comes from a "hameleon:color" event on document ({ code, name, hex, catalogue, image })
  or from ?color= in the address. "Add to cart" posts one line per pack size, each carrying the colour.
*/
window.Hameleon = window.Hameleon || {};

/* The tin markup from snippets/hameleon-paint-tin.liquid; keep them in step. */
window.Hameleon.tinHTML = (name, size, color) => {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const words = String(name || '').trim().split(/\s+/);
  const brand = words.length > 1 ? words[0] : 'Vitex';
  const rest = words.length > 1 ? words.slice(1).join(' ') : name;
  return (
    `<span class="hm-tin"${color ? ` style="--tin: ${esc(color)};"` : ''} aria-hidden="true">` +
    '<span class="hm-tin__handle"></span><span class="hm-tin__lid"></span><span class="hm-tin__body">' +
    `<span class="hm-tin__brand">${esc(brand)}</span><span class="hm-tin__name">${esc(rest)}</span>` +
    (size ? `<span class="hm-tin__size">${esc(size)}</span>` : '') +
    '<span class="hm-tin__wave"></span></span></span>'
  );
};

/* Analytics: sends a custom event to Shopify's customer events (Settings → Customer events), where a
   custom pixel can pass it on to Meta and Google. Events: hameleon_calculation, hameleon_call, hameleon_directions… */
window.Hameleon.track =
  window.Hameleon.track ||
  ((name, data) => {
    try {
      if (window.Shopify && window.Shopify.analytics && window.Shopify.analytics.publish) window.Shopify.analytics.publish(`hameleon_${name}`, data || {});
    } catch (e) {
      /* analytics must never break the page */
    }
  });

/* Any paint can be bought white, without tinting. */
window.Hameleon.whiteColor =
  window.Hameleon.whiteColor || { code: 'Бяла', name: 'без тониране', hex: '#FFFFFF', catalogue: 'Без тониране', white: true };

/* Finds a colour by code in Vitex Global, Vitex Colourful or Motivo (assets/hameleon-colors.js). prefer: 'colourful' for codes both Vitex collections share. */
window.Hameleon.findColor = (code, prefer) => {
  const value = String(code || '').trim();
  if (!value) return null;
  if (/^[sgt]/i.test(value) && window.Hameleon.motivo) return window.Hameleon.motivo.find(value, '', '');
  if (window.Hameleon.vitex && window.HameleonColors) return window.Hameleon.vitex.findLoose(value, prefer);
  return null;
};

if (!customElements.get('hameleon-paint-calc')) {
  customElements.define(
    'hameleon-paint-calc',
    class HameleonPaintCalc extends HTMLElement {
      connectedCallback() {
        this.areaInput = this.querySelector('[data-area]');
        this.bar = this.bar || this.querySelector('[data-r-bar]');
        this.color = null;
        this.combo = [];

        this.querySelectorAll('[data-product]').forEach((input) => {
          const holder = input.closest('label');
          const label = holder ? holder.querySelector('[data-coverage-label]') : this.querySelector('[data-this-coverage]');
          const packL = this.num(input.dataset.packL);
          const packSqm = this.num(input.dataset.packSqm);
          if (label && packL && packSqm) label.textContent = `${this.format(packSqm / packL)} м²/л${holder ? '' : ' с една ръка'}`;
          /* On a product page the variants decide the sizes (e.g. "1 л", "3 л", "9 л"); a calculator block's list is the fallback. */
          const variantSizes = holder ? [] : [...new Set(this.variantsOf(input).map((v) => this.litresIn(v.title)).filter((n) => n > 0))];
          if (variantSizes.length) {
            input.dataset.sizes = variantSizes.join(',');
          } else if (!String(input.dataset.sizes || '').trim()) {
            const sizes = this.variantsOf(input)
              .map((v) => this.litresIn(v.title))
              .filter((n) => n > 0);
            input.dataset.sizes = [...new Set(sizes)].join(',');
          }
          input.dataset.sizesAll = input.dataset.sizes;
          /* Sizes sold only in white (e.g. Vito 15 л) are never tinted, so a tinted paint leaves them out (white mode keeps them). */
          const white = String(input.dataset.whiteSizes || '')
            .split(',')
            .map((s) => this.num(s))
            .filter((n) => n > 0);
          if (white.length && input.dataset.tintable !== 'false') {
            const tinted = String(input.dataset.sizes)
              .split(',')
              .map((s) => this.num(s))
              .filter((n) => n > 0 && !white.includes(n));
            if (tinted.length) input.dataset.sizes = tinted.join(',');
          }
        });

        this.addEventListener('change', (event) => {
          if (event.target.matches('[data-cat]')) this.showCategory(event.target.value);
          if (event.target.matches('[data-room]')) return this.roomArea();
          this.update();
          this.trackOnce();
        });
        this.addEventListener('input', (event) => {
          if (event.target.matches('[data-room]')) this.roomArea();
          if (event.target === this.areaInput) this.update();
          this.trackOnce();
        });
        this.querySelectorAll('[data-area-step]').forEach((button) =>
          button.addEventListener('click', () => {
            const next = Math.max(1, Math.round(this.num(this.areaInput.value)) + parseInt(button.dataset.areaStep, 10) * 5);
            this.areaInput.value = next;
            this.update();
            this.trackOnce();
          })
        );
        this.querySelector('[data-r-add]').addEventListener('click', () => this.addToCart());
        const viber = this.querySelector('[data-r-viber]');
        if (viber) viber.addEventListener('click', () => this.orderByViber(viber));
        this.querySelector('[data-r-color-link]').addEventListener('click', (event) => this.pickColor(event));
        this.querySelector('[data-r-pick]').addEventListener('click', (event) => this.pickColor(event));
        /* "С цвят / Бяла": any paint can go white; switching back brings the last colour. */
        this.querySelectorAll('[data-r-mode-btn]').forEach((button) =>
          button.addEventListener('click', () => {
            if (button.dataset.rModeBtn === 'white') {
              document.dispatchEvent(new CustomEvent('hameleon:color', { detail: window.Hameleon.whiteColor }));
            } else if (this.color && this.color.white) {
              if (this.lastTint) document.dispatchEvent(new CustomEvent('hameleon:color', { detail: this.lastTint }));
              else this.setColor(null);
            }
          })
        );

        document.addEventListener('hameleon:color', (event) => this.setColor(event.detail));

        const params = new URLSearchParams(window.location.search);
        if (params.get('area')) this.areaInput.value = params.get('area');
        if (params.get('coats')) {
          const coats = this.querySelector(`[data-coats][value="${params.get('coats')}"]`);
          if (coats) coats.checked = true;
        }
        if (params.get('paint')) {
          const wanted = params.get('paint').toLowerCase();
          const match = [...this.querySelectorAll('[data-product]')].find((p) => p.dataset.name.toLowerCase() === wanted);
          if (match) {
            const cat = this.querySelector(`[data-cat][value="${match.dataset.catValue}"]`);
            if (cat) cat.checked = true;
            this.showCategory(match.dataset.catValue);
            match.checked = true;
          }
        }
        if (!this.querySelector('[data-product]:checked')) {
          const first =
            this.querySelector('[data-product-cat]:not([hidden]) [data-product]:not([data-tintable="false"])') ||
            this.querySelector('[data-product-cat]:not([hidden]) [data-product]');
          if (first) first.checked = true;
        }
        const fromPage = window.Hameleon.currentColor || window.Hameleon.findColor(params.get('color'), params.get('tab'));
        if (fromPage) this.color = fromPage;
        this.update();
        this.revealProduct();
        this.watchBar();
      }

      /* Phones: the paints are a swipe row; scroll it (not the page) so the chosen one is in view. */
      revealProduct() {
        const row = this.querySelector('.hm-pc__products');
        const card = this.querySelector('[data-product]:checked')?.closest('.hm-pc__product');
        if (!row || !card || row.scrollWidth <= row.clientWidth) return;
        const left = card.offsetLeft - row.offsetLeft;
        if (left < row.scrollLeft || left + card.offsetWidth > row.scrollLeft + row.clientWidth) {
          row.scrollTo({ left: Math.max(0, left - 16), behavior: 'auto' });
        }
      }

      /* The phone bar shows while the form is on screen and the result is not. */
      watchBar() {
        const bar = this.bar;
        if (!bar || !('IntersectionObserver' in window)) return;
        /* Moved to <body> so no animated (transformed) parent can pin it inside the section. */
        document.body.appendChild(bar);
        const result = this.querySelector('.hm-pc__result');
        bar.querySelector('[data-bar-go]').addEventListener('click', () => result.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        const observer = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.target === result) this.resultInView = entry.isIntersecting;
            else this.formInView = entry.isIntersecting;
          });
          this.toggleBar();
        });
        observer.observe(this.querySelector('.hm-pc__form'));
        observer.observe(result);
      }

      num(value) {
        return parseFloat(String(value || '').replace(',', '.')) || 0;
      }

      showCategory(cat) {
        const row = this.querySelector('.hm-pc__products');
        if (row) row.scrollLeft = 0;
        let firstShown = null;
        this.querySelectorAll('[data-product-cat]').forEach((label) => {
          const match = label.dataset.productCat === cat;
          label.hidden = !match;
          const input = label.querySelector('input');
          if (!match) input.checked = false;
          else if (!firstShown || (firstShown.dataset.tintable === 'false' && input.dataset.tintable !== 'false')) firstShown = input;
        });
        if (firstShown && !this.querySelector('[data-product]:checked')) firstShown.checked = true;
      }

      roomArea() {
        const v = (key) => this.num(this.querySelector(`[data-room="${key}"]`).value);
        const l = v('l');
        const w = v('w');
        const h = v('h');
        const openings = v('o');
        const ceiling = this.querySelector('[data-room="c"]').checked;
        const out = this.querySelector('[data-room-out]');
        if (!l || !w || !h) {
          out.textContent = 'Въведете дължина, ширина и височина.';
          return;
        }
        const walls = 2 * (l + w) * h;
        const area = Math.max(1, Math.round(walls - openings * 1.8 + (ceiling ? l * w : 0)));
        this.areaInput.value = area;
        out.innerHTML = `Стени ${this.format(walls)} м²${ceiling ? ` + таван ${this.format(l * w)} м²` : ''}${openings ? `, без ${openings} отвора` : ''} = <strong>${area} м²</strong>`;
        this.update();
      }

      setColor(color) {
        this.color = color || null;
        if (color && !color.white) this.lastTint = color;
        /* A Motivo colour belongs to one base: switch the calculator to that plaster (S → Silver, G → Gold, T → Titanium). */
        if (color && color.base) {
          const current = this.querySelector('[data-product]:checked');
          if (!current || this.baseFor(current) !== color.base) {
            const match = [...this.querySelectorAll('[data-product]')].find((p) => p.dataset.catValue === 'plaster' && this.baseFor(p) === color.base);
            if (match) {
              const cat = this.querySelector('[data-cat][value="plaster"]');
              if (cat) cat.checked = true;
              this.showCategory('plaster');
              this.querySelectorAll('[data-product]').forEach((p) => (p.checked = p === match));
            }
          }
        }
        /* A Vitex colour while a plaster is chosen: back to paint for walls (the list page only; a product page has one product). */
        if (color && !color.base && !color.white && !color.custom && color.catalogue === 'Vitex') {
          const current = this.querySelector('[data-product]:checked');
          const interior = this.querySelector('[data-cat][value="interior"]');
          if (current && current.dataset.catValue === 'plaster' && interior) {
            interior.checked = true;
            this.querySelectorAll('[data-product]').forEach((p) => (p.checked = false));
            this.showCategory('interior');
          }
        }
        this.update();
        this.revealProduct();
      }

      /* silver, gold or titanium for a Motivo plaster, from its name. */
      baseFor(product) {
        return product && product.dataset.catValue === 'plaster' && window.Hameleon.motivo ? window.Hameleon.motivo.baseOf(product.dataset.name) : '';
      }

      /* Which catalogue fits the chosen product: plasters use Motivo, paints use Vitex. */
      catalogueFor(product) {
        if (product && product.dataset.catalogue) return product.dataset.catalogue;
        return product && product.dataset.catValue === 'plaster' ? 'Motivo' : 'Vitex';
      }

      pickColor(event) {
        const product = this.querySelector('[data-product]:checked');
        const catalogue = this.catalogueFor(product);
        if (this.hasAttribute('data-in-catalogue')) {
          event.preventDefault();
          document.dispatchEvent(new CustomEvent('hameleon:open-catalogue', { detail: { catalogue, base: this.baseFor(product) } }));
          return;
        }
        const base = this.dataset.catalogueUrl;
        if (!base || base === '#') return;
        event.preventDefault();
        const url = new URL(base, window.location.origin);
        if (product) url.searchParams.set('paint', product.dataset.name);
        url.searchParams.set('area', this.num(this.areaInput.value));
        const coats = this.querySelector('[data-coats]:checked');
        if (coats) url.searchParams.set('coats', coats.value);
        if (catalogue === 'Motivo') url.searchParams.set('tab', 'motivo');
        if (this.baseFor(product)) url.searchParams.set('base', this.baseFor(product));
        window.location.href = url.toString();
      }

      variantsOf(product) {
        try {
          return JSON.parse((product && product.dataset.variants) || '[]');
        } catch (e) {
          return [];
        }
      }

      /* One "calculation" event per page view, after the visitor has changed something and paused. */
      trackOnce() {
        if (this.tracked) return;
        clearTimeout(this.trackTimer);
        this.trackTimer = setTimeout(() => {
          if (this.tracked) return;
          this.tracked = true;
          /* The landing page ticks off its "Количество" step. */
          document.dispatchEvent(new CustomEvent('hameleon:calc-done'));
          const product = this.querySelector('[data-product]:checked');
          window.Hameleon.track('calculation', {
            paint: product ? product.dataset.name : '',
            area: this.num(this.areaInput.value),
            color: this.color ? this.color.code : '',
            page: window.location.pathname,
          });
        }, 1500);
      }

      /* The pack size in litres written in a variant title, e.g. "9 л", "0,905 L", "905 мл". */
      litresIn(title) {
        const m = String(title).replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(мл|ml|л|l|кг|kg)?/i);
        if (!m) return 0;
        let value = parseFloat(m[1]);
        if (m[2] && /^(мл|ml)$/i.test(m[2])) value /= 1000;
        return value;
      }

      /* Matches a pack size (litres) to a variant whose title holds that size. */
      variantFor(variants, size) {
        return variants.find((v) => {
          const value = this.litresIn(v.title);
          return value > 0 && Math.abs(value - size) < 0.01;
        });
      }

      update() {
        const product = this.querySelector('[data-product]:checked');
        const area = this.num(this.areaInput.value);
        const plaster = Boolean(product && product.dataset.catValue === 'plaster');
        /* The plaster primer also goes on in one coat. */
        const oneCoat = plaster || Boolean(product && product.hasAttribute('data-one-coat'));
        this.lockCoats(oneCoat);
        const coatsInput = this.querySelector('[data-coats]:checked');
        const coats = oneCoat ? 1 : coatsInput ? parseInt(coatsInput.value, 10) : 2;
        const contents = this.querySelectorAll('[data-r-content]');
        const detail = this.querySelector('[data-r-detail]');
        const tintable = product && product.dataset.tintable !== 'false';
        const catalogue = this.catalogueFor(product);
        const base = this.baseFor(product);
        const color =
          this.color && (this.color.custom || (this.color.white && catalogue === 'Vitex') || (this.color.catalogue === catalogue && (!base || !this.color.base || this.color.base === base))) ? this.color : null;

        this.renderColor(product, tintable, color, catalogue);
        const mode = this.querySelector('[data-r-mode]');
        mode.hidden = !(product && tintable && catalogue === 'Vitex');
        const white = Boolean(color && color.white);
        mode.querySelectorAll('[data-r-mode-btn]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.rModeBtn === 'white') === white)));
        this.querySelector('[data-r-tin]').innerHTML = window.Hameleon.tinHTML(
          product ? product.dataset.name : 'Vitex',
          '',
          tintable ? (color && color.hex ? color.hex : 'var(--hm-gradient)') : '#E4E8E6'
        );
        this.style.setProperty('--pc-glow', color && color.hex ? `${color.hex}88` : '');

        const sizes = product ? this.sizesFor(product, !tintable || Boolean(color && color.white)) : [];
        const packL = product ? this.num(product.dataset.packL) : 0;
        const packSqm = product ? this.num(product.dataset.packSqm) : 0;

        if (!product || area <= 0 || !packL || !packSqm || !sizes.length) {
          contents.forEach((el) => (el.hidden = true));
          this.combo = [];
          this.primerCombo = [];
          this.baseCombo = [];
          this.querySelector('[data-r-primer]').hidden = true;
          this.querySelector('[data-r-base]').hidden = true;
          this.querySelector('[data-r-litres]').textContent = '0';
          detail.textContent = product ? 'Въведете площта в м².' : 'Изберете боя и площ.';
          this.renderActions(product, tintable, color);
          this.barReady = false;
          this.toggleBar();
          return;
        }

        const totalArea = area * coats;
        const litres = totalArea / (packSqm / packL);
        const combo = this.packs(litres, sizes, this.prices(product, sizes));
        const total = combo.reduce((sum, p) => sum + p.count * p.size, 0);
        this.combo = combo;

        const primerLitres = plaster ? this.renderPrimer(area, tintable, color) : 0;
        if (!plaster) {
          this.primerCombo = [];
          this.querySelector('[data-r-primer]').hidden = true;
        }
        /* Paint (not plaster, not a primer page) can take an optional untinted primer, unticked by default. */
        const baseLitres = !plaster && !oneCoat ? this.renderBasePrimer(area) : 0;
        if (plaster || oneCoat) {
          this.baseCombo = [];
          this.querySelector('[data-r-base]').hidden = true;
        }
        detail.textContent = plaster
          ? `${product.dataset.name} · ${this.format(area)} м² × 1 ръка · нужни ${this.format(litres)} л мазилка${primerLitres ? ` + ${this.format(primerLitres)} л грунд` : ''}`
          : `${product.dataset.name} · ${this.format(area)} м² × ${coats} ${coats === 1 ? 'ръка' : 'ръце'} · нужни ${this.format(litres)} л${baseLitres ? ` + ${this.format(baseLitres)} л грунд` : ''}`;
        this.animate(this.querySelector('[data-r-litres]'), total);

        const ratio = Math.min(litres / total, 1);
        this.querySelector('[data-r-use-bar]').style.width = `${Math.round(ratio * 100)}%`;
        this.querySelector('[data-r-use]').textContent = `Използвате ${Math.round(ratio * 100)}% от купената ${plaster ? 'мазилка' : product.hasAttribute('data-one-coat') ? 'опаковка' : 'боя'}`;

        const tinColor = tintable ? (color && color.hex ? color.hex : '#19A54A') : '#E4E8E6';
        this.querySelector('[data-r-packs]').innerHTML = combo
          .map(
            (p, i) =>
              `<li class="hm-pc__pack" style="animation-delay: ${i * 0.08}s">${window.Hameleon.tinHTML(product.dataset.name, '', tinColor)}<strong>${p.count} ×</strong><span>${this.size(p.size)}</span></li>`
          )
          .join('');
        contents.forEach((el) => (el.hidden = false));

        this.renderPrice(product, combo);
        this.renderActions(product, tintable, color);
        this.renderBar(total, combo);
      }

      /* The product's pack sizes, largest first. white: sizes sold only untinted count too. Sold-out sizes are left out while another size is in stock. */
      sizesFor(product, white) {
        const list = String((white && product.dataset.sizesAll) || product.dataset.sizes || '')
          .split(',')
          .map((s) => this.num(s))
          .filter((n) => n > 0)
          .sort((a, b) => b - a);
        const variants = this.variantsOf(product);
        const inStock = list.filter((size) => {
          const v = this.variantFor(variants, size);
          return !v || v.available !== false;
        });
        return inStock.length ? inStock : list;
      }

      /* Price in cents for each size, or null when any size has no price yet (then the least-left-over rule decides). */
      prices(product, sizes) {
        const variants = this.variantsOf(product);
        const out = sizes.map((size) => {
          const v = this.variantFor(variants, size);
          return v && v.price > 0 ? v.price : 0;
        });
        return out.every((c) => c > 0) ? out : null;
      }

      /* Phones: a bar at the bottom with the answer while the visitor is still filling in the form. */
      renderBar(total, combo) {
        const bar = this.bar;
        if (!bar) return;
        const packs = combo.reduce((sum, p) => sum + p.count, 0);
        const price = this.querySelector('[data-r-price]');
        const priceText = price && !price.hidden ? price.querySelector('strong').textContent : '';
        bar.querySelector('[data-bar-text]').innerHTML =
          `<strong>${this.format(total)} л</strong> · ${packs} ${packs === 1 ? 'опаковка' : 'опаковки'}${priceText ? ` · ${priceText}` : ''}`;
        this.barReady = combo.length > 0;
        this.toggleBar();
      }

      toggleBar() {
        const bar = this.bar;
        if (!bar) return;
        const show = Boolean(this.barReady && this.formInView && !this.resultInView);
        bar.hidden = !show;
      }

      /* Plaster goes on in one coat only: lock the coats to 1 and swap the hints; paint gets its last choice back. */
      lockCoats(plaster) {
        const inputs = [...this.querySelectorAll('[data-coats]')];
        if (plaster && !this.coatsLocked) {
          const current = this.querySelector('[data-coats]:checked');
          this.paintCoats = current ? current.value : '2';
          this.coatsLocked = true;
        } else if (!plaster && this.coatsLocked) {
          this.coatsLocked = false;
          const back = inputs.find((i) => i.value === this.paintCoats);
          if (back) back.checked = true;
        }
        inputs.forEach((input) => {
          if (plaster) input.checked = input.value === '1';
          input.disabled = plaster && input.value !== '1';
          input.closest('label')?.classList.toggle('is-disabled', input.disabled);
        });
        this.querySelectorAll('[data-coats-hint]').forEach((el) => (el.hidden = (el.dataset.coatsHint === 'plaster') !== plaster));
        this.querySelectorAll('[data-r-warn]').forEach((el) => (el.hidden = (el.dataset.rWarn === 'plaster') !== plaster));
      }

      /* One coat of primer, tinted to the plaster's formula, under the plaster. Returns the litres needed. */
      renderPrimer(area, tintable, color) {
        const box = this.querySelector('[data-r-primer]');
        const primer = this.querySelector('[data-primer]');
        const packL = primer ? this.num(primer.dataset.packL) : 0;
        const packSqm = primer ? this.num(primer.dataset.packSqm) : 0;
        const sizes = primer
          ? String(primer.dataset.sizes || '')
              .split(',')
              .map((s) => this.num(s))
              .filter((n) => n > 0)
              .sort((a, b) => b - a)
          : [];
        if (!packL || !packSqm || !sizes.length) {
          box.hidden = true;
          this.primerCombo = [];
          return 0;
        }
        const litres = area / (packSqm / packL);
        const combo = this.packs(litres, sizes, this.prices(primer, sizes));
        /* Unticked by default: the visitor ticks it to add the tinted primer with the plaster. */
        const toggle = this.querySelector('[data-r-primer-on]');
        const on = Boolean(toggle && toggle.checked);
        box.classList.toggle('is-off', !on);
        this.primerCombo = on ? combo : [];
        const tin = tintable && color && color.hex ? color.hex : '#B9975B';
        this.querySelector('[data-r-primer-packs]').innerHTML = combo
          .map((p, i) => `<li class="hm-pc__pack" style="animation-delay: ${i * 0.08}s">${window.Hameleon.tinHTML('Vitex Грунд', '', tin)}<strong>${p.count} ×</strong><span>${this.size(p.size)}</span></li>`)
          .join('');
        const variants = this.variantsOf(primer);
        const linked = combo.every((p) => this.variantFor(variants, p.size));
        this.querySelector('[data-r-primer-note]').textContent = !on
          ? `По желание: ${primer.dataset.name}, тониран в цвета на мазилката. Мазилката се полага върху една ръка грунд в същия цвят: отметнете, ако нямате такъв.`
          : linked
            ? `${primer.dataset.name}: тонираме го в същия цвят и го добавяме в количката заедно с мазилката.`
            : `${primer.dataset.name}: тонираме го в същия цвят в магазина. Ще го добавим към поръчката при потвърждението.`;
        box.hidden = false;
        return on ? litres : 0;
      }

      /* Optional untinted primer before painting (e.g. Vitex Primer 100% Acrylic): one coat, only when ticked. Returns the litres. */
      renderBasePrimer(area) {
        const box = this.querySelector('[data-r-base]');
        const primer = this.querySelector('[data-base-primer]');
        const packL = primer ? this.num(primer.dataset.packL) : 0;
        const packSqm = primer ? this.num(primer.dataset.packSqm) : 0;
        const sizes = primer
          ? String(primer.dataset.sizes || '')
              .split(',')
              .map((s) => this.num(s))
              .filter((n) => n > 0)
              .sort((a, b) => b - a)
          : [];
        const variants = primer ? this.variantsOf(primer) : [];
        const litres = packL && packSqm ? area / (packSqm / packL) : 0;
        const combo = litres ? this.packs(litres, sizes, this.prices(primer, sizes)) : [];
        /* Only offered when the primer can actually go in the cart. */
        if (!combo.length || !combo.every((p) => this.variantFor(variants, p.size))) {
          box.hidden = true;
          this.baseCombo = [];
          return 0;
        }
        const toggle = this.querySelector('[data-r-base-on]');
        const on = Boolean(toggle && toggle.checked);
        box.classList.toggle('is-off', !on);
        this.baseCombo = on ? combo : [];
        this.querySelector('[data-r-base-packs]').innerHTML = combo
          .map((p, i) => `<li class="hm-pc__pack" style="animation-delay: ${i * 0.08}s">${window.Hameleon.tinHTML('Vitex Грунд', '', '#E4E8E6')}<strong>${p.count} ×</strong><span>${this.size(p.size)}</span></li>`)
          .join('');
        this.querySelector('[data-r-base-note]').textContent = on
          ? `${primer.dataset.name}: нетониран, разрежда се 1:4 с вода, около ${this.format(packSqm / packL)} м²/л. Добавяме го в количката заедно с боята.`
          : `По желание: ${primer.dataset.name} за нови, гипсирани или силно попиващи стени. Разрежда се 1:4 с вода.`;
        box.hidden = false;
        return on ? litres : 0;
      }

      renderColor(product, tintable, color, catalogue) {
        const box = this.querySelector('[data-r-color]');
        const chip = this.querySelector('[data-r-color-chip]');
        const name = this.querySelector('[data-r-color-name]');
        const link = this.querySelector('[data-r-color-link]');
        box.hidden = !product;
        this.querySelector('.hm-pc__color-label').textContent = tintable && color && color.white ? 'Цвят · без тониране' : 'Цвят';
        if (!tintable) {
          chip.style.background = '#F4F4F0';
          name.textContent = 'Бяла, без тониране';
          link.hidden = true;
          return;
        }
        link.hidden = false;
        if (color && color.ral) {
          chip.style.background = color.hex;
          name.textContent = window.Hameleon.ral.label(color);
          link.textContent = 'Смени';
        } else if (color && color.custom) {
          chip.style.background = window.Hameleon.customSwatch || '#F4F4F0';
          name.textContent = `„${color.code}“ · друг каталог`;
          link.textContent = 'Смени';
        } else if (color && color.white) {
          chip.style.background = '#FFFFFF';
          name.textContent = 'Бяла';
          link.textContent = 'Тонирай';
        } else if (color) {
          chip.style.background = color.image ? `center / cover url("${String(color.image).replace('/hm-mz-', '/hm-mzt-')}")` : color.hex;
          name.textContent = `${color.code} · ${color.name || `Vitex ${color.collection}`}`;
          link.textContent = 'Смени';
        } else {
          chip.style.background = '';
          const base = this.baseFor(product) && window.Hameleon.motivo.base(this.baseFor(product));
          name.textContent = catalogue === 'Motivo' && base ? `Не е избран (${base.prefix}-…)` : 'Не е избран';
          link.textContent = 'Изберете';
        }
      }

      renderPrice(product, combo) {
        const el = this.querySelector('[data-r-price]');
        const variants = this.variantsOf(product);
        let cents = 0;
        for (const p of combo) {
          const v = this.variantFor(variants, p.size);
          if (!v) {
            el.hidden = true;
            return;
          }
          cents += v.price * p.count;
        }
        const primer = this.querySelector('[data-primer]');
        const primerVariants = primer ? this.variantsOf(primer) : [];
        for (const p of this.primerCombo || []) {
          const v = this.variantFor(primerVariants, p.size);
          if (v) cents += v.price * p.count;
        }
        const basePrimerVariants = this.variantsOf(this.querySelector('[data-base-primer]'));
        for (const p of this.baseCombo || []) {
          const v = this.variantFor(basePrimerVariants, p.size);
          if (v) cents += v.price * p.count;
        }
        el.innerHTML = `<span>Ориентировъчна цена</span><strong>${(cents / 100).toLocaleString('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</strong>`;
        el.hidden = !cents;
      }

      renderActions(product, tintable, color) {
        const add = this.querySelector('[data-r-add]');
        const pick = this.querySelector('[data-r-pick]');
        const link = this.querySelector('[data-r-link]');
        const variants = product ? this.variantsOf(product) : [];
        const canBuy = this.combo.length > 0 && this.combo.every((p) => this.variantFor(variants, p.size));
        const needsColor = tintable && !color;

        add.hidden = !(canBuy && !needsColor);
        /* "Поръчайте във Viber": the same order as a ready message to the store, for people who'd rather write than check out. */
        const viber = this.querySelector('[data-r-viber]');
        if (viber) viber.hidden = !(this.combo.length && !needsColor);
        pick.hidden = !(needsColor && this.combo.length);
        /* Paint (not plaster) can also go in white, without a colour. */
        if (product && product.dataset.url) {
          /* The chosen colour goes along, so the product page opens with it already picked. */
          const url = new URL(product.dataset.url, window.location.origin);
          if (tintable && color && !color.white) {
            url.searchParams.set('color', color.code);
            if (color.custom) url.searchParams.set('custom', '1');
            else url.searchParams.set('tab', color.collection ? window.Hameleon.vitex.collection(color.collection).key : 'motivo');
          }
          link.href = url.pathname + url.search;
          link.hidden = false;
        } else {
          link.hidden = true;
        }
        this.querySelector('[data-r-added]').hidden = true;
      }

      /* Builds the order as text and opens a Viber chat with the store, the message already typed. */
      orderByViber(link) {
        const product = this.querySelector('[data-product]:checked');
        if (!product || !this.combo.length) return;
        const color = this.color;
        const tintable = product.dataset.tintable !== 'false';
        const area = this.num(this.areaInput.value);
        const coatsInput = this.querySelector('[data-coats]:checked');
        const coats = product.dataset.catValue === 'plaster' ? '1' : coatsInput ? coatsInput.value : '2';
        const packs = (combo) => combo.map((p) => `${p.count} × ${this.format(p.size)} л`).join(', ');
        const lines = ['Здравейте! Искам да поръчам:', `${product.dataset.name} – ${packs(this.combo)}`];
        lines.push(
          `Цвят: ${tintable && color && !color.white ? (color.custom && !color.ral ? color.code : [color.code, color.name].filter(Boolean).join(' ')) + (color.catalogue ? ` (${[color.catalogue, color.collection].filter(Boolean).join(' ')})` : '') : 'бяла, без тониране'}`
        );
        lines.push(`Площ: ${this.format(area)} м², ${coats} ${coats === '1' ? 'ръка' : 'ръце'}`);
        const primer = this.querySelector('[data-primer]');
        if (primer && (this.primerCombo || []).length) lines.push(`${primer.dataset.name} – ${packs(this.primerCombo)}`);
        const base = this.querySelector('[data-base-primer]');
        if (base && (this.baseCombo || []).length) lines.push(`${base.dataset.name} – ${packs(this.baseCombo)}`);
        const price = this.querySelector('[data-r-price]');
        if (price && !price.hidden) lines.push(`Ориентировъчна цена: ${price.querySelector('strong').textContent}`);
        lines.push('Ще я взема от магазина.');
        link.href = `viber://chat?number=${encodeURIComponent(link.dataset.number)}&draft=${encodeURIComponent(lines.join('\n'))}`;
        window.Hameleon.track('viber_order', { paint: product.dataset.name, area, page: window.location.pathname });
      }

      async addToCart() {
        const product = this.querySelector('[data-product]:checked');
        if (!product || !this.combo.length) return;
        const variants = this.variantsOf(product);
        const tintable = product.dataset.tintable !== 'false';
        const color = this.color;
        const area = this.num(this.areaInput.value);
        const plaster = product.dataset.catValue === 'plaster';
        const coatsInput = this.querySelector('[data-coats]:checked');
        const coats = plaster ? '1' : coatsInput ? coatsInput.value : '2';
        const properties = {
          'Цвят': tintable && color && !color.white ? (color.custom && !color.ral ? color.code : [color.code, color.name].filter(Boolean).join(' ')) : 'Бяла (без тониране)',
          'Каталог': tintable && color && !color.white ? (color.collection ? `${color.catalogue} ${color.collection}` : color.catalogue) : '—',
          'Сметка': plaster
            ? `${this.format(area)} м², 1 ръка върху грунд в същия цвят`
            : product.hasAttribute('data-one-coat')
              ? `${this.format(area)} м², грунд 1 ръка под мазилката`
              : `${this.format(area)} м², ${coats} ${coats === '1' ? 'ръка' : 'ръце'}`,
        };
        /* Hidden (underscore) properties let the cart draw the colour swatch. */
        if (tintable && color && color.hex && !color.white) {
          properties._hex = color.hex;
          if (color.image) properties._image = color.image;
        }
        const items = this.combo.map((p) => ({ id: this.variantFor(variants, p.size).id, quantity: p.count, properties }));
        /* The tinted primer rides along when a primer product is linked in Theme settings. */
        let primerWhat = '';
        if (plaster && this.primerCombo && this.primerCombo.length) {
          const primerVariants = this.variantsOf(this.querySelector('[data-primer]'));
          if (this.primerCombo.every((p) => this.variantFor(primerVariants, p.size))) {
            const primerProps = { ...properties, 'Сметка': `${this.format(area)} м², грунд 1 ръка под мазилката` };
            this.primerCombo.forEach((p) => items.push({ id: this.variantFor(primerVariants, p.size).id, quantity: p.count, properties: primerProps }));
            primerWhat = ` + грунд ${this.primerCombo.map((p) => `${p.count} × ${this.size(p.size)}`).join(' + ')}`;
          }
        }
        /* The untinted paint primer goes in without colour properties, only when ticked. */
        if (!plaster && this.baseCombo && this.baseCombo.length) {
          const baseVariants = this.variantsOf(this.querySelector('[data-base-primer]'));
          if (this.baseCombo.every((p) => this.variantFor(baseVariants, p.size))) {
            const baseProps = { 'Сметка': `${this.format(area)} м², 1 ръка грунд преди боядисване (1:4 с вода)` };
            this.baseCombo.forEach((p) => items.push({ id: this.variantFor(baseVariants, p.size).id, quantity: p.count, properties: baseProps }));
            primerWhat += ` + грунд ${this.baseCombo.map((p) => `${p.count} × ${this.size(p.size)}`).join(' + ')}`;
          }
        }
        const button = this.querySelector('[data-r-add]');
        const note = this.querySelector('[data-r-added]');
        button.setAttribute('aria-busy', 'true');
        try {
          const response = await fetch(`${this.dataset.cartAddUrl || '/cart/add'}.js`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ items }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.description || data.message || 'Грешка');
          const what = this.combo.map((p) => `${p.count} × ${this.size(p.size)}`).join(' + ');
          note.classList.remove('is-error');
          note.innerHTML = `Добавено: ${what} ${product.dataset.name}${tintable && color ? (color.white ? ', бяла без тониране' : `, цвят ${color.code}`) : ''}${primerWhat}. <a href="${this.dataset.cartUrl || '/cart'}">Към количката →</a>`;
          note.hidden = false;
          this.refreshCartBubble();
          document.dispatchEvent(new CustomEvent('hameleon:cart-updated'));
        } catch (error) {
          note.classList.add('is-error');
          note.textContent = `Не успяхме да добавим боята: ${error.message}`;
          note.hidden = false;
        } finally {
          button.removeAttribute('aria-busy');
        }
      }

      /* Refreshes Dawn's cart count in the header. */
      async refreshCartBubble() {
        try {
          const response = await fetch(`${window.location.pathname}?sections=cart-icon-bubble`);
          const sections = await response.json();
          const bubble = document.getElementById('cart-icon-bubble');
          if (bubble && sections['cart-icon-bubble']) {
            const html = new DOMParser().parseFromString(sections['cart-icon-bubble'], 'text/html');
            const inner = html.querySelector('.shopify-section');
            bubble.innerHTML = inner ? inner.innerHTML : sections['cart-icon-bubble'];
          }
        } catch (e) {
          /* The count catches up on the next page load. */
        }
      }

      /* Pack sizes (largest first) that cover the litres: the cheapest mix when prices (cents per size) are given,
         then the least left over, then the fewest packs. */
      packs(litres, sizes, prices) {
        let best = null;
        const counts = sizes.map(() => 0);
        const better = (a, b) => {
          if (prices && Math.abs(a.cost - b.cost) > 0.5) return a.cost < b.cost;
          if (Math.abs(a.total - b.total) > 1e-9) return a.total < b.total;
          return a.n < b.n;
        };
        const search = (i, total, cost) => {
          if (i === sizes.length) {
            if (total + 1e-9 < litres) return;
            const found = { total, cost, n: counts.reduce((a, b) => a + b, 0) };
            if (!best || better(found, best)) best = { ...found, counts: counts.slice() };
            return;
          }
          const max = Math.ceil(litres / sizes[i]);
          for (let c = 0; c <= max; c++) {
            counts[i] = c;
            search(i + 1, total + c * sizes[i], cost + (prices ? c * prices[i] : 0));
            if (total + c * sizes[i] + 1e-9 >= litres) break;
          }
          counts[i] = 0;
        };
        search(0, 0, 0);
        if (!best) return [{ size: sizes[0], count: 1 }];
        return sizes.map((size, i) => ({ size, count: best.counts[i] })).filter((p) => p.count > 0);
      }

      /* Counts a number from its current value to the new one. */
      animate(el, to) {
        const from = this.num(el.dataset.value);
        el.dataset.value = to;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) {
          el.textContent = this.format(to, 3);
          return;
        }
        const start = performance.now();
        const step = (now) => {
          const p = Math.min((now - start) / 600, 1);
          const v = from + (to - from) * (1 - Math.pow(1 - p, 3));
          el.textContent = this.format(p < 1 && Number.isInteger(to) ? Math.round(v) : v, 3);
          if (p < 1) requestAnimationFrame(step);
          else el.textContent = this.format(to, 3);
        };
        requestAnimationFrame(step);
      }

      size(litres) {
        return litres < 1 ? `${Math.round(litres * 1000)} мл` : `${this.format(litres, 3)} л`;
      }

      format(n, digits = 2) {
        const f = Math.pow(10, digits);
        return (Math.round(n * f) / f).toLocaleString('bg-BG', { maximumFractionDigits: digits });
      }
    }
  );
}
