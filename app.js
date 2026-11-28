/*
 * NOVASHOP - an educational, browser-only e-commerce demonstration.
 * SECURITY NOTICE: authentication, inventory, payment and tracking are simulated.
 * No server, bank, payment gateway or delivery company is connected.
 */
(() => {
  'use strict';

  const STORAGE_KEYS = Object.freeze({
    user: 'novashop_demo_session_v1',
    cart: 'novashop_demo_cart_v1',
    orders: 'novashop_demo_orders_v1'
  });
  const DEMO_ACCOUNT = Object.freeze({ email: 'demo@novashop.ir', password: 'Demo@1234', name: 'کاربر نمونه' });
  const SHIPPING_FEE = 95000;
  const FREE_SHIPPING_AT = 7000000;
  const MAX_QUANTITY = 9;
  const PRODUCTS = Object.freeze([
    { id: 'nova-watch', name: 'ساعت هوشمند Nova Active', category: 'گجت هوشمند', description: 'نمایشگر شفاف، طراحی مینیمال و همراه لحظه‌های پرتحرک تو.', price: 5750000, image: 'assets/watch.svg', imageClass: 'product-image--watch', label: 'انتخاب ویژه' },
    { id: 'nova-air', name: 'ایرباد بی‌سیم Nova Air', category: 'صوتی و تصویری', description: 'طراحی سبک، صدای شفاف و یک تجربه راحت برای هر روز.', price: 3890000, image: 'assets/earbuds.svg', imageClass: 'product-image--earbuds', label: 'پرفروش نمایشی' }
  ]);
  const ORDER_STAGES = Object.freeze(['ثبت سفارش', 'تأیید پرداخت', 'آماده‌سازی سفارش', 'تحویل به حمل‌ونقل', 'تحویل سفارش']);
  const numberFormat = new Intl.NumberFormat('fa-IR');
  const dateFormat = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const timestampFormat = new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  let toastTimeout;

  const $ = (selector, root = document) => root.querySelector(selector);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const money = (amount) => `${numberFormat.format(amount)} تومان`;
  const findProduct = (id) => PRODUCTS.find((product) => product.id === id);
  const safeDate = (value, withTime = false) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'نامشخص' : (withTime ? timestampFormat : dateFormat).format(date);
  };
  function readJSON(store, key, fallback) {
    try { const value = store.getItem(key); return value === null ? fallback : JSON.parse(value); }
    catch { return fallback; }
  }
  function writeJSON(store, key, data) {
    try { store.setItem(key, JSON.stringify(data)); return true; }
    catch { return false; }
  }
  function currentUser() {
    const user = readJSON(sessionStorage, STORAGE_KEYS.user, null);
    return user && user.email === DEMO_ACCOUNT.email ? user : null;
  }
  function requireLogin() {
    if (currentUser()) return true;
    window.location.replace('index.html');
    return false;
  }
  function getCart() {
    const raw = readJSON(localStorage, STORAGE_KEYS.cart, []);
    if (!Array.isArray(raw)) return [];
    const counts = new Map();
    for (const item of raw) {
      if (!item || typeof item.id !== 'string' || !findProduct(item.id)) continue;
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) continue;
      counts.set(item.id, Math.min(MAX_QUANTITY, (counts.get(item.id) || 0) + quantity));
    }
    return [...counts].map(([id, quantity]) => ({ id, quantity }));
  }
  function saveCart(cart) { return writeJSON(localStorage, STORAGE_KEYS.cart, cart); }
  function getOrders() {
    const data = readJSON(localStorage, STORAGE_KEYS.orders, []);
    return Array.isArray(data) ? data.filter((order) => order && typeof order.code === 'string' && Array.isArray(order.items)) : [];
  }
  function saveOrders(orders) { return writeJSON(localStorage, STORAGE_KEYS.orders, orders); }
  function cartTotals(cart) {
    const subtotal = cart.reduce((sum, item) => sum + findProduct(item.id).price * item.quantity, 0);
    const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : SHIPPING_FEE;
    return { subtotal, shipping, total: subtotal + shipping };
  }
  function cartQuantity(cart) { return cart.reduce((sum, item) => sum + item.quantity, 0); }
  function setText(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; }
  function notify(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 2800);
  }
  function bindSharedUI() {
    setText('headerGreeting', `سلام، ${DEMO_ACCOUNT.name}`);
    document.querySelectorAll('[data-logout]').forEach((button) => button.addEventListener('click', () => {
      try { sessionStorage.removeItem(STORAGE_KEYS.user); } catch { /* ignore demo storage errors */ }
      window.location.assign('index.html');
    }));
  }

  // -------- Login --------
  function initLogin() {
    if (currentUser()) { window.location.replace('shop.html'); return; }
    const form = $('#loginForm');
    const email = $('#loginEmail');
    const password = $('#loginPassword');
    const error = $('#loginError');
    $('#fillDemo').addEventListener('click', () => {
      email.value = DEMO_ACCOUNT.email;
      password.value = DEMO_ACCOUNT.password;
      error.hidden = true;
      email.focus();
    });
    $('#togglePassword').addEventListener('click', (event) => {
      const visible = password.type === 'password';
      password.type = visible ? 'text' : 'password';
      event.currentTarget.textContent = visible ? 'پنهان' : 'نمایش';
      event.currentTarget.setAttribute('aria-pressed', String(visible));
      event.currentTarget.setAttribute('aria-label', visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور');
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      error.hidden = true;
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (email.value.trim().toLowerCase() !== DEMO_ACCOUNT.email || password.value !== DEMO_ACCOUNT.password) {
        error.textContent = 'ایمیل یا رمز عبور اشتباه است. از اطلاعات حساب آزمایشی استفاده کن.';
        error.hidden = false;
        return;
      }
      if (!writeJSON(sessionStorage, STORAGE_KEYS.user, { email: DEMO_ACCOUNT.email, name: DEMO_ACCOUNT.name })) {
        error.textContent = 'مرورگر اجازه ذخیره نشست را نمی‌دهد. پروژه را از طریق سرور محلی باز کن.';
        error.hidden = false;
        return;
      }
      window.location.assign('shop.html');
    });
  }

  // -------- Catalog / cart --------
  function renderProducts() {
    const grid = $('#productGrid');
    if (!grid) return;
    grid.innerHTML = PRODUCTS.map((product) => `
      <article class="product-card">
        <div class="product-image ${product.imageClass}"><span class="product-label">${escapeHtml(product.label)}</span><img src="${product.image}" alt="${escapeHtml(product.name)}"></div>
        <div class="product-card-content"><span class="product-category">${escapeHtml(product.category)}</span><h3>${escapeHtml(product.name)}</h3><p class="product-description">${escapeHtml(product.description)}</p>
          <div class="product-price-row"><span class="product-price">${money(product.price).replace(' تومان', '')} <small>تومان</small></span><span class="stock-status">آماده خرید</span></div>
          <button type="button" class="add-to-cart" data-add="${product.id}"><span aria-hidden="true">＋</span> افزودن به سبد خرید</button>
        </div>
      </article>`).join('');
    grid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-add]');
      if (!button) return;
      const product = findProduct(button.dataset.add);
      if (!product) return;
      const cart = getCart();
      const existing = cart.find((item) => item.id === product.id);
      if (existing && existing.quantity >= MAX_QUANTITY) { notify(`حداکثر ${numberFormat.format(MAX_QUANTITY)} عدد از هر محصول قابل افزودن است.`); return; }
      if (existing) existing.quantity += 1;
      else cart.push({ id: product.id, quantity: 1 });
      if (!saveCart(cart)) { notify('ذخیره سبد خرید در این مرورگر ممکن نیست.'); return; }
      renderCart();
      notify(`${product.name} به سبد خرید اضافه شد.`);
    });
  }
  function renderCart() {
    const cart = getCart();
    const { subtotal, shipping, total } = cartTotals(cart);
    const items = $('#cartItems');
    if (!items) return;
    const count = cartQuantity(cart);
    setText('headerCartCount', numberFormat.format(count));
    setText('cartCount', `${numberFormat.format(count)} کالا`);
    setText('cartSubtotal', money(subtotal));
    setText('cartShipping', !cart.length ? '—' : shipping ? money(shipping) : 'رایگان');
    setText('cartTotal', money(total));
    const checkoutButton = $('#checkoutButton');
    checkoutButton.disabled = cart.length === 0;
    if (!cart.length) {
      items.innerHTML = '<div class="cart-empty"><div class="empty-cart-icon">🛍</div><h3>سبد خریدت خالی است</h3><p>یکی از محصولات را انتخاب کن و به سبد خرید اضافه کن.</p></div>';
      return;
    }
    items.innerHTML = cart.map((item) => {
      const product = findProduct(item.id);
      return `<div class="cart-item"><div class="cart-item-img"><img src="${product.image}" alt=""></div><div class="cart-item-info"><h3>${escapeHtml(product.name)}</h3><p>${money(product.price * item.quantity)}</p><div class="cart-controls"><div class="qty-control"><button type="button" data-action="increment" data-id="${item.id}" aria-label="افزایش تعداد ${escapeHtml(product.name)}">+</button><span>${numberFormat.format(item.quantity)}</span><button type="button" data-action="decrement" data-id="${item.id}" aria-label="کاهش تعداد ${escapeHtml(product.name)}">−</button></div><button type="button" class="remove-item" data-action="remove" data-id="${item.id}">حذف</button></div></div></div>`;
    }).join('');
  }
  function renderOrderRows(targetSelector) {
    const target = $(targetSelector);
    if (!target) return;
    const orders = getOrders();
    if (orders.length === 0) { target.innerHTML = '<div class="no-orders">هنوز سفارشی ثبت نشده است. پس از اولین خرید، سفارش‌ها اینجا نمایش داده می‌شوند.</div>'; return; }
    target.innerHTML = `<div class="orders-list">${orders.slice(0, 7).map((order) => {
      const code = escapeHtml(order.code);
      const status = ORDER_STAGES[Math.min(ORDER_STAGES.length - 1, Math.max(0, Number(order.stage) || 0))];
      return `<article class="order-row"><div><strong>${escapeHtml(order.id)}</strong><small>${safeDate(order.createdAt)}</small></div><div><span class="status-tag ${Number(order.stage) === 4 ? 'delivered' : ''}">${status}</span></div><div class="order-sum">${money(Number(order.total) || 0)}</div><a class="order-link" href="tracking.html?code=${encodeURIComponent(order.code)}">پیگیری ←</a></article>`;
    }).join('')}</div>`;
  }
  function initShop() {
    renderProducts();
    renderCart();
    renderOrderRows('#recentOrders');
    setText('welcomeName', DEMO_ACCOUNT.name);
    setText('todayDate', dateFormat.format(new Date()));
    $('#cartItems').addEventListener('click', (event) => {
      const button = event.target.closest('[data-action][data-id]');
      if (!button) return;
      const cart = getCart();
      const item = cart.find((entry) => entry.id === button.dataset.id);
      if (!item) return;
      if (button.dataset.action === 'increment') {
        if (item.quantity >= MAX_QUANTITY) { notify('به حداکثر تعداد قابل خرید رسیدی.'); return; }
        item.quantity += 1;
      } else if (button.dataset.action === 'decrement') {
        item.quantity -= 1;
      } else if (button.dataset.action === 'remove') {
        item.quantity = 0;
      }
      const updated = cart.filter((entry) => entry.quantity > 0);
      if (!saveCart(updated)) { notify('ذخیره تغییرات سبد خرید ممکن نیست.'); return; }
      renderCart();
    });
    $('#checkoutButton').addEventListener('click', () => {
      if (getCart().length) window.location.assign('checkout.html');
    });
  }

  // -------- Checkout --------
  function renderCheckout() {
    const cart = getCart();
    const container = $('#checkoutContent');
    if (!cart.length) {
      container.innerHTML = '<div class="checkout-empty"><div class="empty-illustration">🛒</div><h2>سبد خرید خالی است</h2><p>برای ادامه، ابتدا محصول موردنظرت را به سبد خرید اضافه کن.</p><a class="btn btn-primary" href="shop.html">بازگشت به فروشگاه ←</a></div>';
      return false;
    }
    const { subtotal, shipping, total } = cartTotals(cart);
    $('#checkoutItems').innerHTML = cart.map((item) => {
      const product = findProduct(item.id);
      return `<article class="checkout-item"><div class="checkout-item-image"><img src="${product.image}" alt=""></div><div class="checkout-item-body"><h3>${escapeHtml(product.name)}</h3><p>تعداد: ${numberFormat.format(item.quantity)}</p></div><div class="checkout-item-price">${money(product.price * item.quantity)}</div></article>`;
    }).join('');
    setText('checkoutSubtotal', money(subtotal));
    setText('checkoutShipping', shipping ? money(shipping) : 'رایگان');
    setText('checkoutTotal', money(total));
    return true;
  }
  function createTrackingCode() {
    const time = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).slice(2, 7).toUpperCase();
    return `TRK-${time}-${random}`;
  }
  function initCheckout() {
    if (!renderCheckout()) return;
    const form = $('#checkoutForm');
    const error = $('#checkoutError');
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      error.hidden = true;
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const cart = getCart();
      if (!cart.length) { renderCheckout(); return; }
      const user = currentUser();
      if (!user) { window.location.replace('index.html'); return; }
      const data = new FormData(form);
      const delivery = {
        fullName: String(data.get('fullName') || '').trim(), phone: String(data.get('phone') || '').trim(),
        city: String(data.get('city') || '').trim(), postalCode: String(data.get('postalCode') || '').trim(),
        address: String(data.get('address') || '').trim(), note: String(data.get('orderNote') || '').trim()
      };
      if (delivery.fullName.length < 3 || !/^09\d{9}$/.test(delivery.phone) || delivery.city.length < 2 || !/^\d{10}$/.test(delivery.postalCode) || delivery.address.length < 10 || !$('#confirmDemo').checked) {
        error.textContent = 'لطفاً مشخصات ارسال را کامل و صحیح وارد کن و تأیید خرید نمایشی را علامت بزن.';
        error.hidden = false;
        return;
      }
      // Every price is recalculated from the fixed catalog. Real commerce MUST validate on the server.
      const totals = cartTotals(cart);
      const now = new Date().toISOString();
      const code = createTrackingCode();
      const order = {
        id: `NV-${Date.now().toString(36).toUpperCase()}`,
        code, createdAt: now, email: user.email, delivery,
        items: cart.map((item) => ({ id: item.id, name: findProduct(item.id).name, quantity: item.quantity, unitPrice: findProduct(item.id).price })),
        ...totals, payment: 'پرداخت آزمایشی (بدون تراکنش واقعی)', stage: 1,
        events: [{ stage: 0, at: now }, { stage: 1, at: now }]
      };
      const orders = getOrders();
      orders.unshift(order);
      if (!saveOrders(orders)) {
        error.textContent = 'ذخیره سفارش انجام نشد. لطفاً دسترسی مرورگر به حافظه محلی را بررسی کن.';
        error.hidden = false;
        return;
      }
      if (!saveCart([])) notify('سفارش ثبت شد اما پاک‌کردن سبد خرید ممکن نبود.');
      window.location.assign(`tracking.html?code=${encodeURIComponent(code)}&success=1`);
    });
  }

  // -------- Tracking --------
  function findOrder(code) { return getOrders().find((order) => order.code.toUpperCase() === String(code || '').trim().toUpperCase()); }
  function renderTrackingError() {
    $('#trackingResult').innerHTML = '<div class="empty-tracking error-block"><div class="empty-illustration">!</div><h2>سفارشی با این کد پیدا نشد</h2><p>کد رهگیری را دقیق وارد کن. اطلاعات فقط در مرورگری که خرید در آن انجام شده، موجود است.</p></div>';
  }
  function renderTrackingOrder(order, isSuccess = false) {
    const stage = Math.max(0, Math.min(4, Number(order.stage) || 0));
    const events = Array.isArray(order.events) ? order.events : [];
    const eventDate = (index) => { const match = events.find((event) => event.stage === index); return match ? safeDate(match.at, true) : 'در انتظار'; };
    const items = Array.isArray(order.items) ? order.items : [];
    const code = escapeHtml(order.code);
    $('#trackingResult').innerHTML = `
      <section class="tracking-card"><div class="tracking-card-header"><div><span class="overline overline-dark">${isSuccess ? 'سفارش شما با موفقیت ثبت شد (نمایشی) ✓' : 'جزئیات سفارش'}</span><h2>${isSuccess ? 'سفارش ثبت شد! 🎉' : 'وضعیت سفارش شما'}</h2><p>کد رهگیری: <strong class="tracking-code">${code}</strong></p></div><span class="status-tag ${stage === 4 ? 'delivered' : ''}">${ORDER_STAGES[stage]}</span></div>
      <div class="tracking-meta"><div><span class="meta-label">شماره سفارش</span><strong>${escapeHtml(order.id)}</strong></div><div><span class="meta-label">تاریخ سفارش</span><strong>${safeDate(order.createdAt)}</strong></div><div><span class="meta-label">مبلغ ثبت‌شده</span><strong>${money(Number(order.total) || 0)}</strong></div><div><span class="meta-label">مقصد</span><strong>${escapeHtml(order.delivery?.city || 'نامشخص')}</strong></div></div>
      <div class="tracking-card-body"><h3>مراحل پیگیری سفارش</h3><ol class="tracking-timeline">${ORDER_STAGES.map((name, index) => `<li class="timeline-step ${index < stage ? 'complete' : index === stage ? 'current' : ''}"><span class="timeline-circle">${index <= stage ? '✓' : numberFormat.format(index + 1)}</span><strong>${name}</strong><small>${index <= stage ? eventDate(index) : 'در انتظار'}</small></li>`).join('')}</ol>
      <div class="tracking-actions"><button type="button" class="btn btn-outline" id="copyTrackingCode">کپی کد رهگیری ⧉</button><button type="button" class="btn btn-primary" id="advanceOrder" ${stage >= 4 ? 'disabled' : ''}>${stage >= 4 ? 'سفارش به مرحله آخر رسید' : 'مرحله بعدی (شبیه‌سازی)'}</button><span class="tracking-hint">برای آزمایش رهگیری، وضعیت را به‌صورت دستی جلو ببر؛ این وضعیت واقعی حمل نیست.</span></div>
      <div class="tracking-product-list">${items.map((item) => `<span>${escapeHtml(item.name)} × ${numberFormat.format(Number(item.quantity) || 0)}</span>`).join('')}</div>
      </div></section>`;
    $('#copyTrackingCode').addEventListener('click', async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(order.code);
        notify('کد رهگیری کپی شد.');
      } catch { notify(`کد رهگیری: ${order.code}`); }
    });
    $('#advanceOrder').addEventListener('click', () => {
      const orders = getOrders();
      const index = orders.findIndex((entry) => entry.code === order.code);
      if (index === -1 || Number(orders[index].stage) >= 4) return;
      orders[index].stage = Math.max(0, Number(orders[index].stage) || 0) + 1;
      if (!Array.isArray(orders[index].events)) orders[index].events = [];
      orders[index].events.push({ stage: orders[index].stage, at: new Date().toISOString() });
      if (!saveOrders(orders)) { notify('ذخیره وضعیت جدید ممکن نیست.'); return; }
      renderTrackingOrder(orders[index]);
      renderOrderRows('#trackingOrderList');
      notify('مرحله نمایشی سفارش به‌روزرسانی شد.');
    });
  }
  function searchAndDisplay(code, success = false) {
    const order = findOrder(code);
    if (!order) { renderTrackingError(); return; }
    $('#trackingInput').value = order.code;
    renderTrackingOrder(order, success);
    const params = new URLSearchParams({ code: order.code });
    window.history.replaceState(null, '', `tracking.html?${params.toString()}`);
  }
  function initTracking() {
    renderOrderRows('#trackingOrderList');
    $('#trackingForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const code = $('#trackingInput').value.trim();
      if (!code) { $('#trackingInput').focus(); return; }
      searchAndDisplay(code);
    });
    const query = new URLSearchParams(window.location.search);
    const code = query.get('code');
    const orders = getOrders();
    if (code) searchAndDisplay(code, query.get('success') === '1');
    else if (orders.length) searchAndDisplay(orders[0].code);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    if (page === 'login') { initLogin(); return; }
    if (!requireLogin()) return;
    bindSharedUI();
    if (page === 'shop') initShop();
    else if (page === 'checkout') initCheckout();
    else if (page === 'tracking') initTracking();
  });
})();
