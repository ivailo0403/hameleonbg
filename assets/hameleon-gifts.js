/* Хамелеон: gift levels in the cart. Reads #hm-gifts-config (snippets/hameleon-gifts.liquid),
   then keeps the cart in step: adds each gift the order total has reached (quantity 1, line
   property _hm_gift) and removes gifts the cart no longer earns, including gift products added
   by hand. Runs on page load and after every cart change, then asks the cart to re-render. */
(() => {
  const el = document.getElementById('hm-gifts-config');
  if (!el) return;
  let config;
  try {
    config = JSON.parse(el.textContent);
  } catch (e) {
    return;
  }
  const levels = (config.levels || []).sort((a, b) => a.min - b.min);
  const giftIds = new Set(levels.map((l) => l.variant));
  const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
  const SOURCE = 'hm-gifts';
  let busy = false;
  let again = false;

  const earned = (total) => {
    const reached = levels.filter((l) => total >= l.min);
    if (!reached.length) return [];
    return config.stack ? reached : [reached[reached.length - 1]];
  };

  const post = (url, body) =>
    fetch(root + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => r.json());

  async function sync() {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      const cart = await fetch(root + 'cart.js', { headers: { Accept: 'application/json' } }).then((r) => r.json());
      // Gifts cost 0 €, so the total is what the customer pays for everything else.
      const want = new Set(earned(cart.total_price).map((l) => l.variant));
      const updates = {};
      const have = new Set();
      let changed = false;

      cart.items.forEach((item) => {
        const isGiftLine = item.properties && item.properties._hm_gift;
        if (!isGiftLine && !giftIds.has(item.variant_id)) return;
        if (isGiftLine && want.has(item.variant_id) && !have.has(item.variant_id)) {
          have.add(item.variant_id);
          if (item.quantity !== 1) {
            updates[item.key] = 1;
            changed = true;
          }
        } else {
          updates[item.key] = 0;
          changed = true;
        }
      });

      if (changed) await post('cart/update.js', { updates });

      const add = [...want]
        .filter((id) => !have.has(id))
        .map((id) => ({ id, quantity: 1, properties: { _hm_gift: '1' } }));
      if (add.length && cart.item_count > 0) {
        await post('cart/add.js', { items: add }).catch(() => null);
        changed = true;
      }

      if (changed) rerender();
    } catch (e) {
      /* The cart still works without gifts. */
    } finally {
      busy = false;
      if (again) {
        again = false;
        sync();
      }
    }
  }

  function rerender() {
    // cart-items and cart-drawer-items re-render themselves on this event (Dawn assets/cart.js).
    if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
      publish(PUB_SUB_EVENTS.cartUpdate, { source: SOURCE });
    }
    updateBubble();
  }

  function updateBubble() {
    fetch(root + 'cart.js')
      .then((r) => r.json())
      .then((cart) => {
        document.querySelectorAll('.cart-count-bubble span[aria-hidden="true"]').forEach((s) => {
          s.textContent = cart.item_count < 100 ? cart.item_count : '';
        });
      })
      .catch(() => null);
  }

  const start = () => {
    sync();
    if (typeof subscribe === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
      subscribe(PUB_SUB_EVENTS.cartUpdate, (event) => {
        if (event && event.source === SOURCE) return;
        sync();
      });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
