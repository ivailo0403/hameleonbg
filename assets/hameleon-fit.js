/* Хамелеон: »Пасва с …« card. Shows the group for the selected variant's width,
   sums the ticked items and adds them to the cart together with the product. */
(function () {
  function fmt(cents, format) {
    var n = (cents / 100).toFixed(2).split('.');
    n[0] = n[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var comma = n.join(',');
    return (format || '{{amount_with_comma_separator}} €')
      .replace(/\{\{\s*amount_with_comma_separator\s*\}\}/, comma)
      .replace(/\{\{\s*amount\s*\}\}/, (cents / 100).toFixed(2))
      .replace(/\{\{\s*amount_no_decimals\w*\s*\}\}/, Math.round(cents / 100));
  }

  function init(root) {
    if (root.dataset.hmFitReady) return;
    root.dataset.hmFitReady = '1';
    var map = {};
    try { map = JSON.parse(root.querySelector('[data-hm-fit-map]').textContent); } catch (e) {}
    var money = root.dataset.money;
    var section = root.closest('section, .shopify-section') || document;
    var form = section.querySelector('form[action*="/cart/add"]') || document.querySelector('form[action*="/cart/add"]');

    function variantId() {
      var i = form && form.querySelector('[name="id"]');
      return i ? i.value : null;
    }
    function qty() {
      var q = section.querySelector('input[name="quantity"]');
      var n = q ? parseInt(q.value, 10) : 1;
      return n > 0 ? n : 1;
    }
    function entry() { return map[variantId()] || [0, 0]; }
    function groups() { return root.querySelectorAll('[data-hm-fit-w]'); }

    function total(g) {
      var sum = (entry()[1] || 0) * qty(), n = 0;
      g.querySelectorAll('[data-hm-fit-item]').forEach(function (c) {
        if (c.checked) { sum += parseInt(c.dataset.price, 10) || 0; n++; }
      });
      var t = g.querySelector('[data-hm-fit-total]');
      var go = g.querySelector('[data-hm-fit-go]');
      if (t) t.textContent = fmt(sum, money);
      var lab = g.querySelector('[data-hm-fit-label]');
      if (lab) lab.textContent = root.dataset.self + ' + ' + n + (n === 1 ? ' избран' : ' избрани');
      if (go) go.disabled = n === 0;
    }

    function show(id) {
      var w = (map[id] || [])[0];
      var any = false;
      groups().forEach(function (g) {
        var on = w && String(g.dataset.hmFitW) === String(w);
        g.hidden = !on;
        if (on) { any = true; total(g); }
      });
      root.hidden = !any;
    }

    section.addEventListener('change', function (e) {
      if (e.target.name === 'quantity') groups().forEach(function (g) { if (!g.hidden) total(g); });
    });
    root.addEventListener('change', function (e) {
      if (e.target.matches('[data-hm-fit-item]')) total(e.target.closest('[data-hm-fit-w]'));
    });

    root.addEventListener('click', function (e) {
      var go = e.target.closest('[data-hm-fit-go]');
      if (!go || go.disabled) return;
      var g = go.closest('[data-hm-fit-w]');
      var err = g.querySelector('[data-hm-fit-err]');
      var items = [];
      var v = variantId();
      if (v) items.push({ id: parseInt(v, 10), quantity: qty() });
      g.querySelectorAll('[data-hm-fit-item]:checked').forEach(function (c) {
        items.push({ id: parseInt(c.value, 10), quantity: 1 });
      });
      if (!items.length) return;
      go.setAttribute('aria-busy', 'true');
      if (err) err.hidden = true;
      var root_ = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';
      fetch(root_ + 'cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ items: items })
      }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        window.location.href = root_ + 'cart';
      }).catch(function () {
        go.removeAttribute('aria-busy');
        if (err) err.hidden = false;
      });
    });

    if (window.subscribe && window.PUB_SUB_EVENTS && PUB_SUB_EVENTS.variantChange) {
      subscribe(PUB_SUB_EVENTS.variantChange, function (ev) {
        var d = ev && ev.data;
        if (d && d.variant) show(String(d.variant.id));
      });
    }
    if (form) {
      form.addEventListener('change', function () { var id = variantId(); if (id) show(id); });
    }
    var start = variantId();
    if (start && map[start] !== undefined) show(start);
    else groups().forEach(function (g) { if (!g.hidden) total(g); });
  }

  function boot() { document.querySelectorAll('[data-hm-fit]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('shopify:section:load', boot);
})();
