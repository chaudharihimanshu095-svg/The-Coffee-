/* =========================================================
   THE COFFEE HOUSE – Frontend JS wired to Flask + MySQL API
   ========================================================= */

"use strict";

const WHATSAPP_NUMBER = "919699577791";
const UPI_ID = "thecoffeehouse@upi";
const CURRENCY = "₹";

const photo = (id, w = 700) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

const GALLERY = [
  { img: "1554118811-1e0d58224f24", alt: "Warm cafe interior", cls: "tall" },
  { img: "1495474472287-4d71bcdd2085", alt: "Fresh latte art" },
  { img: "1513104890138-7c749659a591", alt: "Wood-fired pizza" },
  { img: "1517248135467-4c7edcad34c4", alt: "Elegant dining area", cls: "wide" },
  { img: "1578985545062-69928b1d9587", alt: "Chocolate dessert" },
  { img: "1447933601403-0c6688de566e", alt: "Roasted coffee beans", cls: "tall" },
  { img: "1568901346375-23c9450c58cd", alt: "Gourmet burger" },
  { img: "1559925393-8be0ec4767c8", alt: "Cozy seating corner" },
  { img: "1461023058943-07fcbe16d735", alt: "Iced coffee", cls: "wide" },
];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const money = (n) => CURRENCY + Number(n || 0).toLocaleString("en-IN");

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = String(str ?? "");
  return div.innerHTML;
}

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

document.addEventListener(
  "error",
  (e) => {
    if (e.target.tagName === "IMG") e.target.style.visibility = "hidden";
  },
  true
);

/* ---------------------------------------------------------
   HERO & STATIC IMAGES HYDRATION
   --------------------------------------------------------- */
function hydrateImages() {
  const hero = $(".hero");
  if (hero) {
    hero.style.backgroundImage = `url("${photo("1501339847302-ac426a4a7cbb", 1600)}")`;
  }
  const reservation = $(".reservation");
  if (reservation) {
    reservation.style.backgroundImage = `linear-gradient(rgba(23, 17, 13, 0.9), rgba(62, 42, 28, 0.93)), url("${photo("1511920170033-f8396924c348", 1600)}")`;
  }
  $$("img[data-src]").forEach((img) => {
    const raw = img.dataset.src.replace(/^photo-/, "");
    img.src = photo(raw, 900);
  });
}

/* ---------------------------------------------------------
   AUTH SESSION & NAVBAR
   --------------------------------------------------------- */
let currentUser = null;

async function loadAuthSession() {
  try {
    const data = await apiFetch("/api/auth/me");
    currentUser = data.user || null;
  } catch {
    currentUser = null;
  }

  const authLinks = $("#authLinks");
  if (authLinks) {
    if (currentUser) {
      const firstName = escapeHTML(currentUser.full_name.split(" ")[0]);
      authLinks.innerHTML = `
        <a href="/profile" class="auth-link primary"><i class="fa-regular fa-user"></i> ${firstName}</a>
        <a href="/logout" class="auth-link" id="navLogout">Logout</a>
      `;
    } else {
      authLinks.innerHTML = `
        <a href="/login" class="auth-link">Login</a>
        <a href="/signup" class="auth-link primary">Sign Up</a>
      `;
    }
  }

  if (currentUser) {
    if ($("#coName") && !$("#coName").value) $("#coName").value = currentUser.full_name || "";
    if ($("#coPhone") && !$("#coPhone").value) $("#coPhone").value = currentUser.phone || "";
    if ($("#coAddress") && !$("#coAddress").value) $("#coAddress").value = currentUser.address || "";
    if ($("#resName") && !$("#resName").value) $("#resName").value = currentUser.full_name || "";
    if ($("#resPhone") && !$("#resPhone").value) $("#resPhone").value = currentUser.phone || "";
    if ($("#revName") && !$("#revName").value) $("#revName").value = currentUser.full_name || "";
  }
}

/* ---------------------------------------------------------
   NAVBAR, SCROLL REVEAL & SMOOTH SCROLL
   --------------------------------------------------------- */
const navbar = $("#navbar");
const navMenu = $("#navMenu");
const navToggle = $("#navToggle");
const toTop = $("#toTop");

function toggleMenu(forceClose = false) {
  if (!navMenu || !navToggle) return;
  const open = forceClose ? false : !navMenu.classList.contains("open");
  navMenu.classList.toggle("open", open);
  navToggle.classList.toggle("open", open);
  navToggle.setAttribute("aria-expanded", String(open));
}

if (navToggle) navToggle.addEventListener("click", () => toggleMenu());
$$(".nav-link").forEach((link) => link.addEventListener("click", () => toggleMenu(true)));

const sections = $$("main section[id]");
function onScroll() {
  if (navbar) navbar.classList.toggle("scrolled", window.scrollY > 60);
  if (toTop) toTop.classList.toggle("show", window.scrollY > 600);

  let current = "home";
  sections.forEach((sec) => {
    if (window.scrollY >= sec.offsetTop - 140) current = sec.id;
  });
  $$(".nav-link").forEach((l) => l.classList.toggle("active", l.getAttribute("href") === "#" + current));
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

if (toTop) toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
if ($("#heroOrder")) {
  $("#heroOrder").addEventListener("click", () => showToast("Pick your favourites and tap Add to Cart ☕"));
}

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12 }
);
function watchReveals() {
  $$(".reveal:not(.visible)").forEach((el) => observer.observe(el));
}

/* ---------------------------------------------------------
   MENU & OFFERS (from MySQL via Flask API)
   --------------------------------------------------------- */
let MENU = [];
let DAILY_OFFERS = [];
let COMBO_OFFERS = [];
let categories = ["All"];
let activeCategory = "All";
let searchTerm = "";

const findItem = (id) => [...MENU, ...DAILY_OFFERS, ...COMBO_OFFERS].find((i) => i.id === id);

function renderFilters() {
  const container = $("#menuFilters");
  if (!container) return;
  container.innerHTML = categories
    .map(
      (c) =>
        `<button class="filter-btn ${c === activeCategory ? "active" : ""}" data-cat="${escapeHTML(c)}" role="tab" aria-selected="${c === activeCategory}">${escapeHTML(c)}</button>`
    )
    .join("");
}

function renderMenu() {
  const term = searchTerm.trim().toLowerCase();
  const items = MENU.filter((item) => {
    const matchCat = activeCategory === "All" || item.cat === activeCategory;
    const matchText =
      !term || (item.name + " " + item.desc + " " + item.cat).toLowerCase().includes(term);
    return matchCat && matchText;
  });

  $("#menuGrid").innerHTML = items
    .map(
      (item, i) => `
    <article class="card" style="animation-delay:${Math.min(i, 8) * 50}ms">
      <div class="card-img">
        <img src="${photo(item.img)}" alt="${escapeHTML(item.name)}" loading="lazy" />
        <span class="tag">${escapeHTML(item.cat)}</span>
      </div>
      <div class="card-body">
        <span class="card-cat">${escapeHTML(item.cat)}</span>
        <h3>${escapeHTML(item.name)}</h3>
        <p>${escapeHTML(item.desc)}</p>
        <div class="card-foot">
          <span class="price">${money(item.price)}</span>
          <button class="add-btn" type="button" data-add="${escapeHTML(item.id)}">+ Add</button>
        </div>
      </div>
    </article>`
    )
    .join("");

  if ($("#menuEmpty")) $("#menuEmpty").hidden = items.length > 0;
}

if ($("#menuFilters")) {
  $("#menuFilters").addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    renderFilters();
    renderMenu();
  });
}
if ($("#menuSearch")) {
  $("#menuSearch").addEventListener("input", (e) => {
    searchTerm = e.target.value;
    renderMenu();
  });
}

function renderOffers() {
  const todayName = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const isWeekend = todayName === "Saturday" || todayName === "Sunday";

  if ($("#dailyGrid")) {
    $("#dailyGrid").innerHTML = DAILY_OFFERS.map((o) => {
      const isToday = o.day === todayName || (o.day === "Weekend" && isWeekend);
      return `
      <div class="daily-card ${isToday ? "today" : ""} reveal">
        ${isToday ? '<span class="today-pill">Today</span>' : ""}
        <span class="day">${escapeHTML(o.day || "Special")} &bull; ${escapeHTML(o.badge)}</span>
        <h4>${escapeHTML(o.name)}</h4>
        <p>${escapeHTML(o.desc)}</p>
        <div class="combo-price" style="margin-top:14px">
          <span class="price">${money(o.price)}</span>
          <s>${money(o.old)}</s>
        </div>
        <button class="btn btn-primary btn-small" type="button" data-add="${escapeHTML(o.id)}">+ Add Offer</button>
      </div>`;
    }).join("");
  }

  if ($("#comboGrid")) {
    $("#comboGrid").innerHTML = COMBO_OFFERS.map(
      (o) => `
      <article class="combo-card reveal">
        <div class="card-img">
          <img src="${photo(o.img)}" alt="${escapeHTML(o.name)}" loading="lazy" />
          <span class="tag">${escapeHTML(o.badge)}</span>
        </div>
        <div class="combo-body">
          <h4>${escapeHTML(o.name)}</h4>
          <p>${escapeHTML(o.desc)}</p>
          <div class="combo-price">
            <span class="price">${money(o.price)}</span>
            <s>${money(o.old)}</s>
            <span class="save-pill">${escapeHTML(o.badge)}</span>
          </div>
          <button class="btn btn-primary btn-block" type="button" data-add="${escapeHTML(o.id)}">Add Combo to Cart</button>
        </div>
      </article>`
    ).join("");
  }
}

async function loadCatalog() {
  try {
    const [menuData, offerData] = await Promise.all([apiFetch("/api/menu"), apiFetch("/api/offers")]);
    MENU = menuData.items || [];
    categories = menuData.categories || ["All", ...new Set(MENU.map((i) => i.cat))];
    DAILY_OFFERS = offerData.daily || [];
    COMBO_OFFERS = offerData.combo || [];
    renderFilters();
    renderMenu();
    renderOffers();
    updateCart();
    watchReveals();
  } catch (err) {
    showToast(err.message || "Could not load menu from database.");
  }
}

// Coupon buttons copy + auto-fill in cart
$$(".coupon[data-code]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const code = btn.dataset.code;
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      /* ignore clipboard restrictions */
    }
    if ($("#couponInput")) $("#couponInput").value = code;
    showToast(`Coupon ${code} copied! Apply it in your cart.`);
  });
});

/* ---------------------------------------------------------
   CART & CHECKOUT (Coupon validation + MySQL order creation)
   --------------------------------------------------------- */
let cart = load("tch_cart", {});
let appliedCoupon = null; // { code, discount }

const cartDrawer = $("#cartDrawer");
const overlay = $("#overlay");
const cartPane = $("#cartPane");
const checkoutPane = $("#checkoutPane");
const successPane = $("#successPane");

function showPane(paneName) {
  cartPane.hidden = paneName !== "cart";
  checkoutPane.hidden = paneName !== "checkout";
  successPane.hidden = paneName !== "success";
  $("#drawerTitle").textContent =
    paneName === "checkout" ? "Checkout" : paneName === "success" ? "Order Confirmed" : "Your Cart";
}

function openCart() {
  showPane("cart");
  cartDrawer.classList.add("open");
  cartDrawer.setAttribute("aria-hidden", "false");
  overlay.classList.add("show");
  document.body.classList.add("no-scroll");
}

function closeCart() {
  cartDrawer.classList.remove("open");
  cartDrawer.setAttribute("aria-hidden", "true");
  overlay.classList.remove("show");
  document.body.classList.remove("no-scroll");
}

if ($("#openCart")) $("#openCart").addEventListener("click", openCart);
if ($("#closeCart")) $("#closeCart").addEventListener("click", closeCart);
if (overlay) overlay.addEventListener("click", closeCart);
if ($("#successClose")) $("#successClose").addEventListener("click", closeCart);
if ($("#goCheckout")) {
  $("#goCheckout").addEventListener("click", () => {
    if (!Object.keys(cart).length) return showToast("Your cart is empty");
    updateTotalsUI();
    showPane("checkout");
  });
}
if ($("#backToCart")) $("#backToCart").addEventListener("click", () => showPane("cart"));

function getSelectedOrderType() {
  return document.querySelector('input[name="orderType"]:checked')?.value || "Home Delivery";
}
function getSelectedPayment() {
  return document.querySelector('input[name="payment"]:checked')?.value || "Cash";
}

function computeTotals() {
  let count = 0;
  let subtotal = 0;
  for (const id of Object.keys(cart)) {
    const item = findItem(id);
    if (!item) continue;
    count += cart[id];
    subtotal += Number(item.price) * cart[id];
  }
  const discount = appliedCoupon ? Math.min(Number(appliedCoupon.discount || 0), subtotal) : 0;
  const orderType = getSelectedOrderType();
  const deliveryFee = count > 0 && orderType === "Home Delivery" && subtotal <= 500 ? 40 : 0;
  const total = Math.max(0, subtotal - discount) + deliveryFee;
  return { count, subtotal, discount, deliveryFee, total };
}

function renderTotalsHtml(totals, includeDelivery = false) {
  let html = `<div><span>Subtotal (${totals.count} items)</span><span>${money(totals.subtotal)}</span></div>`;
  if (totals.discount > 0 && appliedCoupon) {
    html += `<div class="discount"><span>Discount (${escapeHTML(appliedCoupon.code)})</span><span>−${money(totals.discount)}</span></div>`;
  }
  if (includeDelivery && getSelectedOrderType() === "Home Delivery") {
    html += `<div><span>Delivery Fee</span><span>${totals.deliveryFee === 0 ? "FREE" : money(totals.deliveryFee)}</span></div>`;
  }
  const finalTotal = includeDelivery ? totals.total : Math.max(0, totals.subtotal - totals.discount);
  html += `<div class="grand"><span>Total</span><span>${money(finalTotal)}</span></div>`;
  return html;
}

function updateTotalsUI() {
  const totals = computeTotals();
  if ($("#cartTotals")) $("#cartTotals").innerHTML = renderTotalsHtml(totals, false);
  if ($("#checkoutTotals")) $("#checkoutTotals").innerHTML = renderTotalsHtml(totals, true);
  if ($("#upiAmount")) $("#upiAmount").textContent = money(totals.total);
  if ($("#upiId")) $("#upiId").textContent = UPI_ID;
  if ($("#upiPayLink")) {
    $("#upiPayLink").href = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent("The Coffee House")}&am=${totals.total}&cu=INR`;
  }
}

function updateCart() {
  const validCart = {};
  for (const [id, qty] of Object.entries(cart)) {
    if (qty > 0 && (!MENU.length || findItem(id))) validCart[id] = qty;
  }
  cart = validCart;
  save("tch_cart", cart);

  const ids = Object.keys(cart);
  const count = ids.reduce((s, id) => s + cart[id], 0);
  if ($("#cartCount")) $("#cartCount").textContent = count;
  if ($("#cartFooter")) $("#cartFooter").style.display = ids.length ? "block" : "none";

  if (!ids.length) {
    appliedCoupon = null;
    if ($("#couponMsg")) {
      $("#couponMsg").textContent = "";
      $("#couponMsg").className = "coupon-msg";
    }
    $("#cartItems").innerHTML = `<div class="cart-empty"><i class="fa-solid fa-mug-hot"></i>Your cart is empty.<br />Add something delicious!</div>`;
    updateTotalsUI();
    return;
  }

  $("#cartItems").innerHTML = ids
    .map((id) => {
      const item = findItem(id);
      if (!item) return "";
      return `
      <div class="cart-item">
        <img src="${photo(item.img, 200)}" alt="${escapeHTML(item.name)}" />
        <div>
          <h4>${escapeHTML(item.name)}</h4>
          <span class="unit">${money(item.price)} each</span>
          <div class="qty">
            <button type="button" data-dec="${escapeHTML(id)}" aria-label="Decrease quantity">−</button>
            <span>${cart[id]}</span>
            <button type="button" data-inc="${escapeHTML(id)}" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <div class="line">
          <strong>${money(item.price * cart[id])}</strong>
          <button type="button" class="remove-btn" data-remove="${escapeHTML(id)}">Remove</button>
        </div>
      </div>`;
    })
    .join("");

  updateTotalsUI();
}

function addToCart(id) {
  const item = findItem(id);
  if (!item) return;
  cart[id] = (cart[id] || 0) + 1;
  appliedCoupon = null;
  updateCart();
  showToast(`${item.name} added to cart`);
  const badge = $("#cartCount");
  if (badge) {
    badge.classList.remove("bump");
    void badge.offsetWidth;
    badge.classList.add("bump");
  }
}

document.addEventListener("click", (e) => {
  const add = e.target.closest("[data-add]");
  if (add) addToCart(add.dataset.add);
});

if ($("#cartItems")) {
  $("#cartItems").addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.inc) {
      cart[t.dataset.inc] = (cart[t.dataset.inc] || 0) + 1;
      appliedCoupon = null;
      updateCart();
    } else if (t.dataset.dec) {
      cart[t.dataset.dec] = (cart[t.dataset.dec] || 0) - 1;
      if (cart[t.dataset.dec] <= 0) delete cart[t.dataset.dec];
      appliedCoupon = null;
      updateCart();
    } else if (t.dataset.remove) {
      delete cart[t.dataset.remove];
      appliedCoupon = null;
      updateCart();
    }
  });
}

if ($("#clearCart")) {
  $("#clearCart").addEventListener("click", () => {
    cart = {};
    appliedCoupon = null;
    updateCart();
    showToast("Cart cleared");
  });
}

if ($("#applyCoupon")) {
  $("#applyCoupon").addEventListener("click", async () => {
    const code = ($("#couponInput")?.value || "").trim().toUpperCase();
    const msgEl = $("#couponMsg");
    const { subtotal } = computeTotals();
    if (!subtotal) return;

    try {
      const res = await apiFetch("/api/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code, subtotal }),
      });
      appliedCoupon = { code: res.code, discount: res.discount };
      msgEl.textContent = res.message;
      msgEl.className = "coupon-msg ok";
      updateTotalsUI();
    } catch (err) {
      appliedCoupon = null;
      msgEl.textContent = err.message;
      msgEl.className = "coupon-msg bad";
      updateTotalsUI();
    }
  });
}

// Order type & payment radio toggles
$$('input[name="orderType"]').forEach((r) => {
  r.addEventListener("change", () => {
    const isDelivery = getSelectedOrderType() === "Home Delivery";
    if ($("#addressField")) $("#addressField").hidden = !isDelivery;
    if ($("#tableField")) $("#tableField").hidden = isDelivery;
    updateTotalsUI();
  });
});

$$('input[name="payment"]').forEach((r) => {
  r.addEventListener("change", () => {
    const isUpi = getSelectedPayment() === "Online (UPI)";
    if ($("#upiBox")) $("#upiBox").hidden = !isUpi;
    updateTotalsUI();
  });
});

if ($("#copyUpi")) {
  $("#copyUpi").addEventListener("click", async () => {
    try {
      await navigator.clipboard?.writeText(UPI_ID);
    } catch {
      /* ignore */
    }
    showToast(`UPI ID ${UPI_ID} copied!`);
  });
}

function setFieldErr(fieldId, message) {
  const input = $("#" + fieldId);
  const errEl = $("#" + fieldId + "Err");
  if (errEl) errEl.textContent = message;
  if (input) input.closest(".field")?.classList.toggle("invalid", Boolean(message));
  return !message;
}

if ($("#coPhone")) {
  $("#coPhone").addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
  });
}

if (checkoutPane) {
  checkoutPane.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = ($("#coName")?.value || "").trim();
    const phone = ($("#coPhone")?.value || "").trim();
    const orderType = getSelectedOrderType();
    const address = ($("#coAddress")?.value || "").trim();
    const tableNotes = ($("#coTable")?.value || "").trim();
    const paymentMethod = getSelectedPayment();

    let ok = true;
    ok = setFieldErr("coName", /^[A-Za-z .'-]{2,120}$/.test(name) ? "" : "Enter your full name (letters only).") && ok;
    ok = setFieldErr("coPhone", /^[6-9]\d{9}$/.test(phone) ? "" : "Enter a valid 10-digit mobile number.") && ok;
    if (orderType === "Home Delivery") {
      ok = setFieldErr("coAddress", address.length >= 8 ? "" : "Please enter your complete delivery address.") && ok;
    } else {
      setFieldErr("coAddress", "");
    }
    if (!ok) return;

    const itemsPayload = Object.entries(cart).map(([id, quantity]) => ({ id, quantity }));
    const btn = $("#placeOrderBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Placing Order...";
    }

    try {
      const data = await apiFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          items: itemsPayload,
          customer_name: name,
          customer_phone: phone,
          order_type: orderType,
          delivery_address: address,
          table_notes: tableNotes,
          payment_method: paymentMethod,
          coupon_code: appliedCoupon?.code || "",
        }),
      });

      const order = data.order;
      const lines = order.items
        .map((it, idx) => `${idx + 1}. ${it.item_name} x ${it.quantity} = ${money(it.line_total)}`)
        .join("\n");
      const waMsg = `Hello The Coffee House! ☕\nOrder ID: ${order.order_code}\nName: ${order.customer_name}\nType: ${order.order_type}\nPayment: ${order.payment_method}\n\n${lines}\n\n*Total: ${money(order.total_amount)}*`;

      if ($("#successOrderCode")) $("#successOrderCode").textContent = `Order #${order.order_code}`;
      if ($("#successMsg")) {
        $("#successMsg").textContent = `Thank you, ${order.customer_name}! Your ${order.order_type.toLowerCase()} order of ${money(order.total_amount)} (${order.payment_method}) has been saved and confirmed.`;
      }
      if ($("#successWhatsapp")) {
        $("#successWhatsapp").href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waMsg)}`;
      }

      cart = {};
      appliedCoupon = null;
      if ($("#couponInput")) $("#couponInput").value = "";
      updateCart();
      showPane("success");
      showToast(`Order ${order.order_code} confirmed!`);
    } catch (err) {
      showToast(err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Place Order';
      }
    }
  });
}

/* ---------------------------------------------------------
   GALLERY & LIGHTBOX
   --------------------------------------------------------- */
function renderGallery() {
  if (!$("#galleryGrid")) return;
  $("#galleryGrid").innerHTML = GALLERY.map(
    (g) => `
    <div class="g-item ${g.cls || ""} reveal" data-full="${photo(g.img, 1400)}" data-alt="${escapeHTML(g.alt)}">
      <img src="${photo(g.img, 700)}" alt="${escapeHTML(g.alt)}" loading="lazy" />
    </div>`
  ).join("");
}

const lightbox = $("#lightbox");
if ($("#galleryGrid") && lightbox) {
  $("#galleryGrid").addEventListener("click", (e) => {
    const item = e.target.closest(".g-item");
    if (!item) return;
    $("#lbImg").src = item.dataset.full;
    $("#lbImg").alt = item.dataset.alt;
    lightbox.hidden = false;
  });
}
function closeLightbox() {
  if (lightbox) lightbox.hidden = true;
}
if ($("#lbClose")) $("#lbClose").addEventListener("click", closeLightbox);
if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeLightbox();
    closeCart();
    toggleMenu(true);
  }
});

/* ---------------------------------------------------------
   TABLE RESERVATION (MySQL backed)
   --------------------------------------------------------- */
function initReservationForm() {
  const resForm = $("#reservationForm");
  if (!resForm) return;

  const guestSelect = $("#resGuests");
  if (guestSelect && !guestSelect.options.length) {
    for (let i = 1; i <= 12; i++) {
      guestSelect.insertAdjacentHTML("beforeend", `<option value="${i}">${i} ${i === 1 ? "Guest" : "Guests"}</option>`);
    }
  }

  const timeSelect = $("#resTime");
  if (timeSelect && !timeSelect.options.length) {
    for (let hour = 8; hour <= 22; hour++) {
      for (const min of [0, 30]) {
        if (hour === 22 && min === 30) {
          /* allow 22:30 as final slot */
        }
        const val = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        const h12 = hour % 12 || 12;
        const ampm = hour < 12 ? "AM" : "PM";
        const label = `${h12}:${String(min).padStart(2, "0")} ${ampm}`;
        timeSelect.insertAdjacentHTML("beforeend", `<option value="${val}">${label}</option>`);
      }
    }
  }

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if ($("#resDate")) {
    $("#resDate").min = todayStr;
    if (!$("#resDate").value) $("#resDate").value = todayStr;
  }

  if ($("#resPhone")) {
    $("#resPhone").addEventListener("input", (e) => {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
    });
  }

  resForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = ($("#resName")?.value || "").trim();
    const phone = ($("#resPhone")?.value || "").trim();
    const dateVal = $("#resDate")?.value || "";
    const timeVal = $("#resTime")?.value || "";
    const guests = $("#resGuests")?.value || "";

    let ok = true;
    ok = setFieldErr("resName", /^[A-Za-z .'-]{2,120}$/.test(name) ? "" : "Please enter your full name (letters only).") && ok;
    ok = setFieldErr("resPhone", /^[6-9]\d{9}$/.test(phone) ? "" : "Enter a valid 10-digit mobile number.") && ok;
    ok = setFieldErr("resDate", !dateVal ? "Please choose a date." : dateVal < todayStr ? "Date cannot be in the past." : "") && ok;

    let timeMsg = "";
    if (!timeVal) timeMsg = "Please choose a time.";
    else if (dateVal === todayStr) {
      const nowStr = String(today.getHours()).padStart(2, "0") + ":" + String(today.getMinutes()).padStart(2, "0");
      if (timeVal <= nowStr) timeMsg = "That time slot has already passed today.";
    }
    ok = setFieldErr("resTime", timeMsg) && ok;
    ok = setFieldErr("resGuests", !guests ? "Please select number of guests." : "") && ok;
    if (!ok) return;

    try {
      const data = await apiFetch("/api/reservations", {
        method: "POST",
        body: JSON.stringify({ name, phone, date: dateVal, time: timeVal, guests: Number(guests) }),
      });

      const r = data.reservation;
      const niceDate = new Date(r.date + "T00:00").toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      const [h, m] = r.time.split(":");
      const niceTime = new Date(0, 0, 0, h, m).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });

      const waMsg = `Hi! I booked a table at The Coffee House.\nBooking ID: ${r.booking_code}\nName: ${r.name}\nDate: ${niceDate}\nTime: ${niceTime}\nGuests: ${r.guests}`;
      const box = $("#resConfirmation");
      box.innerHTML = `
        <strong>Table booked, ${escapeHTML(r.name.split(" ")[0])}!</strong>
        Booking ID <b>${escapeHTML(r.booking_code)}</b> &middot; ${niceDate} at ${niceTime} &middot; ${r.guests} ${r.guests === 1 ? "guest" : "guests"}.<br />
        Saved to our booking system. <a href="https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waMsg)}" target="_blank" rel="noopener">Share on WhatsApp</a>
      `;
      box.hidden = false;
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      showToast(`Reservation ${r.booking_code} confirmed!`);
      resForm.reset();
      if ($("#resDate")) $("#resDate").value = todayStr;
    } catch (err) {
      showToast(err.message);
    }
  });
}

/* ---------------------------------------------------------
   REVIEWS (MySQL backed)
   --------------------------------------------------------- */
let chosenRating = 0;

function starIcons(n) {
  let html = "";
  for (let i = 1; i <= 5; i++) {
    html += `<i class="fa-solid fa-star${i <= n ? "" : " off"}"></i>`;
  }
  return html;
}

function renderReviews(payload) {
  const reviews = payload.reviews || [];
  const avg = Number(payload.average_rating || 0).toFixed(1);
  const total = payload.total_reviews || 0;

  if ($("#ratingSummary")) {
    $("#ratingSummary").innerHTML = `
      <strong>${avg}</strong>
      <span class="stars">${starIcons(Math.round(Number(avg)))}</span>
      <span>Based on ${total} guest ${total === 1 ? "review" : "reviews"}</span>
    `;
  }

  if ($("#reviewGrid")) {
    $("#reviewGrid").innerHTML = reviews
      .map(
        (r, i) => `
      <article class="review-card" style="animation-delay:${Math.min(i, 6) * 60}ms">
        <div class="stars">${starIcons(r.rating)}</div>
        <p>${escapeHTML(r.text)}</p>
        <div class="reviewer">
          <div class="avatar">${escapeHTML(r.name.charAt(0).toUpperCase())}</div>
          <div>
            <h4>${escapeHTML(r.name)}</h4>
            <small>${escapeHTML(r.date)}</small>
          </div>
        </div>
      </article>`
      )
      .join("");
  }
}

async function loadReviews() {
  try {
    const data = await apiFetch("/api/reviews");
    renderReviews(data);
  } catch {
    /* ignore if DB offline */
  }
}

function initReviewForm() {
  const starButtons = $$("#starInput button");
  function paintStars(n) {
    starButtons.forEach((b) => b.classList.toggle("on", Number(b.dataset.v) <= n));
  }
  starButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      chosenRating = Number(btn.dataset.v);
      paintStars(chosenRating);
      if ($("#revStarErr")) $("#revStarErr").textContent = "";
    });
    btn.addEventListener("mouseenter", () => paintStars(Number(btn.dataset.v)));
  });
  if ($("#starInput")) {
    $("#starInput").addEventListener("mouseleave", () => paintStars(chosenRating));
  }

  if ($("#reviewForm")) {
    $("#reviewForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = ($("#revName")?.value || "").trim();
      const text = ($("#revText")?.value || "").trim();

      let ok = true;
      ok = setFieldErr("revName", name.length >= 2 ? "" : "Please enter your name.") && ok;
      if ($("#revStarErr")) {
        $("#revStarErr").textContent = chosenRating ? "" : "Please select a star rating.";
      }
      if (!chosenRating) ok = false;
      ok = setFieldErr("revText", text.length >= 10 ? "" : "Please write at least 10 characters.") && ok;
      if (!ok) return;

      try {
        const data = await apiFetch("/api/reviews", {
          method: "POST",
          body: JSON.stringify({ name, rating: chosenRating, text }),
        });
        renderReviews(data);
        e.target.reset();
        chosenRating = 0;
        paintStars(0);
        showToast("Thank you for your review!");
      } catch (err) {
        showToast(err.message);
      }
    });
  }
}

/* ---------------------------------------------------------
   FOOTER & INIT
   --------------------------------------------------------- */
if ($("#year")) $("#year").textContent = new Date().getFullYear();
const waGreeting = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello The Coffee House! I have a question.")}`;
if ($("#contactWhatsapp")) $("#contactWhatsapp").href = waGreeting;
if ($("#floatWhatsapp")) $("#floatWhatsapp").href = waGreeting;

hydrateImages();
renderGallery();
initReservationForm();
initReviewForm();
watchReveals();
loadAuthSession();
loadCatalog();
loadReviews();
