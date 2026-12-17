/* Хамелеон: email sign-up slide-up. See snippets/hameleon-signup.liquid. */
(function () {
  var root = document.getElementById('hm-signup-root');
  var tpl = document.getElementById('hm-signup-tpl');
  if (!root || !tpl) return;

  var KEY_CLOSED = 'hm_su_closed', KEY_DONE = 'hm_su_done', KEY_VIEWS = 'hm_su_views';
  var DAY = 864e5;
  var params = new URLSearchParams(location.search);
  var forced = params.get('signup');
  var map = { guide: 'guide', gift: 'gift', '5': 'discount', discount: 'discount' };
  var offer = map[forced] || root.dataset.offer;
  var pending = null; try { pending = localStorage.getItem('hm_su_pending'); localStorage.removeItem('hm_su_pending'); } catch (e) {}
  var posted = params.get('customer_posted') === 'true' && (pending || location.hash === '#hm-signup-form');
  if (posted && pending) offer = pending;
  var failed = !posted && location.hash === '#hm-signup-form' && tpl.content.querySelector('[data-hm-su-errors]');
  if (!offer || offer === 'off') return;

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  if (!forced && !posted && !failed) {
    if (store(KEY_DONE)) return;
    var closed = +store(KEY_CLOSED) || 0;
    if (closed && Date.now() - closed < 30 * DAY) return;
  }

  var el, opened = false, lastFocus;

  function cookieBannerUp() {
    var b = document.getElementById('shopify-pc__banner');
    if (b && b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden') return true;
    try {
      var cp = window.Shopify && Shopify.customerPrivacy;
      if (cp && cp.shouldShowBanner && cp.shouldShowBanner()) {
        var c = cp.currentVisitorConsent && cp.currentVisitorConsent();
        if (c && c.marketing === '' && c.analytics === '') return true;
      }
    } catch (e) {}
    return false;
  }

  function loadCss(cb) {
    if (document.querySelector('link[data-hm-su-css]')) return cb();
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = root.dataset.css; l.setAttribute('data-hm-su-css', '');
    l.onload = cb; l.onerror = cb;
    document.head.appendChild(l);
  }

  function build() {
    el = tpl.content.firstElementChild.cloneNode(true);
    el.setAttribute('data-offer', offer);
    el.querySelectorAll('[data-for]').forEach(function (n) { if (n.getAttribute('data-for') !== offer) n.remove(); });
    el.querySelector('[data-hm-su-tags]').value = 'abonat, signup-' + offer;
    el.addEventListener('click', function (e) { if (e.target.closest('[data-hm-su-close]')) close(true); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true); });
    var copy = el.querySelector('[data-hm-su-copy]');
    if (copy) copy.addEventListener('click', function () {
      var t = copy.getAttribute('data-hm-su-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () {
        copy.querySelector('small').textContent = 'Копирано ✓';
      }).catch(function () {});
    });
    el.querySelector('form').addEventListener('submit', submit);
    document.body.appendChild(el);
  }

  function open(done) {
    if (opened) return;
    if (!forced && !posted && !failed && cookieBannerUp()) { setTimeout(function () { open(done); }, 4000); return; }
    opened = true;
    loadCss(function () {
      build();
      if (done) showDone();
      lastFocus = document.activeElement;
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-open'); }); });
      if (!matchMedia('(hover: none)').matches) {
        var f = el.querySelector('#hm-su-email'); if (f && !done) setTimeout(function () { f.focus({ preventScroll: true }); }, 350);
      }
      publish('hameleon_signup_view');
    });
  }

  function close(user) {
    if (!el) return;
    el.classList.remove('is-open');
    if (user && !el.classList.contains('is-done')) store(KEY_CLOSED, String(Date.now()));
    setTimeout(function () { el.remove(); el = null; }, 400);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  function err(msg) {
    var p = el.querySelector('[data-hm-su-err]');
    p.textContent = msg; p.hidden = !msg;
  }

  function showDone() {
    el.classList.add('is-done');
    el.querySelector('[data-hm-su-fields]').hidden = true;
    el.querySelectorAll('.hm-su__offer').forEach(function (n) { n.hidden = true; });
    el.querySelector('[data-hm-su-done]').hidden = false;
    store(KEY_DONE, '1');
  }

  function nativeSubmit(form) { store('hm_su_pending', offer); form.removeEventListener('submit', submit); form.submit(); }

  function ok() { showDone(); publish('hameleon_signup', { offer: offer }); }

  function submit(e) {
    e.preventDefault();
    var form = e.currentTarget;
    var email = form.querySelector('#hm-su-email');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) { err('Моля, въведете валиден имейл.'); email.focus(); return; }
    if (!form.querySelector('[data-hm-su-consent]').checked) { err('Моля, отбележете съгласието, за да ви изпратим имейла.'); return; }
    err('');
    var btn = form.querySelector('[data-hm-su-submit]');
    btn.disabled = true; btn.classList.add('is-loading');
    fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'text/html' } })
      .then(function (r) {
        if (/challenge/.test(r.url)) { nativeSubmit(form); return; }
        if (/customer_posted=true/.test(r.url)) return ok();
        if (r.status >= 400) return err(r.status === 429 ? 'Твърде много опити. Опитайте отново след минута.' : 'Нещо не се получи. Проверете имейла и опитайте пак.');
        return r.text().then(function (html) {
          var doc = new DOMParser().parseFromString(html, 'text/html');
          var t = doc.getElementById('hm-signup-tpl');
          var e = t && t.content.querySelector('[data-hm-su-errors]');
          if (e && /taken|вече|already/i.test(e.textContent)) return ok();
          if (e) return err('Нещо не се получи. Проверете имейла и опитайте пак.');
          nativeSubmit(form);
        });
      })
      .catch(function () { nativeSubmit(form); })
      .finally(function () { btn.disabled = false; btn.classList.remove('is-loading'); });
  }

  function publish(name, data) {
    try { window.Shopify && Shopify.analytics && Shopify.analytics.publish(name, data || { offer: offer }); } catch (e) {}
  }

  // Triggers
  if (forced) { open(false); return; }
  if (failed) { open(false); setTimeout(function () { el && err('Нещо не се получи. Проверете имейла и опитайте пак.'); }, 500); return; }
  if (posted) { open(true); publish('hameleon_signup', { offer: offer }); return; }

  var views = (+sessionStorage.getItem(KEY_VIEWS) || 0) + 1;
  try { sessionStorage.setItem(KEY_VIEWS, views); } catch (e) {}
  var delay = Math.max(5, +root.dataset.delay || 30) * 1000;
  if (views >= 2) setTimeout(function () { open(false); }, 6000);
  else setTimeout(function () { open(false); }, delay);

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    setTimeout(function () {
      document.addEventListener('mouseout', function exit(e) {
        if (!e.relatedTarget && e.clientY <= 0) { document.removeEventListener('mouseout', exit); open(false); }
      });
    }, 5000);
  }
})();
