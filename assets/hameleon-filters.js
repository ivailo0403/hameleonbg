/*
  Хамелеон: collection filters (vertical layout).
  - Desktop: Dawn's vertical form is a sticky sidebar.
  - Phone: the same form opens as a bottom sheet from the »Филтри« button; results update behind it.
  - Brand search inside the Марка list (does not submit the form).
  - Subcategory chips above the grid update the page without a reload.
*/
(function () {
  var OPEN = 'hm-fsheet-open';

  function sheet() {
    return document.querySelector('.hm-fsheet');
  }

  function open() {
    var el = sheet();
    if (!el) return;
    document.documentElement.classList.add(OPEN);
    var btn = document.querySelector('[data-hm-fsheet-open]');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    var focusEl = el.querySelector('.hm-fsheet__x');
    if (focusEl) focusEl.focus({ preventScroll: true });
  }

  function close() {
    if (!document.documentElement.classList.contains(OPEN)) return;
    document.documentElement.classList.remove(OPEN);
    var btn = document.querySelector('[data-hm-fsheet-open]');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      btn.focus({ preventScroll: true });
    }
  }

  function sync() {
    var countEl = document.getElementById('ProductCount');
    var n = countEl ? parseInt(countEl.dataset.productCount, 10) : NaN;
    document.querySelectorAll('[data-hm-fsheet-count]').forEach(function (el) {
      if (!isNaN(n)) el.textContent = n;
      var btn = el.closest('button');
      if (btn && !isNaN(n)) btn.lastChild.textContent = n === 1 ? ' продукт' : ' продукта';
    });

    var active = document.querySelectorAll(
      '.active-facets-desktop facet-remove:not(.active-facets__button-wrapper)'
    ).length;
    document.querySelectorAll('[data-hm-fbtn-count]').forEach(function (el) {
      el.textContent = active;
      el.classList.toggle('is-empty', active === 0);
    });
  }

  function filterBrands(input) {
    var q = input.value.trim().toLowerCase();
    var display = input.closest('.facets__display-vertical');
    if (!display) return;
    display.classList.toggle('hm-fsearching', q !== '');
    display.querySelectorAll('.facets__item').forEach(function (li) {
      var label = li.querySelector('.facet-checkbox__text-label');
      var hit = !q || (label && label.textContent.toLowerCase().indexOf(q) !== -1);
      li.classList.toggle('hm-match', !!q && hit);
      li.classList.toggle('hm-nomatch', !!q && !hit);
    });
  }

  document.addEventListener('click', function (event) {
    var t = event.target;
    if (t.closest('[data-hm-fsheet-open]')) {
      event.preventDefault();
      open();
      return;
    }
    if (t.closest('[data-hm-fsheet-close]')) {
      event.preventDefault();
      close();
      return;
    }
    if (document.documentElement.classList.contains(OPEN) && t.classList && t.classList.contains('hm-fsheet')) {
      close(); // tap on the dimmed backdrop
      return;
    }
    var chip = t.closest('[data-hm-subchip]');
    if (chip && typeof FacetFiltersForm !== 'undefined') {
      event.preventDefault();
      var href = chip.getAttribute('href') || '';
      var i = href.indexOf('?');
      FacetFiltersForm.renderPage(i === -1 ? '' : href.slice(i + 1));
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') close();
  });

  // Capture phase: the brand search must not trigger Dawn's auto-submit on 'input'.
  document.addEventListener(
    'input',
    function (event) {
      if (event.target.matches && event.target.matches('[data-hm-fsearch]')) {
        event.stopPropagation();
        filterBrands(event.target);
      }
    },
    true
  );
  document.addEventListener(
    'keydown',
    function (event) {
      if (event.key === 'Enter' && event.target.matches && event.target.matches('[data-hm-fsearch]')) {
        event.preventDefault();
      }
    },
    true
  );

  function observe() {
    var targets = [document.getElementById('ProductCount'), document.querySelector('.active-facets-desktop')];
    var mo = new MutationObserver(sync);
    targets.forEach(function (el) {
      if (el) mo.observe(el, { childList: true, subtree: true, attributes: true, characterData: true });
    });
    // Leaving the phone/tablet layout with the sheet open: unlock the page.
    window.matchMedia('(min-width: 990px)').addEventListener('change', function (mq) {
      if (mq.matches) document.documentElement.classList.remove(OPEN);
    });
    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', observe);
  } else {
    observe();
  }
})();
