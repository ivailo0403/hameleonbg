/* Хамелеон: delivery choice on the cart page (snippets/hameleon-delivery.liquid).
   Saves cart attributes "Доставка" and "Офис" and blocks checkout until the choice is complete. */
(() => {
  if (customElements.get('hm-delivery')) return;

  const LABEL = { econt: 'Еконт', speedy: 'Спиди' };
  const MAX = 25;
  let officesPromise = null;

  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[„“"'.,№]/g, ' ').replace(/\s+/g, ' ').trim();

  function loadOffices(url) {
    if (!officesPromise) {
      officesPromise = fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((d) => {
          const prep = (list) => (list || []).map(([id, name, city, address, locker, lat, lon, zip]) => ({
            id, name, city, address, locker: !!locker, lat, lon, zip: zip || '', key: norm(`${name} ${city} ${address}`),
          }));
          return { econt: prep(d.econt), speedy: prep(d.speedy) };
        })
        .catch((e) => { officesPromise = null; throw e; });
    }
    return officesPromise;
  }

  /* Checkout preset through the Storefront cart API (tokenless): pickup opens on "Получаване",
     an office is prefilled as the shipping address, so the customer doesn't choose twice. */
  const OFFICE_PREFIX = /^(Еконт|Спиди) (офис|автомат) /;
  async function gql(query, variables) {
    const r = await fetch(`${window.Shopify?.routes?.root || '/'}api/2026-10/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    return r.json();
  }
  async function cartId() {
    const c = await fetch(`${window.Shopify?.routes?.root || '/'}cart.js`).then((r) => r.json());
    return `gid://shopify/Cart/${c.token}`;
  }
  async function presetCheckout(mode, office) {
    try {
      const id = await cartId();
      await gql(
        'mutation($id:ID!,$b:CartBuyerIdentityInput!){cartBuyerIdentityUpdate(cartId:$id,buyerIdentity:$b){userErrors{message}}}',
        { id, b: { countryCode: 'BG', preferences: { delivery: { deliveryMethod: [mode === 'pickup' ? 'PICK_UP' : 'SHIPPING'] } } } }
      );
      const res = await gql(
        'query($id:ID!){cart(id:$id){delivery{addresses{id address{... on CartDeliveryAddress{address1}}}}}}',
        { id }
      );
      const ours = (res?.data?.cart?.delivery?.addresses || []).filter((a) => OFFICE_PREFIX.test(a.address?.address1 || '')).map((a) => a.id);
      if (ours.length) {
        await gql('mutation($id:ID!,$a:[ID!]!){cartDeliveryAddressesRemove(cartId:$id,addressIds:$a){userErrors{message}}}', { id, a: ours });
      }
      if (mode === 'office' && office) {
        await gql(
          'mutation($id:ID!,$a:[CartSelectableAddressInput!]!){cartDeliveryAddressesAdd(cartId:$id,addresses:$a){userErrors{message}}}',
          { id, a: [{ selected: true, oneTimeUse: true, address: { deliveryAddress: office } }] }
        );
      }
    } catch (e) {
      /* The cart attributes still carry the choice; the checkout just isn't preset. */
    }
  }

  const dist = (a, b, c, d) => {
    const r = Math.PI / 180;
    const x = (d - b) * r * Math.cos(((a + c) / 2) * r);
    const y = (c - a) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  };

  class HmDelivery extends HTMLElement {
    connectedCallback() {
      this.mode = this.dataset.mode || '';
      this.courier = this.dataset.courier || 'econt';
      this.saving = Promise.resolve();
      this.picker = this.querySelector('.hm-dl__picker');
      this.find = this.querySelector('.hm-dl__find');
      this.chosen = this.querySelector('.hm-dl__chosen');
      this.list = this.querySelector('.hm-dl__list');
      this.hint = this.querySelector('.hm-dl__hint');
      this.input = this.querySelector('.hm-dl__search input');
      this.error = this.querySelector('.hm-dl__error');
      this.hasOffice = !this.chosen.hidden;

      this.querySelectorAll('input[name="hm-dl-mode"]').forEach((r) =>
        r.addEventListener('change', () => this.setMode(r.value))
      );
      this.querySelectorAll('.hm-dl__seg button').forEach((b) =>
        b.addEventListener('click', () => this.setCourier(b.dataset.courier))
      );
      this.querySelector('.hm-dl__change').addEventListener('click', () => this.reopen());
      this.querySelector('.hm-dl__near').addEventListener('click', () => this.near());
      let t;
      this.input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => this.search(), 120); });
      this.list.addEventListener('click', (e) => {
        const li = e.target.closest('[data-i]');
        if (li) this.pick(this.results[+li.dataset.i]);
      });
      this.list.addEventListener('keydown', (e) => {
        const li = e.target.closest('[data-i]');
        if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.pick(this.results[+li.dataset.i]); }
      });

      if (this.mode === 'office' && !this.hasOffice) { this.prefetch(); this.search(); }
      this.hideEmptyCouriers();
      if (!HmDelivery.guarded) { HmDelivery.guarded = true; document.addEventListener('click', HmDelivery.guard, true); document.addEventListener('submit', HmDelivery.guard, true); }
    }

    static guard(e) {
      const el = document.getElementById('hm-delivery');
      if (!el) return;
      const btn = e.type === 'click' ? e.target.closest('button[name="checkout"], input[name="checkout"]') : (e.submitter && e.submitter.name === 'checkout' ? e.submitter : null);
      if (!btn) return;
      const problem = el.problem();
      if (problem) {
        e.preventDefault();
        e.stopImmediatePropagation();
        el.showError(problem);
        return;
      }
      if (el.pending) {
        e.preventDefault();
        e.stopImmediatePropagation();
        el.saving.finally(() => btn.click());
      }
    }

    problem() {
      if (!this.mode) return 'Изберете как да получите поръчката.';
      if (this.mode === 'office' && !this.hasOffice) return `Изберете офис или автомат на ${LABEL[this.courier]}.`;
      return '';
    }

    showError(msg) {
      this.error.textContent = msg;
      this.error.hidden = false;
      this.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (this.mode === 'office' && !this.hasOffice) setTimeout(() => this.input.focus({ preventScroll: true }), 400);
    }

    save(attributes, preset) {
      this.pending = true;
      this.saving = this.saving
        .then(() => fetch(`${window.Shopify?.routes?.root || '/'}cart/update.js`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ attributes }),
        }))
        .then(() => (preset ? presetCheckout(preset.mode, preset.office) : null))
        .catch(() => {})
        .finally(() => { this.pending = false; });
      return this.saving;
    }

    setMode(mode) {
      this.mode = mode;
      this.error.hidden = true;
      this.picker.hidden = mode !== 'office';
      if (mode === 'pickup') this.save({ 'Доставка': 'Вземане от магазина', 'Офис': '' }, { mode });
      if (mode === 'address') this.save({ 'Доставка': 'До адрес', 'Офис': '' }, { mode });
      if (mode === 'office') {
        this.hasOffice = false;
        this.chosen.hidden = true;
        this.find.hidden = false;
        this.save({ 'Доставка': `${LABEL[this.courier]} – офис/автомат`, 'Офис': '' }, { mode: 'office' });
        this.prefetch();
        this.search();
      }
    }

    setCourier(courier) {
      if (courier === this.courier && !this.hasOffice) return;
      this.courier = courier;
      this.querySelectorAll('.hm-dl__seg button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.courier === courier)));
      this.setMode('office');
    }

    reopen() {
      this.hasOffice = false;
      this.chosen.hidden = true;
      this.find.hidden = false;
      this.save({ 'Офис': '' });
      this.search();
      this.input.focus();
    }

    // A courier whose office list is still empty (e.g. Speedy before its API login is added) gets no tab.
    hideEmptyCouriers() {
      loadOffices(this.dataset.offices).then((d) => {
        const empty = Object.keys(LABEL).filter((c) => !d[c].length);
        if (!empty.length) return;
        empty.forEach((c) => { const b = this.querySelector(`.hm-dl__seg button[data-courier="${c}"]`); if (b) b.hidden = true; });
        const left = Object.keys(LABEL).filter((c) => d[c].length);
        if (left.length < 2) this.querySelector('.hm-dl__seg').hidden = true;
        if (empty.includes(this.courier) && left.length) {
          if (this.mode === 'office') this.setCourier(left[0]);
          else { this.courier = left[0]; this.querySelectorAll('.hm-dl__seg button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.courier === left[0]))); }
        }
        this.querySelectorAll('.hm-dl__opt small').forEach((s) => { if (left.length === 1) s.textContent = s.textContent.replace('Еконт или Спиди', LABEL[left[0]]); });
      }).catch(() => {});
    }

    prefetch() {
      loadOffices(this.dataset.offices).catch(() => {});
    }

    async data() {
      try {
        return (await loadOffices(this.dataset.offices))[this.courier];
      } catch {
        this.hint.textContent = 'Списъкът с офиси не се зареди. Опитайте отново.';
        return [];
      }
    }

    async search() {
      const q = norm(this.input.value);
      const all = await this.data();
      if (!all.length) { this.render([], 'Списъкът с офиси на ' + LABEL[this.courier] + ' още се подготвя. Изберете „До адрес“ или другия куриер.'); return; }
      if (q.length < 2) { this.render([], 'Напишете град или адрес, например „Търново“.'); return; }
      const words = q.split(' ');
      const hits = all.filter((o) => words.every((w) => o.key.includes(w)));
      hits.sort((a, b) => (norm(a.city).startsWith(words[0]) ? 0 : 1) - (norm(b.city).startsWith(words[0]) ? 0 : 1));
      this.render(hits.slice(0, MAX), hits.length ? (hits.length > MAX ? `Показани са ${MAX} от ${hits.length}. Уточнете търсенето.` : '') : 'Няма намерени офиси. Опитайте с името на града.');
    }

    near() {
      if (!navigator.geolocation) { this.hint.textContent = 'Телефонът не дава местоположение. Напишете града.'; return; }
      this.hint.textContent = 'Търсим най-близките…';
      navigator.geolocation.getCurrentPosition(async (p) => {
        const { latitude: la, longitude: lo } = p.coords;
        const all = (await this.data()).filter((o) => o.lat && o.lon);
        all.forEach((o) => { o.km = dist(la, lo, o.lat, o.lon); });
        this.input.value = '';
        this.render(all.sort((a, b) => a.km - b.km).slice(0, 10), '');
      }, () => { this.hint.textContent = 'Нямаме достъп до местоположението. Напишете града.'; }, { timeout: 8000, maximumAge: 600000 });
    }

    render(results, hint) {
      this.results = results;
      this.hint.textContent = hint || '';
      this.list.innerHTML = results.map((o, i) => {
        const km = o.km != null ? `<em>${o.km < 1 ? Math.round(o.km * 1000) + ' м' : o.km.toFixed(1).replace('.', ',') + ' км'}</em>` : '';
        const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        return `<li role="option" tabindex="0" data-i="${i}"><b>${esc(o.name)}</b>${km}<small>${esc(o.city)}${o.address ? ', ' + esc(o.address) : ''} · ${o.locker ? 'автомат' : 'офис'}</small></li>`;
      }).join('');
    }

    pick(o) {
      if (!o) return;
      const text = `${LABEL[this.courier]} ${o.locker ? 'автомат' : 'офис'} ${o.name}, ${o.city}${o.address ? ', ' + o.address : ''} (код ${o.id})`;
      this.hasOffice = true;
      this.error.hidden = true;
      this.chosen.querySelector('.hm-dl__chosen-text').textContent = text;
      this.chosen.hidden = false;
      this.find.hidden = true;
      const kind = o.locker ? 'автомат' : 'офис';
      this.save(
        { 'Доставка': `${LABEL[this.courier]} – офис/автомат`, 'Офис': text },
        {
          mode: 'office',
          office: {
            address1: `${LABEL[this.courier]} ${kind} ${o.name} (код ${o.id})`.slice(0, 255),
            address2: (o.address || '').slice(0, 255),
            city: o.city,
            zip: o.zip || undefined,
            countryCode: 'BG',
          },
        }
      );
    }
  }

  customElements.define('hm-delivery', HmDelivery);
})();
