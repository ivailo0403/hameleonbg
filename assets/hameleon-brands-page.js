/*
  Хамелеон: »Марки« page. Brand search (filters the logo cards and the A–Я list as you type)
  and the letter bar (dims letters with no match, marks the letter in view).
*/
(function () {
  var root = document.querySelector('[data-hm-brandx]');
  if (!root) return;
  var input = root.querySelector('[data-hm-brand-find]');
  var none = root.querySelector('[data-hm-brand-none]');
  var featured = root.querySelector('[data-hm-brand-featured]');
  var groups = Array.prototype.slice.call(root.querySelectorAll('[data-hm-brand-group]'));
  var letters = Array.prototype.slice.call(root.querySelectorAll('[data-hm-brand-letter]'));

  function norm(s) {
    return (s || '').toLowerCase().replace(/[\s\-–.'’]+/g, '');
  }

  function apply() {
    var q = norm(input.value);
    var hits = 0;
    groups.forEach(function (g, i) {
      var any = false;
      g.querySelectorAll('li[data-hm-brand]').forEach(function (li) {
        var hit = !q || norm(li.dataset.hmBrand).indexOf(q) !== -1;
        li.hidden = !hit;
        if (hit) any = true;
        if (hit && q) hits++;
      });
      g.hidden = !any;
      if (letters[i]) letters[i].classList.toggle('is-off', !any);
    });
    if (featured) {
      var fAny = false;
      featured.querySelectorAll('[data-hm-brand]').forEach(function (a) {
        var hit = !q || norm(a.dataset.hmBrand).indexOf(q) !== -1;
        a.parentElement.hidden = !hit;
        if (hit) fAny = true;
      });
      featured.hidden = !fAny;
    }
    if (none) none.hidden = !q || hits > 0;
  }

  if (input) {
    input.addEventListener('input', apply);
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var first = root.querySelector('.hm-brandx__group:not([hidden]) li:not([hidden]) a');
      if (first && input.value.trim()) window.location.href = first.href;
    });
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var i = groups.indexOf(en.target);
          letters.forEach(function (a, j) {
            a.classList.toggle('is-on', j === i);
          });
          var on = letters[i];
          if (on && on.parentElement.scrollWidth > on.parentElement.clientWidth) {
            on.parentElement.scrollTo({ left: on.offsetLeft - 16, behavior: 'smooth' });
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );
    groups.forEach(function (g) {
      io.observe(g);
    });
  }
})();
