// ===================== حالة عامة =====================
const TOKEN_KEY = 'shahn_token';
const state = { user: null, config: null };

// ===================== أدوات مساعدة =====================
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
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}

async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = localStorage.getItem(TOKEN_KEY);
  if (auth && token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error((data && data.error) || 'حصل خطأ غير متوقع');
  return data;
}

let toastTimer;
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 3200);
}

function statusLabel(key) {
  const s = (state.config?.statuses || []).find((x) => x.key === key);
  return s ? s.label : key;
}
function statusBadge(key) {
  return el('span', { class: 'status s-' + key, text: statusLabel(key) });
}
function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
  } catch { return iso; }
}
function money(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('ar-EG') + ' ج';
}
function paymentLabel(key) {
  const p = (state.config?.payment_types || []).find((x) => x.key === key);
  return p ? p.label : key;
}

// ===================== مودالات =====================
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(id) { $('#' + id).classList.remove('open'); }
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-close]')) e.target.closest('.modal').classList.remove('open');
  if (e.target.classList.contains('modal')) e.target.classList.remove('open');
});

// ===================== تنقّل بين الشاشات =====================
function showView(name) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== 'view-' + name;
}

function renderUserbox() {
  const box = $('#userbox');
  box.replaceChildren();
  if (!state.user) return;
  box.append(
    el('span', { class: 'badge-role', text: state.user.role === 'admin' ? 'أدمن' : 'عميل' }),
    el('span', { class: 'uname', text: state.user.name }),
    el('button', { class: 'btn sm', text: 'خروج', onclick: logout }),
  );
}

function routeByRole() {
  renderUserbox();
  if (!state.user) { showView('auth'); return; }
  if (state.user.role === 'admin') { showView('admin'); loadAdmin(); }
  else { showView('customer'); loadCustomer(); }
}

function logout() {
  localStorage.removeItem(TOKEN_KEY);
  state.user = null;
  $('#trackResult').replaceChildren();
  routeByRole();
}

// ===================== الدخول / التسجيل =====================
function wireAuth() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const isLogin = tab.dataset.tab === 'login';
      $('#loginForm').hidden = !isLogin;
      $('#registerForm').hidden = isLogin;
    });
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const { token, user } = await api('/api/auth/login', {
        method: 'POST', auth: false,
        body: { email: f.get('email'), password: f.get('password') },
      });
      localStorage.setItem(TOKEN_KEY, token);
      state.user = user;
      e.target.reset();
      toast('أهلاً ' + user.name, 'ok');
      routeByRole();
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const { token, user } = await api('/api/auth/register', {
        method: 'POST', auth: false,
        body: {
          name: f.get('name'), phone: f.get('phone'),
          email: f.get('email'), password: f.get('password'),
        },
      });
      localStorage.setItem(TOKEN_KEY, token);
      state.user = user;
      e.target.reset();
      toast('تم إنشاء الحساب ✅', 'ok');
      routeByRole();
    } catch (err) { toast(err.message, 'err'); }
  });
}

// ===================== التتبّع العام =====================
function wireTrack() {
  $('#trackBtn').addEventListener('click', doTrack);
  $('#trackCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') doTrack(); });
}
async function doTrack() {
  const code = $('#trackCode').value.trim();
  const box = $('#trackResult');
  box.replaceChildren();
  if (!code) return;
  try {
    const { track } = await api('/api/track/' + encodeURIComponent(code), { auth: false });
    box.append(
      el('div', {}, el('b', { text: 'الكود: ' }), track.code, ' — ', statusBadge(track.status)),
      el('div', { style: 'margin-top:8px' }, timeline(track.events)),
    );
  } catch (err) {
    box.append(el('div', { text: err.message }));
  }
}

// ===================== الخط الزمني =====================
function timeline(events) {
  const ul = el('ul', { class: 'timeline' });
  (events || []).slice().reverse().forEach((e) => {
    ul.append(el('li', {},
      el('div', { class: 't-status', text: statusLabel(e.status) }),
      e.note ? el('div', { class: 't-note', text: e.note }) : null,
      el('div', { class: 't-time', text: fmtDate(e.created_at) }),
    ));
  });
  return ul;
}

// ===================== شاشة العميل =====================
async function loadCustomer() {
  const wrap = $('#customerOrders');
  wrap.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  try {
    const { orders } = await api('/api/orders');
    wrap.replaceChildren();
    if (!orders.length) {
      wrap.append(el('div', { class: 'empty', text: 'لسه مفيش طلبات — اضغط «طلب شحن جديد».' }));
      return;
    }
    orders.forEach((o) => wrap.append(customerOrderCard(o)));
  } catch (err) { toast(err.message, 'err'); }
}

function customerOrderCard(o) {
  const card = el('div', { class: 'order-card', onclick: () => openCustomerOrder(o.id) });
  card.append(
    el('div', { class: 'row1' }, el('span', { class: 'code', text: o.code }), statusBadge(o.status)),
    el('div', { class: 'to', text: 'إلى: ' + o.recipient_name + (o.city ? ' — ' + o.city : '') }),
    el('div', { class: 'meta', text: fmtDate(o.created_at) + ' · ' + (o.payment_type === 'cod' ? 'تحصيل ' + money(o.cod_amount) : 'مدفوع') }),
  );
  return card;
}

async function openCustomerOrder(id) {
  try {
    const { order } = await api('/api/orders/' + id);
    $('#orderModalTitle').textContent = 'شحنة ' + order.code;
    const body = $('#orderModalBody');
    body.replaceChildren(orderDetailGrid(order), el('h4', { text: 'سجل التتبّع' }), timeline(order.events));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}

function orderDetailGrid(o) {
  const g = el('div', { class: 'detail-grid' });
  const field = (label, val, col2) => el('div', { class: 'field' + (col2 ? ' col2' : '') }, el('b', { text: label }), el('span', { text: val || '—' }));
  const fields = [
    field('الكود', o.code),
    field('الحالة', statusLabel(o.status)),
    field('المستلم', o.recipient_name),
    field('موبايل المستلم', o.recipient_phone),
    field('المدينة', o.city),
    field('الوزن', o.weight != null ? o.weight + ' كجم' : '—'),
    field('من', o.pickup_address, true),
    field('إلى', o.dropoff_address, true),
    field('الطرد', o.package_desc),
    field('الدفع', paymentLabel(o.payment_type) + (o.payment_type === 'cod' ? ' — ' + money(o.cod_amount) : '')),
    o.carrier_ref ? field('رقم الشحنة بالشركة', o.carrier_ref + (o.carrier_name ? ' (' + o.carrier_name + ')' : '')) : null,
    o.courier ? field('المندوب', o.courier) : null,
    o.notes ? field('ملاحظات', o.notes, true) : null,
  ].filter(Boolean);
  g.append(...fields);
  return g;
}

// ===================== طلب جديد =====================
function wireNewOrder() {
  $('#newOrderBtn').addEventListener('click', () => openModal('modal-neworder'));
  $('#newOrderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = Object.fromEntries(f.entries());
    try {
      const { order } = await api('/api/orders', { method: 'POST', body });
      closeModal('modal-neworder');
      e.target.reset();
      toast('تم إنشاء الطلب — الكود: ' + order.code, 'ok');
      loadCustomer();
    } catch (err) { toast(err.message, 'err'); }
  });
}

// ===================== شاشة الأدمن =====================
function wireAdmin() {
  document.querySelectorAll('.subtab').forEach((st) => {
    st.addEventListener('click', () => {
      document.querySelectorAll('.subtab').forEach((x) => x.classList.remove('active'));
      st.classList.add('active');
      $('#panel-orders').hidden = st.dataset.panel !== 'orders';
      $('#panel-customers').hidden = st.dataset.panel !== 'customers';
      if (st.dataset.panel === 'customers') loadCustomers();
    });
  });
  $('#adminRefresh').addEventListener('click', loadAdminOrders);
  $('#adminStatus').addEventListener('change', loadAdminOrders);
  let searchTimer;
  $('#adminSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadAdminOrders, 350);
  });
}

async function loadAdmin() {
  await loadStats();
  await loadAdminOrders();
}

async function loadStats() {
  try {
    const s = await api('/api/admin/stats');
    const wrap = $('#adminStats');
    wrap.replaceChildren();
    const card = (n, l) => el('div', { class: 'stat' }, el('div', { class: 'n', text: n }), el('div', { class: 'l', text: l }));
    wrap.append(
      card(s.total, 'إجمالي الطلبات'),
      card(s.by_status.new || 0, 'جديدة'),
      card(s.by_status.in_transit || 0, 'في الطريق'),
      card(s.by_status.delivered || 0, 'تم تسليمها'),
      card(s.customers, 'العملاء'),
      card(money(s.cod_pending), 'تحصيل معلّق'),
    );
  } catch (err) { toast(err.message, 'err'); }
}

async function loadAdminOrders() {
  const body = $('#adminOrdersBody');
  body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: 'جاري التحميل…' })));
  try {
    const params = new URLSearchParams();
    if ($('#adminStatus').value) params.set('status', $('#adminStatus').value);
    if ($('#adminSearch').value.trim()) params.set('q', $('#adminSearch').value.trim());
    const { orders } = await api('/api/admin/orders?' + params.toString());
    body.replaceChildren();
    if (!orders.length) {
      body.append(el('tr', {}, el('td', { colspan: '8', class: 'empty', text: 'مفيش طلبات' })));
      return;
    }
    orders.forEach((o) => {
      const tr = el('tr', { onclick: () => openAdminOrder(o.id) });
      tr.append(
        el('td', { class: 'code', text: o.code }),
        el('td', { text: o.customer_name }),
        el('td', { text: o.recipient_name }),
        el('td', { text: o.city || '—' }),
        el('td', { text: o.payment_type === 'cod' ? money(o.cod_amount) : '—' }),
        el('td', {}, statusBadge(o.status)),
        el('td', { text: o.carrier_ref || '—' }),
        el('td', {}, el('span', { class: 'btn sm', text: 'تفاصيل' })),
      );
      body.append(tr);
    });
  } catch (err) {
    body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: err.message })));
  }
}

async function openAdminOrder(id) {
  try {
    const { order } = await api('/api/admin/orders/' + id);
    $('#orderModalTitle').textContent = 'شحنة ' + order.code;
    const body = $('#orderModalBody');
    body.replaceChildren();

    // بيانات العميل
    body.append(el('div', { class: 'detail-grid' },
      el('div', { class: 'field' }, el('b', { text: 'العميل' }), el('span', { text: order.customer_name })),
      el('div', { class: 'field' }, el('b', { text: 'موبايل العميل' }), el('span', { text: order.customer_phone || '—' })),
    ));

    body.append(orderDetailGrid(order));

    // إجراءات الأدمن
    const actions = el('div', { class: 'admin-actions' });

    // تغيير الحالة
    const statusSel = el('select');
    (state.config.statuses).forEach((s) => statusSel.append(el('option', { value: s.key, text: s.label })));
    statusSel.value = order.status;
    const noteInput = el('input', { placeholder: 'ملاحظة (اختياري)' });
    actions.append(el('div', { class: 'line' },
      el('span', { text: 'الحالة:' }), statusSel, noteInput,
      el('button', {
        class: 'btn primary sm', text: 'حفظ الحالة',
        onclick: async () => {
          try {
            await api('/api/admin/orders/' + id + '/status', { method: 'PATCH', body: { status: statusSel.value, note: noteInput.value } });
            toast('تم تحديث الحالة', 'ok');
            await loadStats(); await loadAdminOrders(); openAdminOrder(id);
          } catch (err) { toast(err.message, 'err'); }
        },
      }),
    ));

    // المندوب
    const courierInput = el('input', { placeholder: 'اسم المندوب', value: order.courier || '' });
    actions.append(el('div', { class: 'line' },
      el('span', { text: 'المندوب:' }), courierInput,
      el('button', {
        class: 'btn sm', text: 'حفظ',
        onclick: async () => {
          try {
            await api('/api/admin/orders/' + id, { method: 'PATCH', body: { courier: courierInput.value } });
            toast('تم حفظ المندوب', 'ok');
            loadAdminOrders(); openAdminOrder(id);
          } catch (err) { toast(err.message, 'err'); }
        },
      }),
    ));

    // الشحن
    const shipLine = el('div', { class: 'line' });
    if (order.carrier_ref) {
      shipLine.append(el('span', { text: '✅ متسجّل بالشحن — رقم: ' + order.carrier_ref }));
      shipLine.append(el('button', {
        class: 'btn sm', text: 'تحديث من شركة الشحن',
        onclick: async () => {
          try {
            const r = await api('/api/admin/orders/' + id + '/refresh', { method: 'POST' });
            toast(r.note || 'تم التحديث', 'ok');
            await loadStats(); await loadAdminOrders(); openAdminOrder(id);
          } catch (err) { toast(err.message, 'err'); }
        },
      }));
    } else {
      shipLine.append(el('button', {
        class: 'btn primary sm', text: '🚚 إرسال لشركة الشحن (' + state.config.shipping.label + ')',
        onclick: async () => {
          try {
            await api('/api/admin/orders/' + id + '/ship', { method: 'POST' });
            toast('تم تسجيل الشحنة', 'ok');
            await loadStats(); await loadAdminOrders(); openAdminOrder(id);
          } catch (err) { toast(err.message, 'err'); }
        },
      }));
    }
    actions.append(shipLine);
    body.append(actions);

    body.append(el('h4', { text: 'سجل التتبّع' }), timeline(order.events));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}

async function loadCustomers() {
  const body = $('#adminCustomersBody');
  body.replaceChildren(el('tr', {}, el('td', { colspan: '5', text: 'جاري التحميل…' })));
  try {
    const { customers } = await api('/api/admin/customers');
    body.replaceChildren();
    if (!customers.length) {
      body.append(el('tr', {}, el('td', { colspan: '5', class: 'empty', text: 'مفيش عملاء' })));
      return;
    }
    customers.forEach((c) => {
      body.append(el('tr', {},
        el('td', { text: c.name }),
        el('td', { text: c.phone || '—' }),
        el('td', { text: c.email }),
        el('td', { text: c.orders_count }),
        el('td', { text: fmtDate(c.created_at) }),
      ));
    });
  } catch (err) {
    body.replaceChildren(el('tr', {}, el('td', { colspan: '5', text: err.message })));
  }
}

// ===================== الإقلاع =====================
async function boot() {
  try {
    state.config = await api('/api/config', { auth: false });
  } catch {
    state.config = { statuses: [], payment_types: [], shipping: { label: 'يدوي' } };
  }
  $('#appName').textContent = state.config.app_name || 'شحن إكسبريس';

  // تعبئة القوائم
  const sSel = $('#adminStatus');
  (state.config.statuses || []).forEach((s) => sSel.append(el('option', { value: s.key, text: s.label })));
  const pSel = $('#paymentType');
  (state.config.payment_types || []).forEach((p) => pSel.append(el('option', { value: p.key, text: p.label })));

  wireAuth();
  wireTrack();
  wireNewOrder();
  wireAdmin();

  // استرجاع الجلسة
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    try {
      const { user } = await api('/api/auth/me');
      state.user = user;
    } catch {
      localStorage.removeItem(TOKEN_KEY);
    }
  }
  routeByRole();
}

boot();
