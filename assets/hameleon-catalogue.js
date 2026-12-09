/*
  Хамелеон: paint catalogue page (sections/hameleon-paint-catalogue.liquid).
  Picking a colour paints the room's wall, remembers it in "Последно", puts ?color=CODE in the
  address and sends a "hameleon:color" event that the calculator listens to.
  Colours come from assets/hameleon-colors.js: Vitex Global Collection, Vitex Colourful Collection and Motivo.
  The tabs are "global", "colourful" and "motivo"; "vitex" means Global.
*/
window.Hameleon = window.Hameleon || {};

/* A colour code that is not in our catalogues (RAL, NCS, another brand's fan deck): we tint by the code in the store. */
window.Hameleon.customColor =
  window.Hameleon.customColor ||
  ((code) => ({ code: String(code).trim(), name: 'друг каталог', hex: '', catalogue: 'Друг каталог', custom: true }));

/* The stripes shown for a colour we cannot draw on screen. */
window.Hameleon.customSwatch = 'repeating-linear-gradient(135deg, #f4f4f0 0 8px, #e2e5e3 8px 16px)';

/* Small Motivo photo for chips (assets/hm-mzt-<code>.jpg, 220px); the 360px hm-mz- photo stays for the cart line. */
window.Hameleon.thumb = (url) => String(url || '').replace('/hm-mz-', '/hm-mzt-');

/* Colour words people type (синьо, бяла, червено) to the catalogue families. */
window.Hameleon.familyWords = {
  white: ['бял', 'бел'],
  beige: ['беж', 'крем'],
  yellow: ['жълт'],
  orange: ['оранж', 'праскова'],
  red: ['червен', 'розов', 'бордо'],
  purple: ['виолет', 'лилав', 'лила', 'розов'],
  blue: ['син', 'тюркоаз', 'небес'],
  green: ['зелен', 'мента', 'маслин'],
  brown: ['кафяв', 'шоколад'],
  gray: ['сив', 'графит', 'антрацит'],
};

if (!customElements.get('hameleon-catalogue')) {
  customElements.define(
    'hameleon-catalogue',
    class HameleonCatalogue extends HTMLElement {
      connectedCallback() {
        this.motivo = window.HameleonMotivo || [];
        this.bases = window.HameleonMotivoBases || [];
        /* A plaster product page shows only its own base (Silver, Gold or Titanium). */
        this.lockedBase = this.dataset.base || '';
        this.base = this.lockedBase || 'all';
        this.tab = 'global';
        this.family = 'all';
        this.query = '';
        this.recent = [];
        this.grid = this.querySelector('[data-grid]');

        this.querySelectorAll('[data-tab]').forEach((tab) => tab.addEventListener('click', () => this.setTab(tab.dataset.tab)));
        this.querySelector('[data-search]').addEventListener('input', (event) => {
          this.rawQuery = event.target.value.replace(/[<>"]/g, '').trim();
          this.query = this.rawQuery.toLowerCase();
          this.ralCap = 12;
          this.render();
          /* RAL colours are only for search: their data loads with the first keystroke. */
          if (this.rawQuery && !window.HameleonRal && this.dataset.only !== 'motivo') window.Hameleon.ral.load().then(() => this.render(true));
        });
        this.querySelectorAll('[data-scene-btn]').forEach((button) =>
          button.addEventListener('click', () => this.setScene(button.dataset.sceneBtn))
        );
        this.grid.addEventListener('click', (event) => {
          if (event.target.closest('[data-custom-code]')) {
            /* Any text up to 20 characters: a code from any fan deck or a short description. */
            const code = (this.rawQuery || '').slice(0, 20);
            if (code) this.select(window.Hameleon.customColor(code), true);
            return;
          }
          const goto = event.target.closest('[data-goto-tab]');
          if (goto) {
            this.setTab(goto.dataset.gotoTab);
            return;
          }
          if (event.target.closest('[data-ral-more]')) {
            this.ralCap += 48;
            this.render(true);
            return;
          }
          if (event.target.closest('[data-more]')) {
            this.limit += window.matchMedia('(min-width: 990px)').matches ? 240 : 60;
            this.render(true);
            return;
          }
          const chip = event.target.closest('[data-code]');
          if (!chip) return;
          if (chip.dataset.col === 'ral') {
            this.select(window.Hameleon.ral.find(chip.dataset.code), true);
            return;
          }
          /* A colour found in another catalogue opens that catalogue, with the search kept. */
          if (chip.dataset.chipTab) this.setTab(chip.dataset.chipTab);
          this.select(this.colorFromCode(chip.dataset.code, chip.dataset.col), true);
        });
        this.querySelector('[data-recent]').addEventListener('click', (event) => {
          const chip = event.target.closest('[data-code]');
          if (chip) this.select(this.colorFromCode(chip.dataset.code, chip.dataset.col), true);
        });
        this.querySelector('[data-now-go]').addEventListener('click', (event) => {
          event.preventDefault();
          /* The colour on the wall was only a preview: going to the calculator from it means "this one". */
          if (this.preview && this.current) this.select(this.current, true);
          this.querySelector('#kalkulator').scrollIntoView({ behavior: 'smooth' });
        });
        document.addEventListener('hameleon:open-catalogue', (event) => {
          const detail = event.detail || {};
          if (detail.base && !this.lockedBase) this.setBase(detail.base);
          if (detail.catalogue === 'Motivo' && !this.dataset.only) this.setTab('motivo');
          else if (detail.catalogue !== 'Motivo' && this.tab === 'motivo' && this.dataset.only !== 'motivo') this.setTab('global');
          this.querySelector('#katalog').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        document.addEventListener('hameleon:cart-updated', () => this.loadOrder());
        /* A code typed elsewhere on the page (the colour box next to "Add to cart"). */
        document.addEventListener('hameleon:pick-code', (event) => {
          const detail = event.detail || {};
          if (detail.color && detail.color.custom) {
            this.select(detail.color, true);
            return;
          }
          const color = (detail.color && !detail.color.custom && detail.color) || this.colorFromCode(detail.code);
          if (color) this.select(color, true);
        });

        const params = new URLSearchParams(window.location.search);
        this.tab = this.tabName(params.get('tab'));
        if (params.get('base') && !this.lockedBase && window.Hameleon.motivo.base(params.get('base'))) this.base = params.get('base');
        /* The paint product page shows only the catalogue that fits the product. */
        if (this.dataset.only === 'motivo') this.tab = 'motivo';
        if (this.dataset.only === 'vitex' && this.tab === 'motivo') this.tab = 'global';
        this.renderBases();
        this.setTab(this.tab);
        /* On the product page nothing is chosen until the visitor picks, so the order never gets a colour they did not choose. */
        /* The catalogue page paints a sample colour on the wall, but the calculator only gets a colour the visitor chose. */
        const fallback = this.hasAttribute('data-no-default') ? null : this.colorFromCode(this.tab === 'motivo' ? 'S-001' : '0675', 'global');
        const fromUrl = this.colorFromCode(params.get('color'));
        /* A RAL code in the link (from the home search): select it once the RAL data is in. */
        if (/^ral/i.test(params.get('color') || '') && this.dataset.only !== 'motivo') {
          window.Hameleon.ral.load().then(() => {
            const ral = window.Hameleon.ral.find(params.get('color'));
            if (ral) this.select(ral, true);
          });
        }
        /* Wait a tick so the calculator (defined in another deferred script) hears the first colour. */
        setTimeout(() => this.select(fromUrl || fallback, false, Boolean(fromUrl)), 0);
        /* From the home hero's code search: a name or code that did not match goes into the search box. */
        const typed = (params.get('q') || (!fromUrl && params.get('color')) || '').replace(/[<>"]/g, '').trim().slice(0, 40);
        if (typed) {
          const box = this.querySelector('[data-search]');
          box.value = typed;
          box.dispatchEvent(new Event('input'));
          setTimeout(() => this.querySelector('#katalog') && this.querySelector('#katalog').scrollIntoView({ block: 'start' }), 0);
        }
        this.restoreRecent();
        this.renderPopular();
        this.buildGuide(params);
        this.loadOrder();
      }

      escape(text) {
        return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      }

      tabName(tab) {
        if (tab === 'motivo' || tab === 'colourful') return tab;
        return 'global';
      }

      families() {
        const collection = window.Hameleon.vitex.collection(this.tab);
        return collection ? collection.families() : [];
      }

      /* collection: 'global' or 'colourful' (or "Vitex Colourful Collection" from a cart line); the two share some codes. */
      colorFromCode(code, collection) {
        const value = String(code || '').trim();
        if (!value) return null;
        /* Motivo codes carry their base letter (S-012); a bare number counts only on a plaster page or tab. */
        const V = window.Hameleon.vitex;
        const wanted = V.collection(collection || '');
        if ((/^[sgt]/i.test(value) || this.tab === 'motivo') && !wanted) {
          const plaster = window.Hameleon.motivo.find(value, this.base === 'all' ? '' : this.base, this.dataset.motivoBase);
          if (plaster && (!this.lockedBase || plaster.base === this.lockedBase)) return plaster;
          if (/^[sgt]/i.test(value)) return null;
        }
        return V.find(value, wanted ? wanted.key : this.tab);
      }

      setTab(tab) {
        tab = this.tabName(tab);
        const changed = tab !== this.tab || !this.familiesDone;
        this.tab = tab;
        this.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
        this.querySelector('[data-families]').hidden = tab === 'motivo';
        if (changed && tab !== 'motivo') {
          this.family = 'all';
          this.renderFamilies();
          this.familiesDone = true;
        }
        if (this.dataset.only !== 'motivo') {
          this.querySelector('[data-search]').placeholder = {
            motivo: 'Код, напр. S-012 или G-5',
            global: 'Код или име, напр. 0675',
            colourful: 'Код, напр. CL 11 или 150-10 R',
          }[tab];
        }
        const bases = this.querySelector('[data-bases]');
        if (bases) bases.hidden = tab !== 'motivo' || Boolean(this.lockedBase);
        this.render();
      }

      setBase(key) {
        this.base = key;
        this.querySelectorAll('[data-base-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.baseBtn === key)));
        this.render();
      }

      renderBases() {
        const list = this.querySelector('[data-bases]');
        if (!list) return;
        const count = (key) => this.motivo.filter((m) => key === 'all' || m[0].startsWith(window.Hameleon.motivo.base(key).prefix)).length;
        const sample = (key) => {
          const first = this.motivo.find((m) => m[0].startsWith(window.Hameleon.motivo.base(key).prefix));
          return first ? `#${first[1]}` : '#ccc';
        };
        const button = (key, name, dot) =>
          `<li><button type="button" class="hm-cat__family" data-base-btn="${key}" aria-pressed="${key === this.base}">` +
          `<i style="background:${dot}"></i>${name} <small>${count(key)}</small></button></li>`;
        list.innerHTML =
          button('all', 'Всички', 'conic-gradient(#C9CDD0, #C9A24A, #50575D, #C9CDD0)') +
          this.bases.map((b) => button(b.key, b.name, sample(b.key))).join('');
        list.querySelectorAll('[data-base-btn]').forEach((b) => b.addEventListener('click', () => this.setBase(b.dataset.baseBtn)));
      }

      setScene(scene) {
        this.querySelectorAll('[data-scene]').forEach((s) => (s.hidden = s.dataset.scene !== scene));
        this.querySelectorAll('[data-scene-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sceneBtn === scene)));
      }

      renderFamilies() {
        const list = this.querySelector('[data-families]');
        const families = this.families();
        const total = families.reduce((sum, f) => sum + f.items.length, 0);
        const hex = (item) => item[item.length - 1];
        const button = (key, name, dot, count) =>
          `<li><button type="button" class="hm-cat__family" data-family="${key}" aria-pressed="${key === this.family}">` +
          `<i style="background:${dot}"></i>${name} <small>${count}</small></button></li>`;
        list.innerHTML =
          button('all', 'Всички', 'conic-gradient(#FED426, #FE9A28, #F89495, #D771AF, #0095AB, #217553, #FED426)', total) +
          families.map((f) => button(f.key, f.name, `#${hex(f.items[Math.floor(f.items.length * 0.6)])}`, f.items.length)).join('');
        list.querySelectorAll('[data-family]').forEach((b) =>
          b.addEventListener('click', () => {
            this.family = b.dataset.family;
            list.querySelectorAll('[data-family]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            this.render();
          })
        );
      }

      /* The catalogues this page may show: a plaster page only Motivo, a paint page only the two Vitex collections. */
      allowedTabs() {
        if (this.dataset.only === 'motivo') return ['motivo'];
        if (this.dataset.only === 'vitex') return ['global', 'colourful'];
        return ['global', 'colourful', 'motivo'];
      }

      tabTitle(tab) {
        if (tab === 'ral') return 'RAL';
        return tab === 'motivo' ? 'Motivo' : `Vitex ${window.Hameleon.vitex.collection(tab).name}`;
      }

      /* The chips one catalogue shows for the search. other: searched from another tab, so only codes and names
         count (a family word like "синьо" stays in the open catalogue) and Motivo only for an S-/G-/T- code. */
      itemsFor(tab, q, other) {
        if (tab === 'motivo') {
          const M = window.Hameleon.motivo;
          if (other && !/^(ss|gg|tt|s|g|t)\s*-?\s*\d/i.test(q)) return [];
          const typed = q ? M.normalize(q, this.base === 'all' ? '' : this.base) : '';
          /* A typed base letter ("t7") searches that base, unless the page is locked to one. */
          let prefix = this.base === 'all' || other ? '' : M.base(this.base).prefix;
          if (typed && /^[sgt]/i.test(q) && !this.lockedBase) prefix = typed[0];
          return this.motivo
            .filter((m) => !prefix || m[0].startsWith(prefix))
            .filter((m) => !q || m[0] === typed || m[0].toLowerCase().includes(q) || (/^\d+$/.test(q) && String(parseInt(m[0].slice(2), 10)).startsWith(q)))
            .map((m) => {
              const color = M.find(m[0], '', this.dataset.motivoBase);
              return { code: m[0], label: m[0], name: color.name, style: `background-image:url('${window.Hameleon.thumb(color.image)}');background-color:#${m[1]}` };
            });
        }
        const V = window.Hameleon.vitex;
        const collection = V.collection(tab);
        const families = collection.families();
        const pool = this.family === 'all' || q || other ? families : families.filter((f) => f.key === this.family);
        /* "893" finds 0893; "cl1" finds CL 11; "220-30" finds 220-30 YR; Global colours also by name; "синьо" shows the blue family. */
        const key = V.key(q);
        const words = window.Hameleon.familyWords;
        const hit = q.length >= 3 && !other ? Object.keys(words).filter((k) => words[k].some((w) => q.startsWith(w) || w.startsWith(q))) : [];
        return pool
          .flatMap((f) => f.items.map((c) => ({ c, family: f.name, fkey: f.key })))
          .filter(({ c, fkey }) => {
            if (!q) return true;
            if (hit.includes(fkey)) return true;
            const code = V.key(c[0]);
            return code.startsWith(key) || code.replace(/^0+/, '').startsWith(key) || (c.length > 2 && (!other || q.length >= 3) && c[1].toLowerCase().includes(q));
          })
          .sort((a, b) => (q && !hit.length ? String(a.c[0]).localeCompare(String(b.c[0]), 'en', { numeric: true }) : 0))
          .map(({ c, family }) => {
            const color = V.color(collection, c, { name: family });
            return { code: color.code, col: collection.key, label: `№ ${color.code}`, name: color.name || family, style: `background:${color.hex}` };
          });
      }

      chip(i, tab) {
        const current = this.current ? this.current.code : '';
        const currentCol = this.current && this.current.collection ? (window.Hameleon.vitex.collection(this.current.collection) || {}).key || '' : '';
        const pressed = tab === 'ral' ? Boolean(this.current && this.current.ral && i.code === current) : tab === this.tab && i.code === current && (!i.col || i.col === currentCol);
        return (
          `<button type="button" class="hm-chip" data-code="${i.code}"${i.col ? ` data-col="${i.col}"` : ''}${tab !== this.tab && tab !== 'ral' ? ` data-chip-tab="${tab}"` : ''} aria-pressed="${pressed}" aria-label="${i.label} ${this.escape(i.name)}${tab !== this.tab ? `, ${this.tabTitle(tab)}` : ''}">` +
          `<span class="hm-chip__color" style="${i.style}"></span>` +
          `<span class="hm-chip__meta"><span class="hm-chip__code">${i.label}</span><span class="hm-chip__name">${i.name}</span></span></button>`
        );
      }

      render(keepLimit) {
        /* The landing page keeps the phone grid short so the calculator stays close; "Покажи още" opens more. */
        if (!keepLimit) this.limit = window.matchMedia('(min-width: 990px)').matches ? 120 : this.hasAttribute('data-funnel') ? 12 : 36;
        const q = this.query;
        const items = this.itemsFor(this.tab, q, false);
        /* A search looks in every catalogue: "220-30" typed in Global still finds Colourful 220-30 YR, under its catalogue's name. */
        const others = q
          ? this.allowedTabs()
              .filter((tab) => tab !== this.tab)
              .map((tab) => ({ tab, items: this.itemsFor(tab, q, true) }))
              .filter((g) => g.items.length)
          : [];
        /* RAL: not a catalogue tab, only search results (paint pages too; not plaster pages). */
        const ral = q && this.dataset.only !== 'motivo' ? window.Hameleon.ral.search(this.rawQuery) : [];
        if (ral.length) others.push({ tab: 'ral', items: ral.map((c) => ({ code: c.code, col: 'ral', label: c.code, name: c.name || 'RAL Design', style: `background:${c.hex}` })) });
        const otherCount = others.reduce((sum, g) => sum + g.items.length, 0);
        const total = items.length + otherCount;
        const word = (n) => `${n} ${n === 1 ? 'цвят' : 'цвята'}`;
        const places = others.length + (items.length ? 1 : 0);
        this.querySelector('[data-count]').textContent = !total
          ? ''
          : !others.length
          ? word(total)
          : !items.length && others.length === 1 && others[0].tab === 'ral'
          ? word(total)
          : !items.length
          ? `${word(total)} в ${others.length === 1 ? 'друг каталог' : 'други каталози'}`
          : `${word(total)} в ${places} каталога`;
        const shown = items.slice(0, this.limit);
        const head = (tab, count, extra) =>
          `<p class="hm-cat__group${extra ? ' hm-cat__group--other' : ''}"><span>${extra ? '<small>Също в</small> ' : ''}<strong>${this.tabTitle(tab)}</strong></span><span class="hm-cat__group-count">${word(count)}</span></p>`;
        const custom = `<button type="button" class="hm-cat__custom" data-custom-code><span>Цветът е от друг каталог? <strong>Поръчайте с „${this.escape((this.rawQuery || '').slice(0, 20))}“</strong></span><span aria-hidden="true">→</span></button>`;
        let html = '';
        if (items.length) {
          if (others.length) html += head(this.tab, items.length, false);
          html += shown.map((i) => this.chip(i, this.tab)).join('');
          if (items.length > shown.length) {
            html += `<button type="button" class="hm-btn hm-btn--secondary hm-cat__more" data-more>Още цветове (${items.length - shown.length})</button>`;
          }
        } else if (q && others.length) {
          html += `<p class="hm-cat__none">Няма „${this.escape((this.rawQuery || '').slice(0, 20))}“ в ${this.tabTitle(this.tab)}, ${others.length === 1 && others[0].tab === 'ral' ? 'но има такъв цвят RAL' : 'но го има в'}:</p>`;
        }
        others.forEach((g) => {
          const cap = g.tab === 'ral' ? this.ralCap || 12 : 12;
          html += head(g.tab, g.items.length, Boolean(items.length));
          html += g.items.slice(0, cap).map((i) => this.chip(i, g.tab)).join('');
          if (g.items.length > cap) {
            html +=
              g.tab === 'ral'
                ? `<button type="button" class="hm-btn hm-btn--secondary hm-cat__more" data-ral-more>Още RAL цветове (${g.items.length - cap})</button>`
                : `<button type="button" class="hm-btn hm-btn--secondary hm-cat__more" data-goto-tab="${g.tab}">Всички ${g.items.length} в ${this.tabTitle(g.tab)}</button>`;
          }
        });
        if (total) {
          /* The "another fan deck" offer goes first, unless the code was found in another of our catalogues. */
          if (q) html = others.length ? html + custom : custom + html;
        } else {
          html = `<div class="hm-cat__empty"><p>Няма такъв цвят в нашите каталози. Ако цветът е от друг каталог (RAL, NCS, друга марка) или имате само описание, пак можем да тонираме по него.</p>` +
            `<button type="button" class="hm-btn hm-btn--primary" data-custom-code>Поръчайте с „${this.escape((this.rawQuery || '').slice(0, 20))}“</button></div>`;
        }
        this.grid.innerHTML = html;
      }

      /*
        The way back to the calculator (catalogue page only; a product page has its own float).
        Came from a calculator (?paint= or ?area=): three steps under the title. After any pick: a bar at the
        bottom with the colour and "Към сметката ↓" while the calculator is off screen.
      */
      buildGuide(params) {
        if (this.hasAttribute('data-no-default')) return;
        const calc = this.querySelector('#kalkulator');
        if (!calc) return;
        const esc = (t) => this.escape(String(t || '').slice(0, 60));
        this.fromCalc = Boolean(params.get('paint') || params.get('area'));
        if (this.hasAttribute('data-funnel')) {
          this.buildFunnel(calc);
          return;
        }
        if (this.fromCalc) {
          const coats = params.get('coats');
          const what = [params.get('paint'), params.get('area') ? `${esc(params.get('area')).replace('.', ',')} м²` : '', coats ? `${esc(coats)} ${coats === '1' ? 'ръка' : 'ръце'}` : '']
            .filter(Boolean)
            .map(esc)
            .join(' · ');
          this.classList.add('is-from-calc');
          const step = (cls, num, long, short, small, attr) =>
            `<li class="${cls}"${attr}><span class="hm-cat__guide-num" aria-hidden="true">${num}</span><span><strong><span class="hm-cat__guide-long">${long}</span><span class="hm-cat__guide-short">${short}</span></strong><small>${small}</small></span></li>`;
          this.guide = document.createElement('div');
          this.guide.className = 'hm-cat__guide';
          this.guide.innerHTML =
            '<ol>' +
            step('is-done', '✓', 'Сметката е готова', 'Сметка', what || 'Калкулатор', '') +
            step('is-now', '2', 'Изберете цвят', 'Цвят', 'Натиснете цвят от каталога', ' data-guide-pick') +
            step('', '3', 'Добавете в количката', 'Количка', 'Сметката Ви чака по-долу', ' data-guide-cart') +
            '</ol><p class="hm-cat__guide-hint" data-guide-hint>Натиснете цвят от каталога. После слезте до сметката, за да добавите боята в количката.</p>';
          const head = this.querySelector('.hm-cat__head');
          if (head) head.after(this.guide);
        }
        this.float = document.createElement('button');
        this.float.type = 'button';
        this.float.className = 'hm-pcol-float hm-cat-float';
        this.float.hidden = true;
        this.float.innerHTML =
          '<span class="hm-pcol-float__chip" aria-hidden="true"></span>' +
          '<span class="hm-pcol-float__text"><small>Избран цвят</small><strong></strong></span>' +
          `<span class="hm-pcol-float__go">${this.fromCalc ? 'Към сметката' : 'Колко ми трябва?'} <span aria-hidden="true">↓</span></span>`;
        this.float.addEventListener('click', () => {
          /* From a calculator the numbers are already in: go straight to the result with "Добави в количката". */
          const target = (this.fromCalc && this.querySelector('.hm-pc__result')) || calc;
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        document.body.appendChild(this.float);
        if ('IntersectionObserver' in window) {
          new IntersectionObserver((entries) => {
            this.calcInView = entries[0].isIntersecting;
            this.toggleGuideFloat();
          }).observe(calc);
        }
      }

      /*
        Ad landing page: one page, three steps that stay on top (Цвят → Количество → Поръчка).
        Each step is a button that scrolls to its part; they tick off as the visitor picks a colour,
        gets a result and adds to the cart. The phone action bar does the "go to the calculator" job,
        so there is no floating bar here.
      */
      buildFunnel(calc) {
        const step = (key, num, long, short, small) =>
          `<li data-step="${key}"><button type="button"><span class="hm-cat__guide-num" aria-hidden="true">${num}</span><span><strong><span class="hm-cat__guide-long">${long}</span><span class="hm-cat__guide-short">${short}</span></strong><small>${small}</small></span></button></li>`;
        this.guide = document.createElement('nav');
        this.guide.className = 'hm-cat__guide hm-cat__guide--funnel';
        this.guide.setAttribute('aria-label', 'Стъпки');
        this.guide.innerHTML =
          '<ol>' +
          step('color', '1', 'Изберете цвят', 'Цвят', 'Натиснете цвят') +
          step('calc', '2', 'Изчислете количеството', 'Литри', 'Площ и брой ръце') +
          step('cart', '3', 'Поръчайте и вземете', 'Поръчка', 'Готова до 30 минути') +
          '</ol><p class="hm-cat__guide-hint" data-guide-hint></p>';
        const head = this.querySelector('.hm-cat__head');
        if (head) head.after(this.guide);
        const targets = {
          color: () => this.querySelector('.hm-cat__studio'),
          calc: () => calc,
          cart: () => this.querySelector('.hm-pc__result') || calc,
        };
        this.guide.querySelectorAll('[data-step]').forEach((li) =>
          li.querySelector('button').addEventListener('click', () => {
            const target = targets[li.dataset.step]();
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          })
        );
        this.funnelState = { color: false, calc: false, cart: false };
        document.addEventListener('hameleon:calc-done', () => this.funnelDone('calc'));
        document.addEventListener('hameleon:cart-updated', () => this.funnelDone('cart'));
        this.renderFunnel();
      }

      funnelDone(key, small) {
        if (!this.funnelState) return;
        this.funnelState[key] = true;
        if (small) this.guide.querySelector(`[data-step="${key}"] small`).textContent = small;
        this.renderFunnel();
      }

      renderFunnel() {
        const order = ['color', 'calc', 'cart'];
        const now = order.find((key) => !this.funnelState[key]);
        order.forEach((key, i) => {
          const li = this.guide.querySelector(`[data-step="${key}"]`);
          const done = this.funnelState[key];
          li.classList.toggle('is-done', done);
          li.classList.toggle('is-now', key === now);
          li.querySelector('.hm-cat__guide-num').textContent = done ? '✓' : String(i + 1);
          if (key === now) li.querySelector('button').setAttribute('aria-current', 'step');
          else li.querySelector('button').removeAttribute('aria-current');
        });
        const hints = {
          color: 'Натиснете цвят и вижте стената.',
          calc: 'Въведете площта в калкулатора по-долу.',
          cart: 'Добавете боята в количката.',
        };
        this.guide.querySelector('[data-guide-hint]').textContent = now
          ? hints[now]
          : 'Готово. Боята е в количката.';
      }

      /* Big quick picks above the full catalogue (landing page). */
      renderPopular() {
        const row = this.querySelector('[data-popular]');
        if (!row) return;
        const codes = row.dataset.popular.split(',').map((code) => code.trim()).filter(Boolean);
        row.innerHTML = codes
          .map((code) => this.colorFromCode(code, 'global'))
          .filter(Boolean)
          .slice(0, 8)
          .map(
            (color) =>
              `<li><button type="button" data-code="${this.escape(color.code)}" data-col="global" aria-pressed="false" style="--c: ${this.escape(color.hex)}"><span class="hm-cat__popular-chip" aria-hidden="true"></span><span class="hm-cat__popular-name">${this.escape(color.name || '')}</span><span class="hm-cat__popular-code">№ ${this.escape(color.code)}</span></button></li>`
          )
          .join('');
        const open = this.querySelector('[data-cat-all-open]');
        const all = this.querySelector('[data-cat-all]');
        if (open && all) {
          open.addEventListener('click', () => {
            all.hidden = false;
            open.hidden = true;
            open.setAttribute('aria-expanded', 'true');
            this.render();
            all.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
        row.addEventListener('click', (event) => {
          const chip = event.target.closest('[data-code]');
          if (chip) this.select(this.colorFromCode(chip.dataset.code, chip.dataset.col), true);
        });
      }

      toggleGuideFloat() {
        if (!this.float) return;
        this.float.hidden = !(this.picked && !this.calcInView);
      }

      /* A colour the visitor chose: tick step 2, light step 3, show the bar. */
      guidePicked(color) {
        if (this.funnelState) {
          this.funnelDone('color', color.ral ? window.Hameleon.ral.label(color) : color.custom ? color.code : [`№ ${color.code}`, color.name].filter(Boolean).join(' · '));
          return;
        }
        if (!this.float) return;
        this.picked = true;
        const chip = this.float.querySelector('.hm-pcol-float__chip');
        chip.style.background = color.image
          ? `center / cover url('${window.Hameleon.thumb(color.image)}') ${color.hex}`
          : window.Hameleon.swatchOf(color);
        this.float.querySelector('strong').textContent = color.ral ? window.Hameleon.ral.label(color) : color.custom ? color.code : [color.catalogue === 'Motivo' ? color.code : `№ ${color.code}`, color.name].filter(Boolean).join(' · ');
        if (this.guide) {
          const pick = this.guide.querySelector('[data-guide-pick]');
          pick.classList.replace('is-now', 'is-done');
          pick.querySelector('.hm-cat__guide-num').textContent = '✓';
          pick.querySelector('small').textContent = this.float.querySelector('strong').textContent;
          this.guide.querySelector('[data-guide-cart]').classList.add('is-now');
          this.guide.querySelector('[data-guide-hint]').textContent = 'Цветът е избран. Слезте до сметката и добавете боята в количката.';
        }
        this.toggleGuideFloat();
        this.float.classList.remove('is-bump');
        void this.float.offsetWidth;
        this.float.classList.add('is-bump');
      }

      /* A code that is not in this tab but is in another catalogue on the page: offer to switch. */
      /* announce false: the colour is only a preview on the wall; the calculator and the order do not get it. */
      select(color, userAction, announce = true) {
        if (!color) return;
        this.current = color;
        this.preview = !announce;
        this.style.setProperty('--wall', color.hex || '#e8e2d6');

        this.querySelectorAll('[data-room-svg]').forEach((svg) => {
          const wall = svg.querySelector('[data-room-wall]');
          const pattern = svg.querySelector('[data-room-pattern]');
          const id = pattern.closest('pattern').id;
          if (color.image) {
            /* The wall uses the seamless room-scale tile (hm-mzw-…), not the close-up swatch photo. */
            pattern.setAttribute('href', color.image.replace('/hm-mz-', '/hm-mzw-'));
            wall.style.fill = `url(#${id})`;
          } else {
            wall.style.fill = 'var(--wall)';
          }
        });

        const chip = this.querySelector('[data-now-chip]');
        chip.style.backgroundImage = color.image ? `url('${window.Hameleon.thumb(color.image)}')` : color.custom && !color.hex ? window.Hameleon.customSwatch : '';
        this.querySelector('[data-now-code]').textContent = color.ral
          ? color.name
            ? `RAL Classic · ${color.code}`
            : 'RAL Design'
          : color.custom
          ? 'Друг каталог'
          : color.catalogue === 'Motivo'
            ? `Motivo · ${color.code}`
            : color.name
              ? `Vitex ${String(color.collection || '').replace(' Collection', '')} · № ${color.code}`
              : `Vitex ${color.collection}`;
        /* Colourful colours have no name: the code is the big line ("№ NC 110", never split). */
        this.querySelector('[data-now-name]').textContent = color.ral
          ? color.name || color.code
          : color.custom
          ? color.code
          : color.name || `№ ${color.code}`.replace(/ /g, '\u00a0');

        this.grid.querySelectorAll('[aria-pressed="true"]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
        const col = color.collection && !color.ral ? window.Hameleon.vitex.collection(color.collection).key : '';
        const inGrid = color.ral ? this.grid.querySelector(`[data-code="${CSS.escape(color.code)}"][data-col="ral"]`) : color.custom ? null : this.grid.querySelector(`[data-code="${CSS.escape(color.code)}"]${col ? `[data-col="${col}"]` : ''}`);
        if (inGrid) inGrid.setAttribute('aria-pressed', 'true');
        this.querySelectorAll('[data-popular] [data-code]').forEach((el) =>
          el.setAttribute('aria-pressed', String(!color.custom && el.dataset.code === color.code && (!col || col === 'global')))
        );

        if (userAction && !color.custom) {
          this.remember(color);
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('color', color.code);
            url.searchParams.set('tab', col || 'motivo');
            window.history.replaceState(null, '', url.toString());
          } catch (e) {
            /* The address is a convenience; the colour is chosen either way. */
          }
        }
        if (!announce) return;
        if (userAction) this.guidePicked(color);
        window.Hameleon = window.Hameleon || {};
        window.Hameleon.currentColor = color;
        document.dispatchEvent(new CustomEvent('hameleon:color', { detail: color }));
      }

      remember(color) {
        this.recent = [color, ...this.recent.filter((c) => c.code !== color.code || c.collection !== color.collection)].slice(0, 8);
        try {
          const colOf = (c) => (c.collection ? window.Hameleon.vitex.collection(c.collection).key : '');
          localStorage.setItem('hm-recent-colors', JSON.stringify(this.recent.map((c) => [c.code, colOf(c)])));
        } catch (e) {
          /* Private window or storage blocked: the list lasts for this visit only. */
        }
        this.renderRecent();
      }

      /* "Последно" survives a reload (this visitor's browser only); a product page keeps only its own catalogue. */
      restoreRecent() {
        let saved = [];
        try {
          saved = JSON.parse(localStorage.getItem('hm-recent-colors') || '[]');
        } catch (e) {
          saved = [];
        }
        if (!Array.isArray(saved)) return;
        const fits = (c) =>
          c && (this.dataset.only === 'motivo' ? c.catalogue === 'Motivo' : this.dataset.only === 'vitex' ? c.catalogue === 'Vitex' : true) && (!this.lockedBase || c.base === this.lockedBase);
        this.recent = saved
          .slice(0, 8)
          .map((item) => (Array.isArray(item) ? this.colorFromCode(item[0], item[1] || undefined) : null))
          .filter(fits);
        this.renderRecent();
      }

      renderRecent() {
        const colKey = (c) => (c.collection ? window.Hameleon.vitex.collection(c.collection).key : '');
        const title = (c) => [c.code, c.name || (c.collection ? `Vitex ${c.collection}` : '')].filter(Boolean).join(' · ').replace(/"/g, '&quot;');
        const box = this.querySelector('[data-recent]');
        box.hidden = this.recent.length < 2;
        box.innerHTML =
          'Последно: ' +
          this.recent
            .map(
              (c) =>
                `<button type="button" data-code="${c.code}"${colKey(c) ? ` data-col="${colKey(c)}"` : ''} title="${title(c)}" aria-label="${title(c)}" style="background:${c.hex}${c.image ? ` url('${window.Hameleon.thumb(c.image)}') center/cover` : ''}"></button>`
            )
            .join('');
      }

      /* Lists the paint lines in the cart, with the colour code each one carries. */
      async loadOrder() {
        const box = this.querySelector('[data-order]');
        if (!box) return;
        try {
          const response = await fetch('/cart.js', { headers: { Accept: 'application/json' } });
          if (!response.ok) return;
          const cart = await response.json();
          const lines = cart.items.filter((item) => item.properties && item.properties['Цвят']);
          if (!lines.length) {
            box.hidden = true;
            return;
          }
          const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
          this.querySelector('[data-order-lines]').innerHTML = lines
            .map((item) => {
              /* Colourful codes have spaces ("CL 11") and no name; other lines are "code name". */
              const catalogue = String(item.properties['Каталог'] || '');
              const text = String(item.properties['Цвят']);
              const code = /Colourful/.test(catalogue) ? text : text.split(' ')[0];
              const color = this.colorFromCode(code, catalogue);
              const swatch = color ? `background:${color.hex}${color.image ? ` url('${color.image}') center/cover` : ''}` : 'background:#f4f4f0';
              return `<li class="hm-cat__line"><i style="${swatch}"></i><span><strong>${item.quantity} × ${esc(item.product_title)} ${esc(item.variant_title || '')}</strong> · ${esc(item.properties['Цвят'])}</span></li>`;
            })
            .join('');
          const total = lines.reduce((sum, item) => sum + item.final_line_price, 0);
          this.querySelector('[data-order-total]').innerHTML = `Общо за боята: <strong>${(total / 100).toLocaleString('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</strong>`;
          box.hidden = false;
        } catch (e) {
          box.hidden = true;
        }
      }
    }
  );
}
