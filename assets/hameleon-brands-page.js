/*
  Хамелеон: »Марки« page. Brand search (as you type), letter chips (show one letter)
  and sorting (А–Я / most products). All on the one grid of brand cards.
*/
(function () {
  var root = document.querySelector('[data-hm-brandx]');
  if (!root) return;
  var grid = root.querySelector('[data-hm-brand-grid]');
  var input = root.querySelector('[data-hm-brand-find]');
  var none = root.querySelector('[data-hm-brand-none]');
  var letters = Array.prototype.slice.call(root.querySelectorAll('[data-hm-brand-letter]'));
  var sorts = Array.prototype.slice.call(root.querySelectorAll('[data-hm-brand-sort]'));
  var items = Array.prototype.slice.call(grid.children);
  var letter = '';

  function norm(s) {
    return (s || '').toLowerCase().replace(/[\s\-–.'’]+/g, '');
  }

  function apply() {
    var q = input ? norm(input.value) : '';
    var shown = 0;
    var withQuery = {};
    items.forEach(function (li) {
      var hitQ = !q || norm(li.dataset.hmBrand).indexOf(q) !== -1;
      if (hitQ) withQuery[li.dataset.letter] = true;
      var hit = hitQ && (!letter || li.dataset.letter === letter);
      li.hidden = !hit;
      if (hit) shown++;
    });
    letters.forEach(function (b) {
      var l = b.dataset.hmBrandLetter;
      b.classList.toggle('is-on', l === letter);
      if (l) b.classList.toggle('is-off', !withQuery[l]);
    });
    if (none) none.hidden = shown > 0;
  }

  letters.forEach(function (b) {
    b.addEventListener('click', function () {
      letter = b.dataset.hmBrandLetter;
      apply();
    });
  });

  sorts.forEach(function (b) {
    b.addEventListener('click', function () {
      var mode = b.dataset.hmBrandSort;
      sorts.forEach(function (x) {
        x.classList.toggle('is-on', x === b);
      });
      var sorted = items.slice();
      if (mode === 'count') {
        sorted.sort(function (a, c) {
          return Number(c.dataset.n) - Number(a.dataset.n);
        });
      }
      sorted.forEach(function (li) {
        grid.appendChild(li);
      });
    });
  });

  if (input) {
    input.addEventListener('input', function () {
      if (input.value.trim()) letter = '';
      apply();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var first = grid.querySelector('li:not([hidden]) a');
      if (first && input.value.trim()) window.location.href = first.href;
    });
  }
})();
