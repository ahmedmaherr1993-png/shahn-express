// ===================== الحالة =====================
const TOKEN_KEY = 'atpro_token';
const CART_KEY = 'atpro_cart';
const state = { user: null, config: null, cart: [] };

// ===================== أدوات =====================
const $ = (s) => document.querySelector(s);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) { if (kid == null || kid === false) continue; n.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return n;
}
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = localStorage.getItem(TOKEN_KEY);
  if (auth && token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error((data && data.error) || 'حصل خطأ');
  return data;
}
let toastTimer;
function toast(msg, type = '') {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + type;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = 'toast'; }, 3000);
}
const cur = () => (state.config?.currency || 'ج');
function money(n) { return (Number(n) || 0).toLocaleString('ar-EG') + ' ' + cur(); }
function statusLabel(k) { const s = (state.config?.statuses || []).find((x) => x.key === k); return s ? s.label : k; }
function statusBadge(k) { return el('span', { class: 'status s-' + k, text: statusLabel(k) }); }
function paymentLabel(k) { const p = (state.config?.payment_types || []).find((x) => x.key === k); return p ? p.label : k; }
function fmtDate(iso) { if (!iso) return ''; try { return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } }

// ===================== مودالات =====================
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(id) { $('#' + id).classList.remove('open'); }
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-close]')) e.target.closest('.modal').classList.remove('open');
  if (e.target.classList.contains('modal')) e.target.classList.remove('open');
});

// ===================== تنقّل =====================
function showView(name) { for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== 'view-' + name; }
function renderUserbox() {
  const box = $('#userbox'); box.replaceChildren();
  if (!state.user) return;
  box.append(
    el('span', { class: 'badge-role', text: state.user.role === 'admin' ? 'أدمن' : 'عميل' }),
    el('span', { class: 'uname', text: state.user.name }),
    el('button', { class: 'btn sm', text: 'خروج', onclick: logout }),
  );
}
function routeByRole() {
  renderUserbox();
  $('#cartFab').hidden = !(state.user && state.user.role === 'customer');
  if (!state.user) { showView('auth'); return; }
  if (state.user.role === 'admin') { showView('admin'); loadAdmin(); }
  else { showView('customer'); loadShop(); updateCartFab(); }
}
function logout() { localStorage.removeItem(TOKEN_KEY); state.user = null; $('#trackResult').replaceChildren(); routeByRole(); }

// ===================== دخول/تسجيل =====================
function wireAuth() {
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active')); tab.classList.add('active');
    const isLogin = tab.dataset.tab === 'login';
    $('#loginForm').hidden = !isLogin; $('#registerForm').hidden = isLogin;
  }));
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try {
      const { token, user } = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: f.get('email'), password: f.get('password') } });
      localStorage.setItem(TOKEN_KEY, token); state.user = user; e.target.reset(); toast('أهلاً ' + user.name, 'ok'); routeByRole();
    } catch (err) { toast(err.message, 'err'); }
  });
  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try {
      const { token, user } = await api('/api/auth/register', { method: 'POST', auth: false, body: { name: f.get('name'), phone: f.get('phone'), email: f.get('email'), password: f.get('password') } });
      localStorage.setItem(TOKEN_KEY, token); state.user = user; e.target.reset(); toast('تم إنشاء الحساب ✅', 'ok'); routeByRole();
    } catch (err) { toast(err.message, 'err'); }
  });
}

// ===================== تتبّع =====================
function wireTrack() {
  $('#trackBtn').addEventListener('click', doTrack);
  $('#trackCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') doTrack(); });
}
async function doTrack() {
  const code = $('#trackCode').value.trim(); const box = $('#trackResult'); box.replaceChildren();
  if (!code) return;
  try {
    const { track } = await api('/api/track/' + encodeURIComponent(code), { auth: false });
    box.append(el('div', {}, el('b', { text: 'الكود: ' }), track.code, ' — ', statusBadge(track.status)), el('div', { style: 'margin-top:8px' }, timeline(track.events)));
  } catch (err) { box.append(el('div', { text: err.message })); }
}
function timeline(events) {
  const ul = el('ul', { class: 'timeline' });
  (events || []).slice().reverse().forEach((e) => ul.append(el('li', {}, el('div', { class: 't-status', text: statusLabel(e.status) }), e.note ? el('div', { class: 't-note', text: e.note }) : null, el('div', { class: 't-time', text: fmtDate(e.created_at) }))));
  return ul;
}

// ===================== السلة =====================
function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch {} }
function loadCart() { try { state.cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch { state.cart = []; } }
function cartCount() { return state.cart.reduce((s, i) => s + i.qty, 0); }
function cartTotal() { return state.cart.reduce((s, i) => s + i.price * i.qty, 0); }
function updateCartFab() { $('#cartCount').textContent = cartCount(); }
function addToCart(p) {
  const ex = state.cart.find((i) => i.product_id === p.id);
  if (ex) ex.qty += 1; else state.cart.push({ product_id: p.id, name: p.name, price: p.price, image: p.image, qty: 1 });
  saveCart(); updateCartFab(); toast('أضيف للسلة: ' + p.name, 'ok');
}
function setQty(pid, d) {
  const i = state.cart.find((x) => x.product_id === pid); if (!i) return;
  i.qty += d; if (i.qty <= 0) state.cart = state.cart.filter((x) => x.product_id !== pid);
  saveCart(); updateCartFab(); renderCart();
}
function wireCart() {
  $('#cartFab').addEventListener('click', () => { renderCart(); openModal('modal-cart'); });
  $('#checkoutForm').addEventListener('submit', submitCheckout);
}
function renderCart() {
  const body = $('#cartBody'); body.replaceChildren();
  if (!state.cart.length) { body.append(el('div', { class: 'empty', text: 'السلة فاضية' })); return; }
  state.cart.forEach((i) => {
    body.append(el('div', { class: 'cart-line' },
      el('img', { src: i.image || '', alt: i.name }),
      el('div', { class: 'ci-name', text: i.name }),
      el('div', { class: 'qty' }, el('button', { text: '−', onclick: () => setQty(i.product_id, -1) }), el('span', { text: i.qty }), el('button', { text: '+', onclick: () => setQty(i.product_id, 1) })),
      el('div', { class: 'ci-price', text: money(i.price * i.qty) }),
    ));
  });
  body.append(el('div', { class: 'cart-total' }, el('span', { text: 'الإجمالي' }), el('b', { text: money(cartTotal()) })));
  body.append(el('button', { class: 'btn primary block', text: 'إتمام الطلب', onclick: () => { closeModal('modal-cart'); openCheckout(); } }));
}
function openCheckout() {
  if (!state.cart.length) { toast('السلة فاضية', 'err'); return; }
  const f = $('#checkoutForm'); f.recipient_name.value = state.user?.name || ''; f.recipient_phone.value = state.user?.phone || '';
  const pay = $('#coPayment'); pay.replaceChildren(); (state.config.payment_types || []).forEach((p) => pay.append(el('option', { value: p.key, text: p.label })));
  $('#coSummary').replaceChildren(el('div', { class: 'cart-total' }, el('span', { text: `${cartCount()} قطعة` }), el('b', { text: money(cartTotal()) })));
  openModal('modal-checkout');
}
async function submitCheckout(e) {
  e.preventDefault(); const f = new FormData(e.target);
  const body = { items: state.cart.map((i) => ({ product_id: i.product_id, qty: i.qty })), recipient_name: f.get('recipient_name'), recipient_phone: f.get('recipient_phone'), city: f.get('city'), address: f.get('address'), payment_type: f.get('payment_type'), notes: f.get('notes') };
  try {
    const { order } = await api('/api/orders', { method: 'POST', body });
    state.cart = []; saveCart(); updateCartFab(); closeModal('modal-checkout'); e.target.reset();
    toast('تم إنشاء الطلب — الكود: ' + order.code, 'ok');
    switchCustomerPanel('orders'); loadMyOrders();
  } catch (err) { toast(err.message, 'err'); }
}

// ===================== المتجر =====================
function wireCustomer() {
  document.querySelectorAll('[data-cpanel]').forEach((b) => b.addEventListener('click', () => switchCustomerPanel(b.dataset.cpanel)));
  let t; $('#shopSearch').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadProducts, 300); });
}
function switchCustomerPanel(name) {
  document.querySelectorAll('[data-cpanel]').forEach((b) => b.classList.toggle('active', b.dataset.cpanel === name));
  $('#cpanel-shop').hidden = name !== 'shop';
  $('#cpanel-orders').hidden = name !== 'orders';
  if (name === 'orders') loadMyOrders();
}
let activeCategory = '';
async function loadShop() { await loadCategories(); await loadProducts(); }
async function loadCategories() {
  try {
    const { categories } = await api('/api/products/categories', { auth: false });
    const wrap = $('#catChips'); wrap.replaceChildren();
    const mk = (name, label) => el('button', { class: 'chip' + (activeCategory === name ? ' active' : ''), text: label, onclick: () => { activeCategory = name; loadCategories(); loadProducts(); } });
    wrap.append(mk('', 'الكل'));
    categories.forEach((c) => wrap.append(mk(c.name, `${c.name} (${c.count})`)));
  } catch {}
}
async function loadProducts() {
  const wrap = $('#catalog'); wrap.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  try {
    const params = new URLSearchParams();
    if (activeCategory) params.set('category', activeCategory);
    if ($('#shopSearch').value.trim()) params.set('q', $('#shopSearch').value.trim());
    const { products } = await api('/api/products?' + params.toString(), { auth: false });
    wrap.replaceChildren();
    if (!products.length) { wrap.append(el('div', { class: 'empty', text: 'مفيش منتجات' })); return; }
    products.forEach((p) => wrap.append(productCard(p)));
  } catch (err) { wrap.replaceChildren(el('div', { class: 'empty', text: err.message })); }
}
function productCard(p) {
  const media = el('div', { class: 'media' }, el('img', { src: p.image || '', alt: p.name, loading: 'lazy' }));
  if (p.old_price && p.old_price > p.price) media.append(el('span', { class: 'sale', text: '-' + Math.round((1 - p.price / p.old_price) * 100) + '%' }));
  const prices = el('div', { class: 'prices' }, el('span', { class: 'price', text: money(p.price) }));
  if (p.old_price && p.old_price > p.price) prices.append(el('span', { class: 'old', text: money(p.old_price) }));
  return el('div', { class: 'pcard' }, media, el('div', { class: 'body' }, el('div', { class: 'pname', text: p.name }), prices, el('button', { class: 'btn primary sm add', text: 'أضف للسلة', onclick: () => addToCart(p) })));
}

// ===================== طلباتي =====================
async function loadMyOrders() {
  const wrap = $('#customerOrders'); wrap.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  try {
    const { orders } = await api('/api/orders');
    wrap.replaceChildren();
    if (!orders.length) { wrap.append(el('div', { class: 'empty', text: 'لسه مفيش طلبات — اطلب من المتجر.' })); return; }
    orders.forEach((o) => wrap.append(myOrderCard(o)));
  } catch (err) { toast(err.message, 'err'); }
}
function myOrderCard(o) {
  return el('div', { class: 'order-card', onclick: () => openCustomerOrder(o.id) },
    el('div', { class: 'row1' }, el('span', { class: 'code', text: o.code }), statusBadge(o.status)),
    el('div', { class: 'to', text: (o.package_desc || '') + (o.city ? ' — ' + o.city : '') }),
    el('div', { class: 'meta', text: fmtDate(o.created_at) + ' · ' + (o.payment_type === 'cod' ? 'تحصيل ' + money(o.cod_amount) : 'مدفوع') }));
}
async function openCustomerOrder(id) {
  try {
    const { order } = await api('/api/orders/' + id);
    $('#orderModalTitle').textContent = 'طلب ' + order.code;
    $('#orderModalBody').replaceChildren(itemsBlock(order.items), orderDetailGrid(order), el('h4', { text: 'سجل التتبّع' }), timeline(order.events));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}
function itemsBlock(items) {
  const ul = el('ul', { class: 'items-list' });
  let total = 0;
  (items || []).forEach((it) => { total += it.price * it.qty; ul.append(el('li', {}, el('span', {}, it.name, el('span', { class: 'q', text: ' ×' + it.qty })), el('span', { class: 'lp', text: money(it.price * it.qty) }))); });
  ul.append(el('li', {}, el('b', { text: 'الإجمالي' }), el('b', { class: 'lp', text: money(total) })));
  return ul;
}
function orderDetailGrid(o) {
  const field = (l, v, c2) => el('div', { class: 'field' + (c2 ? ' col2' : '') }, el('b', { text: l }), el('span', { text: v || '—' }));
  return el('div', { class: 'detail-grid' },
    field('الكود', o.code), field('الحالة', statusLabel(o.status)),
    field('المستلم', o.recipient_name), field('الموبايل', o.recipient_phone),
    field('المدينة', o.city), field('الدفع', paymentLabel(o.payment_type)),
    field('عنوان التوصيل', o.dropoff_address, true),
    o.carrier_ref ? field('رقم الشحنة', o.carrier_ref + (o.carrier_name ? ' (' + o.carrier_name + ')' : '')) : null,
    o.courier ? field('المندوب', o.courier) : null,
    o.notes ? field('ملاحظات', o.notes, true) : null,
  );
}

// ===================== الأدمن =====================
function wireAdmin() {
  document.querySelectorAll('[data-panel]').forEach((st) => st.addEventListener('click', () => {
    document.querySelectorAll('[data-panel]').forEach((x) => x.classList.remove('active')); st.classList.add('active');
    for (const p of ['orders', 'neworder', 'products', 'customers']) $('#panel-' + p).hidden = p !== st.dataset.panel;
    if (st.dataset.panel === 'customers') loadCustomers();
    if (st.dataset.panel === 'products') loadAdminProducts();
    if (st.dataset.panel === 'neworder') renderOrderBuilder();
  }));
  $('#adminRefresh').addEventListener('click', loadAdminOrders);
  $('#adminStatus').addEventListener('change', loadAdminOrders);
  let t; $('#adminSearch').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadAdminOrders, 350); });
  $('#addProductBtn').addEventListener('click', () => openProductModal());
  $('#productForm').addEventListener('submit', submitProduct);
}
async function loadAdmin() { await loadStats(); await loadAdminOrders(); }
async function loadStats() {
  try {
    const s = await api('/api/admin/stats'); const wrap = $('#adminStats'); wrap.replaceChildren();
    const card = (n, l) => el('div', { class: 'stat' }, el('div', { class: 'n', text: n }), el('div', { class: 'l', text: l }));
    wrap.append(card(s.total, 'الطلبات'), card(s.by_status.new || 0, 'جديدة'), card(s.by_status.delivered || 0, 'تم تسليمها'), card(s.customers, 'العملاء'), card(s.products || 0, 'المنتجات'), card(money(s.cod_pending), 'تحصيل معلّق'));
  } catch (err) { toast(err.message, 'err'); }
}
async function loadAdminOrders() {
  const body = $('#adminOrdersBody'); body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: 'جاري التحميل…' })));
  try {
    const params = new URLSearchParams();
    if ($('#adminStatus').value) params.set('status', $('#adminStatus').value);
    if ($('#adminSearch').value.trim()) params.set('q', $('#adminSearch').value.trim());
    const { orders } = await api('/api/admin/orders?' + params.toString());
    body.replaceChildren();
    if (!orders.length) { body.append(el('tr', {}, el('td', { colspan: '8', class: 'empty', text: 'مفيش طلبات' }))); return; }
    orders.forEach((o) => {
      const tr = el('tr', { onclick: () => openAdminOrder(o.id) });
      tr.append(el('td', { class: 'code', text: o.code }), el('td', { text: o.customer_name }), el('td', { text: o.recipient_name }), el('td', { text: o.city || '—' }), el('td', { text: o.cod_amount ? money(o.cod_amount) : '—' }), el('td', {}, statusBadge(o.status)), el('td', { text: o.carrier_ref || '—' }), el('td', {}, el('span', { class: 'btn sm', text: 'تفاصيل' })));
      body.append(tr);
    });
  } catch (err) { body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: err.message }))); }
}
async function openAdminOrder(id) {
  try {
    const { order } = await api('/api/admin/orders/' + id);
    $('#orderModalTitle').textContent = 'طلب ' + order.code;
    const body = $('#orderModalBody'); body.replaceChildren();
    body.append(el('div', { class: 'detail-grid' }, el('div', { class: 'field' }, el('b', { text: 'العميل' }), el('span', { text: order.customer_name })), el('div', { class: 'field' }, el('b', { text: 'موبايل العميل' }), el('span', { text: order.customer_phone || '—' }))));
    body.append(itemsBlock(order.items), orderDetailGrid(order));
    const actions = el('div', { class: 'admin-actions' });
    const sel = el('select'); (state.config.statuses).forEach((s) => sel.append(el('option', { value: s.key, text: s.label }))); sel.value = order.status;
    const note = el('input', { placeholder: 'ملاحظة (اختياري)' });
    actions.append(el('div', { class: 'line' }, el('span', { text: 'الحالة:' }), sel, note, el('button', { class: 'btn primary sm', text: 'حفظ', onclick: async () => { try { await api('/api/admin/orders/' + id + '/status', { method: 'PATCH', body: { status: sel.value, note: note.value } }); toast('تم تحديث الحالة', 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } })));
    const courier = el('input', { placeholder: 'اسم المندوب', value: order.courier || '' });
    actions.append(el('div', { class: 'line' }, el('span', { text: 'المندوب:' }), courier, el('button', { class: 'btn sm', text: 'حفظ', onclick: async () => { try { await api('/api/admin/orders/' + id, { method: 'PATCH', body: { courier: courier.value } }); toast('تم الحفظ', 'ok'); loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } })));
    const ship = el('div', { class: 'line' });
    if (order.carrier_ref) ship.append(el('span', { text: '✅ متسجّل بالشحن: ' + order.carrier_ref }));
    else ship.append(el('button', { class: 'btn primary sm', text: '🚚 إرسال لشركة الشحن (' + state.config.shipping.label + ')', onclick: async () => { try { await api('/api/admin/orders/' + id + '/ship', { method: 'POST' }); toast('تم التسجيل', 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } }));
    actions.append(ship);
    body.append(actions, el('h4', { text: 'سجل التتبّع' }), timeline(order.events));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}
async function loadCustomers() {
  const body = $('#adminCustomersBody'); body.replaceChildren(el('tr', {}, el('td', { colspan: '5', text: 'جاري التحميل…' })));
  try {
    const { customers } = await api('/api/admin/customers'); body.replaceChildren();
    if (!customers.length) { body.append(el('tr', {}, el('td', { colspan: '5', class: 'empty', text: 'مفيش عملاء' }))); return; }
    customers.forEach((c) => body.append(el('tr', {}, el('td', { text: c.name }), el('td', { text: c.phone || '—' }), el('td', { text: c.email }), el('td', { text: c.orders_count }), el('td', { text: fmtDate(c.created_at) }))));
  } catch (err) { body.replaceChildren(el('tr', {}, el('td', { colspan: '5', text: err.message }))); }
}

// ===== إدارة المنتجات =====
async function loadAdminProducts() {
  const body = $('#adminProductsBody'); body.replaceChildren(el('tr', {}, el('td', { colspan: '6', text: 'جاري التحميل…' })));
  try {
    const { products } = await api('/api/admin/products'); body.replaceChildren();
    products.forEach((p) => {
      body.append(el('tr', {},
        el('td', {}, el('img', { class: 'pthumb', src: p.image || '', alt: '' })),
        el('td', { text: p.name }), el('td', { text: p.category || '—' }), el('td', { text: money(p.price) }),
        el('td', {}, el('span', { class: 'status ' + (p.active ? 's-delivered' : 's-cancelled'), text: p.active ? 'ظاهر' : 'مخفي' })),
        el('td', {}, el('button', { class: 'btn sm', text: 'تعديل', onclick: () => openProductModal(p) }), ' ', el('button', { class: 'btn sm danger', text: 'حذف', onclick: () => delProduct(p.id) })),
      ));
    });
  } catch (err) { body.replaceChildren(el('tr', {}, el('td', { colspan: '6', text: err.message }))); }
}
function openProductModal(p) {
  const f = $('#productForm'); f.reset();
  $('#productModalTitle').textContent = p ? 'تعديل منتج' : 'منتج جديد';
  f.id.value = p?.id || ''; f.name.value = p?.name || ''; f.category.value = p?.category || ''; f.image.value = p?.image || ''; f.price.value = p?.price ?? ''; f.old_price.value = p?.old_price ?? '';
  openModal('modal-product');
}
async function submitProduct(e) {
  e.preventDefault(); const f = new FormData(e.target); const id = f.get('id');
  const body = { name: f.get('name'), category: f.get('category'), image: f.get('image'), price: f.get('price'), old_price: f.get('old_price') };
  try {
    if (id) await api('/api/admin/products/' + id, { method: 'PATCH', body }); else await api('/api/admin/products', { method: 'POST', body });
    closeModal('modal-product'); toast('تم الحفظ', 'ok'); loadAdminProducts(); loadStats();
  } catch (err) { toast(err.message, 'err'); }
}
async function delProduct(id) {
  if (!confirm('متأكد من حذف المنتج؟')) return;
  try { await api('/api/admin/products/' + id, { method: 'DELETE' }); toast('اتحذف', 'ok'); loadAdminProducts(); loadStats(); } catch (err) { toast(err.message, 'err'); }
}

// ===== طلب لعميل (الأدمن) =====
const builder = { customer: '', items: [] };
async function renderOrderBuilder() {
  const panel = $('#panel-neworder'); panel.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  let customers = [], products = [];
  try { customers = (await api('/api/admin/customers')).customers; products = (await api('/api/admin/products')).products.filter((p) => p.active); } catch (e) { panel.replaceChildren(el('div', { class: 'empty', text: e.message })); return; }
  panel.replaceChildren();
  const custName = el('input', { placeholder: 'اكتب اسم العميل' });
  const custSel = el('select'); custSel.append(el('option', { value: '', text: '— أو اختر عميل مسجّل —' })); customers.forEach((c) => custSel.append(el('option', { value: c.id, text: `${c.name} (${c.phone || c.email})` })));
  custSel.addEventListener('change', () => { if (custSel.value) custName.value = ''; });
  const prodSel = el('select'); prodSel.append(el('option', { value: '', text: '— أضف منتج —' })); products.forEach((p) => prodSel.append(el('option', { value: p.id, text: `${p.name} — ${money(p.price)}` })));
  prodSel.addEventListener('change', () => { const p = products.find((x) => x.id === Number(prodSel.value)); if (p) { const ex = builder.items.find((i) => i.product_id === p.id); if (ex) ex.qty++; else builder.items.push({ product_id: p.id, name: p.name, price: p.price, qty: 1 }); prodSel.value = ''; drawItems(); } });
  const itemsWrap = el('div');
  const addr = el('input', { placeholder: 'عنوان التوصيل*' });
  const city = el('input', { placeholder: 'المدينة' });
  const phone = el('input', { placeholder: 'موبايل المستلم (اختياري)' });
  const paySel = el('select'); (state.config.payment_types || []).forEach((p) => paySel.append(el('option', { value: p.key, text: p.label })));
  const totalBox = el('div', { class: 'cart-total' });
  function drawItems() {
    itemsWrap.replaceChildren(); let total = 0;
    builder.items.forEach((i) => { total += i.price * i.qty; itemsWrap.append(el('div', { class: 'builder-item' }, el('span', { class: 'bi-name', text: i.name }), el('div', { class: 'qty' }, el('button', { text: '−', onclick: () => { i.qty--; if (i.qty <= 0) builder.items = builder.items.filter((x) => x !== i); drawItems(); } }), el('span', { text: i.qty }), el('button', { text: '+', onclick: () => { i.qty++; drawItems(); } })), el('span', { class: 'lp', text: money(i.price * i.qty) }))); });
    totalBox.replaceChildren(el('span', { text: 'الإجمالي' }), el('b', { text: money(total) }));
  }
  drawItems();
  panel.append(
    el('div', { class: 'auth-card', style: 'max-width:640px' },
      el('label', {}, 'اسم العميل', custName),
      el('label', { style: 'margin-top:8px' }, 'عميل مسجّل (اختياري)', custSel),
      el('label', { style: 'margin-top:12px' }, 'إضافة منتجات', prodSel),
      itemsWrap, totalBox,
      el('label', { style: 'margin-top:8px' }, 'موبايل المستلم', phone),
      el('label', {}, 'المدينة', city),
      el('label', {}, 'عنوان التوصيل', addr),
      el('label', {}, 'نوع الدفع', paySel),
      el('button', { class: 'btn primary block', style: 'margin-top:14px', text: 'إنشاء الطلب', onclick: async () => {
        if (!custSel.value && !custName.value.trim()) return toast('اكتب اسم العميل أو اختر عميل مسجّل', 'err');
        if (!builder.items.length) return toast('أضف منتجات', 'err');
        if (!addr.value.trim()) return toast('عنوان التوصيل مطلوب', 'err');
        try { const { order } = await api('/api/admin/orders', { method: 'POST', body: { customer_id: custSel.value ? Number(custSel.value) : undefined, customer_name: custName.value, customer_phone: phone.value, items: builder.items.map((i) => ({ product_id: i.product_id, qty: i.qty })), recipient_phone: phone.value, city: city.value, address: addr.value, payment_type: paySel.value } }); toast('تم إنشاء الطلب: ' + order.code, 'ok'); builder.items = []; renderOrderBuilder(); loadStats(); loadAdminOrders(); } catch (e) { toast(e.message, 'err'); }
      } }),
    ),
  );
}

// ===================== الإقلاع =====================
async function boot() {
  loadCart();
  try { state.config = await api('/api/config', { auth: false }); } catch { state.config = { statuses: [], payment_types: [], shipping: { label: 'يدوي' }, currency: 'ج' }; }
  const sSel = $('#adminStatus'); (state.config.statuses || []).forEach((s) => sSel.append(el('option', { value: s.key, text: s.label })));
  wireAuth(); wireTrack(); wireCart(); wireCustomer(); wireAdmin();
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) { try { state.user = (await api('/api/auth/me')).user; } catch { localStorage.removeItem(TOKEN_KEY); } }
  routeByRole();
}
boot();
