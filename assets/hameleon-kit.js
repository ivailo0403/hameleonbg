/* Хамелеон: »Комплект за стаята«. Sums the paint and the ticked accessories (accessories at the kit
   price) and adds them together: the paint with the colour from the product form, then the cart. */
(function () {
  function fmt(cents, format) {
    var n = (Math.max(cents, 0) / 100).toFixed(2).split('.');
    n[0] = n[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (format || '{{amount_with_comma_separator}} €')
      .replace(/\{\{\s*amount_with_comma_separator\s*\}\}/, n.join(','))
      .replace(/\{\{\s*amount\s*\}\}/, (cents / 100).toFixed(2))
      .replace(/\{\{\s*amount_no_decimals\w*\s*\}\}/, Math.round(cents / 100));
  }

  function init(root) {
    if (root.dataset.hmKitReady) return;
    root.dataset.hmKitReady = '1';
    var form = document.getElementById(root.dataset.form) || document.querySelector('form[action*="/cart/add"]');
    var keep = parseInt(root.dataset.keep, 10) || 100;
    var money = root.dataset.money;
    var prices = {};
    try { prices = JSON.parse(root.querySelector('[data-hm-kit-prices]').textContent); } catch (e) {}

    function variantId() {
      var i = form && form.querySelector('[name="id"]');
      return i ? i.value : null;
    }
    function qty() {
      var q = form && (form.querySelector('[name="quantity"]') || document.querySelector('input[name="quantity"][form="' + form.id + '"]'));
      var n = q ? parseInt(q.value, 10) : 1;
      return n > 0 ? n : 1;
    }

    function total() {
      var p = prices[variantId()] || [0, ''];
      var paint = (p[0] || 0) * qty();
      var full = paint, now = paint, n = 1;
      root.querySelectorAll('[data-hm-kit-item]').forEach(function (c) {
        if (!c.checked) return;
        var price = parseInt(c.dataset.price, 10) || 0;
        full += price;
        now += Math.floor((price * keep) / 100);
        n++;
      });
      root.querySelector('[data-hm-kit-total]').textContent = fmt(now, money);
      root.querySelector('[data-hm-kit-was]').textContent = full > now ? fmt(full, money) : '';
      root.querySelector('[data-hm-kit-count]').textContent = n + (n === 1 ? ' продукт' : ' продукта');
      var note = root.querySelector('[data-hm-kit-note]');
      note.textContent = full > now
        ? 'Пестите ' + fmt(full - now, money) + '. Махнете отметката от това, което вече имате.'
        : 'Махнете отметката от това, което вече имате.';
      var priceEl = root.querySelector('[data-hm-kit-paint-price]');
      if (priceEl) priceEl.textContent = fmt(paint, money);
      var sub = root.querySelector('[data-hm-kit-paint-sub]');
      if (sub && p[1] && p[1] !== 'Default Title') sub.textContent = 'Вашата боя · ' + (qty() > 1 ? qty() + ' × ' : '') + p[1];
    }

    function colourMissing() {
      var c = document.querySelector('hameleon-product-color[data-form="' + (form && form.id) + '"]');
      return c && c.hasAttribute('data-required') && !c.color && !c.isWhite;
    }

    root.addEventListener('change', function (e) {
      if (e.target.matches('[data-hm-kit-item]')) total();
    });
    document.addEventListener('change', function (e) {
      if (form && (e.target.form === form || e.target.name === 'quantity')) setTimeout(total, 0);
    });
    if (window.subscribe && window.PUB_SUB_EVENTS && PUB_SUB_EVENTS.variantChange) {
      subscribe(PUB_SUB_EVENTS.variantChange, function () { setTimeout(total, 0); });
    }

    root.addEventListener('click', function (e) {
      var go = e.target.closest('[data-hm-kit-go]');
      if (!go || go.getAttribute('aria-busy') === 'true' || !form) return;
      // No colour yet: let the product form show its own "choose a colour" message.
      if (colourMissing()) {
        if (form.requestSubmit) form.requestSubmit();
        return;
      }
      var err = root.querySelector('[data-hm-kit-err]');
      var data = new FormData(form);
      var paint = { id: parseInt(data.get('id'), 10), quantity: qty(), properties: {} };
      data.forEach(function (value, key) {
        var m = key.match(/^properties\[(.+)\]$/);
        if (m && value !== '') paint.properties[m[1]] = value;
      });
      var items = [paint];
      root.querySelectorAll('[data-hm-kit-item]:checked').forEach(function (c) {
        items.push({ id: parseInt(c.value, 10), quantity: 1 });
      });
      go.setAttribute('aria-busy', 'true');
      err.hidden = true;
      var base = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';
      fetch(base + 'cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ items: items })
      }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        window.location.href = base + 'cart';
      }).catch(function () {
        go.removeAttribute('aria-busy');
        err.hidden = false;
      });
    });

    total();
  }

  function boot() { document.querySelectorAll('[data-hm-kit]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('shopify:section:load', boot);
})();
