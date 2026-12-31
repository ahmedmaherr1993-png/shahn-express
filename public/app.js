// ===================== الحالة =====================
const TOKEN_KEY = 'voltr_token';
const state = { user: null, config: null };

// مراكز/مناطق كل محافظة (اقتراحات قابلة للتعديل — تساعد على سرعة الإدخال)
const EG_AREAS = {
  'القاهرة': ['مدينة نصر','مصر الجديدة','المعادي','حلوان','المقطم','الزمالك','وسط البلد','التجمع الخامس','القاهرة الجديدة','الرحاب','مدينتي','الشروق','العبور','مدينة بدر','15 مايو','عين شمس','المطرية','المرج','النزهة','شبرا','روض الفرج','الساحل','الشرابية','الزاوية الحمراء','حدائق القبة','الزيتون','الوايلي','السيدة زينب','مصر القديمة','البساتين','دار السلام','طرة','المنيل','الدرب الأحمر','الموسكي','الأزبكية','باب الشعرية','بولاق','عابدين','جاردن سيتي'],
  'الجيزة': ['الدقي','المهندسين','العجوزة','الهرم','فيصل','6 أكتوبر','الشيخ زايد','إمبابة','بولاق الدكرور','الوراق','العمرانية','المنيب','ناهيا','كرداسة','أوسيم','البراجيل','حدائق الأهرام','حدائق أكتوبر','البدرشين','الحوامدية','أبو النمرس','الصف','العياط','منشأة القناطر','أطفيح'],
  'الإسكندرية': ['محطة الرمل','سيدي جابر','سموحة','المنتزه','العجمي','المعمورة','ميامي','سيدي بشر','العصافرة','المندرة','أبو قير','برج العرب','العامرية','كرموز','محرم بك','اللبان','الجمرك','باكوس','فلمنج','بولكلي','ستانلي','جليم','كامب شيزار','السيوف','المكس','الدخيلة','العوايد','المنشية'],
  'القليوبية': ['بنها','شبرا الخيمة','القناطر الخيرية','قليوب','الخانكة','كفر شكر','طوخ','قها','الخصوص','مسطرد','أبو زعبل','شبين القناطر','العبور','طهرمس'],
  'الدقهلية': ['المنصورة','طلخا','ميت غمر','دكرنس','أجا','منية النصر','السنبلاوين','بلقاس','شربين','المطرية','تمي الأمديد','الجمالية','بني عبيد','نبروه','ميت سلسيل','جمصة','محلة دمنة','المنزلة','دمياط الجديدة'],
  'الشرقية': ['الزقازيق','العاشر من رمضان','بلبيس','منيا القمح','أبو حماد','فاقوس','ههيا','أبو كبير','كفر صقر','ديرب نجم','مشتول السوق','القرين','أولاد صقر','الإبراهيمية','الحسينية','صان الحجر','القنايات','منشأة أبو عمر'],
  'الغربية': ['طنطا','المحلة الكبرى','كفر الزيات','زفتى','السنطة','بسيون','سمنود','قطور'],
  'المنوفية': ['شبين الكوم','منوف','سرس الليان','أشمون','الباجور','قويسنا','بركة السبع','تلا','الشهداء','السادات'],
  'البحيرة': ['دمنهور','كفر الدوار','رشيد','إدكو','أبو حمص','الدلنجات','المحمودية','الرحمانية','إيتاي البارود','حوش عيسى','شبراخيت','كوم حمادة','بدر','وادي النطرون','النوبارية','أبو المطامير'],
  'كفر الشيخ': ['كفر الشيخ','دسوق','فوه','مطوبس','بلطيم','الحامول','بيلا','الرياض','سيدي سالم','قلين','البرلس'],
  'دمياط': ['دمياط','رأس البر','فارسكور','الزرقا','كفر سعد','عزبة البرج','كفر البطيخ','السرو','ميت أبو غالب','دمياط الجديدة'],
  'بورسعيد': ['بورسعيد','بورفؤاد','العرب','المناخ','الضواحي','الزهور','الشرق','حي الجنوب'],
  'الإسماعيلية': ['الإسماعيلية','فايد','القنطرة شرق','القنطرة غرب','التل الكبير','أبو صوير','القصاصين','نفيشة'],
  'السويس': ['السويس','الأربعين','عتاقة','الجناين','فيصل','حي السويس'],
  'شمال سيناء': ['العريش','الشيخ زويد','رفح','بئر العبد','الحسنة','نخل'],
  'جنوب سيناء': ['شرم الشيخ','دهب','نويبع','طابا','أبو رديس','أبو زنيمة','سانت كاترين','رأس سدر','طور سيناء'],
  'الفيوم': ['الفيوم','سنورس','إطسا','طامية','يوسف الصديق','إبشواي','الفيوم الجديدة'],
  'بني سويف': ['بني سويف','الواسطى','ناصر','إهناسيا','ببا','سمسطا','الفشن','بني سويف الجديدة'],
  'المنيا': ['المنيا','ملوي','بني مزار','مطاي','سمالوط','أبو قرقاص','دير مواس','مغاغة','العدوة','المنيا الجديدة'],
  'أسيوط': ['أسيوط','ديروط','منفلوط','القوصية','أبنوب','أبو تيج','الغنايم','ساحل سليم','البداري','صدفا','أسيوط الجديدة'],
  'سوهاج': ['سوهاج','أخميم','البلينا','المراغة','المنشأة','دار السلام','جرجا','جهينة','ساقلتة','طما','طهطا','العسيرات','سوهاج الجديدة'],
  'قنا': ['قنا','نجع حمادي','دشنا','قفط','قوص','نقادة','أبو تشت','فرشوط','الوقف','قنا الجديدة'],
  'الأقصر': ['الأقصر','الأقصر الجديدة','إسنا','أرمنت','الطود','الزينية','البياضية','القرنة'],
  'أسوان': ['أسوان','كوم أمبو','إدفو','دراو','نصر النوبة','كلابشة','البصيلية','السباعية','أسوان الجديدة','أبو سمبل'],
  'البحر الأحمر': ['الغردقة','رأس غارب','سفاجا','القصير','مرسى علم','الشلاتين','حلايب','الجونة'],
  'الوادي الجديد': ['الخارجة','الداخلة','الفرافرة','باريس','موط'],
  'مطروح': ['مرسى مطروح','الحمام','العلمين','الضبعة','سيدي براني','السلوم','النجيلة','سيوة'],
};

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
// قائمة منسدلة قابلة للكتابة: تفتح كل الخيارات بمجرد الضغط، وتصفّي أثناء الكتابة
function comboBox(placeholder) {
  let opts = [];
  const input = el('input', { placeholder, autocomplete: 'off' });
  const menu = el('div', { class: 'combo-menu', hidden: '' });
  const wrap = el('div', { class: 'combo' }, input, menu);
  const pick = (o) => { input.value = o; menu.hidden = true; };
  const render = (filter) => {
    const f = (filter || '').trim();
    const list = f ? opts.filter((o) => o.includes(f)) : opts;
    // الاختيار على click (ضغطة كاملة) عشان السكرول باللمس يفضل شغّال داخل القائمة
    menu.replaceChildren(...list.map((o) => el('div', { class: 'combo-opt', onclick: () => pick(o) }, o)));
    menu.hidden = list.length === 0;
  };
  // إخفاء القائمة عند الضغط خارجها (بدل blur عشان ميتعارضش مع اختيار عنصر باللمس)
  const onDocDown = (e) => { if (!wrap.contains(e.target)) { menu.hidden = true; document.removeEventListener('pointerdown', onDocDown); } };
  input.addEventListener('focus', () => { render(''); document.addEventListener('pointerdown', onDocDown); });
  input.addEventListener('input', () => render(input.value));
  return { wrap, input, setOptions: (a) => { opts = a || []; } };
}
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = localStorage.getItem(TOKEN_KEY);
  if (auth && token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) { const err = new Error((data && data.error) || 'حصل خطأ'); err.status = res.status; throw err; }
  return data;
}
let toastTimer;
function toast(msg, type = '') { const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + type; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = 'toast'; }, 3000); }
async function downloadFile(path, filename) {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const res = await fetch(path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!res.ok) { let m = 'تعذّر تحميل الملف'; try { m = (await res.json()).error || m; } catch {} throw new Error(m); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('تم تحميل الملف ✅', 'ok');
  } catch (err) { toast(err.message, 'err'); }
}
// ينزّل بوليصة J&T (PDF) لتُحفظ وتُطبع من أي مكان
async function openWaybill(path, filename) {
  try {
    toast('جاري تحضير البوليصة…');
    const token = localStorage.getItem(TOKEN_KEY);
    const res = await fetch(path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!res.ok) { let m = 'تعذّر جلب البوليصة'; try { m = (await res.json()).error || m; } catch {} throw new Error(m); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: (filename || 'waybill') + '.pdf', target: '_blank' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('تم تنزيل البوليصة ✅', 'ok');
  } catch (err) { toast(err.message, 'err'); }
}
const cur = () => (state.config?.currency || 'ج');
function money(n) { return (Number(n) || 0).toLocaleString('ar-EG') + ' ' + cur(); }
function statusLabel(k) { const s = (state.config?.statuses || []).find((x) => x.key === k); return s ? s.label : k; }
function statusBadge(k) { return el('span', { class: 'status s-' + k, text: statusLabel(k) }); }
// أيقونات SVG أنيقة (ستايل Lucide)
const ICONS = {
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.8 10A10 10 0 1 1 17 3.3"/><path d="m9 11 3 3L22 4"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l1.2-3h15.6L21 7"/><path d="M4 7v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7"/><path d="M3 7h18"/><path d="M9 20v-6h6v6"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};
function iconSvg(name) { const w = document.createElement('span'); w.innerHTML = ICONS[name] || ''; return w.firstElementChild; }
// لون الحالة (للشريط على الكروت)
function statusColor(k) {
  const m = { new: '#5f6c86', registered: '#2f6fd6', picked_up: '#1f72a8', in_transit: '#b7791f', out_for_delivery: '#6b4bbb', delivered: '#1e8e4e', returned: '#c0392b', cancelled: '#8a93a8' };
  return m[k] || '#2f6fd6';
}
function typeLabel(k) { const t = (state.config?.shipment_types || []).find((x) => x.key === k); return t ? t.label : k; }
function fmtDate(iso) { if (!iso) return ''; try { return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } }
function fee() { return Number(state.config?.default_shipping_fee) || 100; }
// كود الشحنة المعروض = كود J&T لو موجود، وإلا كود VOLTR الداخلي
const shipCode = (o) => (o && (o.carrier_ref || o.code)) || '';
// موبايل مصري صحيح: 11 رقم يبدأ بـ 010/011/012/015
const isEgMobile = (p) => /^01[0125]\d{8}$/.test(String(p || '').replace(/[^\d]/g, ''));
const PHONE_HINT = 'لازم 11 رقم ويبدأ بـ 01 (مثال: 01012345678)';
function collectedPreview(type, ov, rv, f) { if (type === 'deliver_only') return f; if (type === 'deliver_exchange') return Number(rv) || 0; return (Number(ov) || 0) + f; }
function govSelect(name) { const s = el('select', name ? { name } : {}); (state.config?.governorates || []).forEach((g) => s.append(el('option', { value: g, text: g }))); return s; }
function typeSelect() { const s = el('select'); (state.config?.shipment_types || []).forEach((t) => s.append(el('option', { value: t.key, text: t.label }))); return s; }

// ===================== مودالات =====================
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(id) { $('#' + id).classList.remove('open'); }
document.addEventListener('click', (e) => { if (e.target.matches('[data-close]')) e.target.closest('.modal').classList.remove('open'); if (e.target.classList.contains('modal')) e.target.classList.remove('open'); });

// ===================== تنقّل =====================
function showView(name) { for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== 'view-' + name; }
function renderUserbox() {
  const box = $('#userbox'); box.replaceChildren();
  if (!state.user) return;
  box.append(el('span', { class: 'badge-role', text: state.user.role === 'admin' ? 'إدارة' : 'تاجر' }), el('span', { class: 'uname', text: state.user.brand_name || state.user.name }), el('button', { class: 'btn sm', text: 'خروج', onclick: logout }));
}
function routeByRole() {
  renderUserbox();
  if (!state.user) { showView('auth'); return; }
  if (state.user.role === 'admin') { showView('admin'); loadAdmin(); }
  else { showView('merchant'); switchMerchantPanel('shipments'); }
}
function logout() { localStorage.removeItem(TOKEN_KEY); state.user = null; $('#trackResult').replaceChildren(); routeByRole(); }

// ===================== دخول/تسجيل =====================
function wireAuth() {
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active')); tab.classList.add('active');
    const isLogin = tab.dataset.tab === 'login'; $('#loginForm').hidden = !isLogin; $('#registerForm').hidden = isLogin;
  }));
  $('#showTerms').addEventListener('click', (e) => { e.preventDefault(); openModal('modal-terms'); });
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { const { token, user } = await api('/api/auth/login', { method: 'POST', auth: false, body: { email: f.get('email'), password: f.get('password') } }); localStorage.setItem(TOKEN_KEY, token); state.user = user; e.target.reset(); toast('أهلاً ' + (user.brand_name || user.name), 'ok'); routeByRole(); }
    catch (err) { toast(err.message, 'err'); }
  });
  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    if (!isEgMobile(f.get('phone'))) return toast('رقم موبايلك غير صحيح — ' + PHONE_HINT, 'err');
    try {
      const { token, user } = await api('/api/auth/register', { method: 'POST', auth: false, body: {
        name: f.get('name'), phone: f.get('phone'), email: f.get('email'), password: f.get('password'),
        brand_name: f.get('brand_name'), governorate: f.get('governorate'), shipment_nature: f.get('shipment_nature'),
        pickup_prov: f.get('pickup_prov'), pickup_city: f.get('pickup_city'), pickup_area: f.get('pickup_area'), pickup_street: f.get('pickup_street'),
        agreed_terms: f.get('agreed_terms') === 'on',
      } });
      localStorage.setItem(TOKEN_KEY, token); state.user = user; e.target.reset(); toast('تم تسجيل حسابك ✅', 'ok'); routeByRole();
    } catch (err) { toast(err.message, 'err'); }
  });
}

// ===================== تتبّع =====================
function wireTrack() { $('#trackBtn').addEventListener('click', doTrack); $('#trackCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') doTrack(); }); }
async function doTrack() {
  const code = $('#trackCode').value.trim(); const box = $('#trackResult'); box.replaceChildren(); if (!code) return;
  try { const { track } = await api('/api/track/' + encodeURIComponent(code), { auth: false });
    box.replaceChildren(...[
      el('div', { class: 'track-head' }, el('span', { class: 'track-code', text: (track.carrier_ref || track.code) }), statusBadge(track.status)),
      track.courier ? el('div', { class: 't-note', text: 'المندوب: ' + track.courier }) : null,
      (track.events && track.events.length) ? el('div', { style: 'margin-top:10px' }, timeline(track.events)) : el('div', { class: 't-note', style: 'margin-top:8px', text: 'لسه مفيش تحديثات على الشحنة.' }),
    ].filter(Boolean));
  } catch (err) { box.append(el('div', { text: err.message })); }
}
function timeline(events) { const ul = el('ul', { class: 'timeline' }); (events || []).slice().reverse().forEach((e) => ul.append(el('li', {}, el('div', { class: 't-status', text: statusLabel(e.status) }), e.note ? el('div', { class: 't-note', text: e.note }) : null, el('div', { class: 't-time', text: fmtDate(e.created_at) })))); return ul; }

// ===================== التاجر =====================
function wireMerchant() { document.querySelectorAll('[data-mpanel]').forEach((b) => b.addEventListener('click', () => switchMerchantPanel(b.dataset.mpanel))); }
function switchMerchantPanel(name) {
  document.querySelectorAll('[data-mpanel]').forEach((b) => b.classList.toggle('active', b.dataset.mpanel === name));
  $('#mpanel-shipments').hidden = name !== 'shipments'; $('#mpanel-new').hidden = name !== 'new'; $('#mpanel-money').hidden = name !== 'money';
  if (name === 'shipments') loadMyShipments();
  if (name === 'new') renderNewShipment();
  if (name === 'money') loadMoney();
}
async function loadMyShipments() {
  const wrap = $('#merchantShipments'); wrap.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  try { const { orders } = await api('/api/orders'); wrap.replaceChildren();
    if (!orders.length) { wrap.append(el('div', { class: 'empty', text: 'لسه مفيش شحنات — اعمل شحنة جديدة.' })); return; }
    orders.forEach((o) => wrap.append(shipmentCard(o, openMyShipment)));
  } catch (err) { toast(err.message, 'err'); }
}
function shipmentCard(o, onclick) {
  return el('div', { class: 'ship-card', style: 'border-inline-start: 5px solid ' + statusColor(o.status), onclick: () => onclick(o.id) },
    el('div', { class: 'row1' }, el('span', { class: 'code', text: shipCode(o) }), statusBadge(o.status)),
    el('div', { class: 'to', text: 'إلى: ' + o.recipient_name + (o.governorate ? ' — ' + o.governorate : '') }),
    el('div', { class: 'meta' }, el('span', { class: 'type-pill', text: typeLabel(o.type) }), el('span', { class: 'amt', text: 'يُحصّل: ' + money(o.collected_amount) })),
    o.carrier_ref ? el('button', { class: 'btn sm', style: 'margin-top:10px;width:100%', text: '🖨 نزّل البوليصة', onclick: (e) => { e.stopPropagation(); openWaybill('/api/orders/' + o.id + '/waybill', 'بوليصة-' + shipCode(o)); } }) : null,
  );
}
async function openMyShipment(id) {
  try { const { order } = await api('/api/orders/' + id);
    $('#orderModalTitle').textContent = 'شحنة ' + shipCode(order);
    $('#orderModalBody').replaceChildren(...[
      orderDetailGrid(order),
      order.carrier_ref ? el('button', { class: 'btn primary', style: 'margin-bottom:10px', text: '🖨 نزّل بوليصة J&T', onclick: () => openWaybill('/api/orders/' + order.id + '/waybill', 'بوليصة-' + shipCode(order)) }) : null,
      el('h4', { text: 'سجل التتبّع' }), timeline(order.events),
    ].filter(Boolean));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}
function orderDetailGrid(o) {
  const field = (l, v, c2) => el('div', { class: 'field' + (c2 ? ' col2' : '') }, el('b', { text: l }), el('span', { text: v || '—' }));
  return el('div', { class: 'detail-grid' },
    field('كود الشحنة', shipCode(o)), field('الحالة', statusLabel(o.status)),
    field('النوع', typeLabel(o.type)), field('المحصّل', money(o.collected_amount)),
    field('المستلم', o.recipient_name), field('الموبايل', o.recipient_phone),
    field('المحافظة', o.governorate), field('المدينة', o.city),
    field('المنطقة', o.area), field('الشحن', money(o.shipping_fee)),
    o.type === 'collect_deliver' ? field('قيمة الأوردر', money(o.order_value)) : null,
    o.type === 'deliver_exchange' ? field('قيمة الاستبدال', money(o.replacement_value)) : null,
    field('العنوان', o.dropoff_address, true),
    o.carrier_ref ? field('الكود الداخلي (VOLTR)', o.code) : null,
    o.courier ? field('المندوب', o.courier) : null,
    o.notes ? field('ملاحظات', o.notes, true) : null,
  );
}
function shipmentFormFields(getFee) {
  // يرجّع {node, read} لنموذج بيانات الشحنة
  const tSel = typeSelect();
  const rName = el('input', { placeholder: 'اسم المستلم' });
  const rPhone = el('input', { type: 'tel', placeholder: 'موبايل المستلم 01xxxxxxxxx*' });
  const gSel = govSelect();
  const cityCombo = comboBox('المدينة / المركز*');
  const fillCities = () => cityCombo.setOptions(EG_AREAS[gSel.value] || []);
  gSel.addEventListener('change', fillCities); fillCities();
  const area = el('input', { placeholder: 'المنطقة*' });
  const addr = el('input', { placeholder: 'الشارع / تفاصيل العنوان*' });
  const ov = el('input', { type: 'number', min: '0', step: '1', placeholder: 'قيمة الأوردر', value: '' });
  const rv = el('input', { type: 'number', min: '0', step: '1', placeholder: 'قيمة الاستبدال', value: '' });
  const notes = el('input', { placeholder: 'ملاحظات (اختياري)' });
  const ovWrap = el('label', {}, 'قيمة الأوردر', ov);
  const rvWrap = el('label', {}, 'قيمة الاستبدال', rv);
  const calc = el('div', { class: 'calc-box' });
  function refresh() {
    const t = tSel.value;
    ovWrap.hidden = t !== 'collect_deliver'; rvWrap.hidden = t !== 'deliver_exchange';
    const f = getFee ? getFee(gSel.value) : fee();
    const c = collectedPreview(t, ov.value, rv.value, f);
    calc.replaceChildren(el('span', { text: 'يُحصّل من المستلم (الشحن ' + money(f) + ')' }), el('b', { text: money(c) }));
  }
  [tSel, gSel, ov, rv].forEach((x) => x.addEventListener('input', refresh));
  refresh();
  const node = el('div', {},
    el('label', {}, 'نوع الشحنة', tSel),
    el('label', {}, 'اسم المستلم', rName),
    el('label', {}, 'موبايل المستلم', rPhone),
    el('label', {}, 'المحافظة', gSel),
    el('label', {}, 'المدينة / المركز', cityCombo.wrap),
    el('label', {}, 'المنطقة', area),
    el('label', {}, 'العنوان', addr),
    ovWrap, rvWrap,
    el('label', {}, 'ملاحظات', notes),
    calc,
  );
  const read = () => ({ type: tSel.value, recipient_name: rName.value, recipient_phone: rPhone.value, governorate: gSel.value, city: cityCombo.input.value, area: area.value, address: addr.value, order_value: ov.value, replacement_value: rv.value, notes: notes.value });
  return { node, read };
}
// تحقّق بيانات الشحنة قبل الإرسال (J&T تطلب المدينة والمنطقة)
function shipDataError(d) {
  if (!d.recipient_name || !d.recipient_name.trim()) return 'اكتب اسم المستلم';
  if (!isEgMobile(d.recipient_phone)) return 'رقم موبايل المستلم غير صحيح — ' + PHONE_HINT;
  if (!d.city || !d.city.trim()) return 'اكتب المدينة / المركز';
  if (!d.area || !d.area.trim()) return 'اكتب المنطقة';
  if (!d.address || !d.address.trim()) return 'اكتب العنوان';
  return null;
}
function renderNewShipment() {
  const panel = $('#mpanel-new'); panel.replaceChildren();
  const form = shipmentFormFields();
  const card = el('div', { class: 'auth-card', style: 'max-width:560px' });
  card.append(el('h4', { text: 'شحنة جديدة', style: 'margin-top:0' }), form.node,
    el('button', { class: 'btn primary block', style: 'margin-top:14px', text: 'إنشاء الشحنة', onclick: async () => {
      const data = form.read();
      const err = shipDataError(data); if (err) return toast(err, 'err');
      try { const r = await api('/api/orders', { method: 'POST', body: data });
        if (r.shipWarning) toast('اتعملت الشحنة بس لسه ماراحتش J&T: ' + r.shipWarning, 'err');
        else toast('تم إنشاء الشحنة: ' + shipCode(r.order), 'ok');
        switchMerchantPanel('shipments'); }
      catch (err) { toast(err.message, 'err'); }
    } }));
  panel.append(card);
}
async function loadMoney() {
  const panel = $('#mpanel-money'); panel.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  try { const { balance: b } = await api('/api/orders/balance');
    panel.replaceChildren(balanceView(b), el('button', { class: 'btn primary', style: 'margin-top:14px', text: '⬇ تحميل كشف حسابي (Excel)', onclick: () => downloadFile('/api/orders/statement', 'كشف-حساب-VOLTR.xlsx') }));
  }
  catch (err) { panel.replaceChildren(el('div', { class: 'empty', text: err.message })); }
}
function balanceView(b) {
  const box = (n, l, net) => el('div', { class: 'b' + (net ? ' net' : '') }, el('div', { class: 'n', text: n }), el('div', { class: 'l', text: l }));
  return el('div', {},
    el('div', { class: 'balance' },
      box(money(b.collected), 'المحصّل (موصّل)'),
      box(money(b.shipping_total), 'الشحن'),
      box(b.returns_count + ' (' + money(b.return_fees) + ')', 'المرتجعات'),
      box(money(b.transferred), 'المحوّل لك'),
      box(money(b.net_balance), 'المتبقّي لك', true),
    ),
    el('p', { class: 'hint', style: 'text-align:right;margin-top:14px', text: 'المتبقّي = المحصّل − الشحن − المرتجعات − المحوّل.' }),
  );
}

// ===================== الإدارة =====================
let lastSync = 0;
async function syncStatuses(silent) {
  try {
    if (!silent) toast('بنحدّث الحالات من J&T…');
    lastSync = Date.now();
    const r = await api('/api/admin/orders/sync-status', { method: 'POST' });
    if (!silent) toast(r.updated ? ('اتحدّثت ' + r.updated + ' شحنة ✅') : 'مفيش تحديثات جديدة', 'ok');
    if (r.updated) { await loadStats(); await loadAdminOrders(); }
  } catch (e) { if (!silent) toast(e.message, 'err'); }
}
function maybeAutoSync() { if (Date.now() - lastSync > 90000) syncStatuses(true); }
function wireAdmin() {
  document.querySelectorAll('[data-panel]').forEach((st) => st.addEventListener('click', () => {
    document.querySelectorAll('[data-panel]').forEach((x) => x.classList.remove('active')); st.classList.add('active');
    for (const p of ['orders', 'neworder', 'merchants', 'pricing']) $('#panel-' + p).hidden = p !== st.dataset.panel;
    if (st.dataset.panel === 'orders') { loadStats(); loadAdminOrders(); maybeAutoSync(); }
    if (st.dataset.panel === 'merchants') loadMerchants();
    if (st.dataset.panel === 'neworder') renderAdminNewOrder();
    if (st.dataset.panel === 'pricing') renderPricing();
  }));
  $('#adminRefresh').addEventListener('click', loadAdminOrders);
  const wbDate = $('#adminWbDate');
  if (wbDate && !wbDate.value) { const d = new Date(); wbDate.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  const dayParam = () => (wbDate && wbDate.value ? 'date=' + wbDate.value : '');
  const dayName = () => (wbDate && wbDate.value ? wbDate.value : 'اليوم');
  const bulkWb = $('#adminBulkWaybills');
  if (bulkWb) bulkWb.addEventListener('click', () => { toast('بنجمّع بوالص اليوم… ممكن تاخد شوية'); openWaybill('/api/admin/orders/bulk/waybills?' + dayParam(), 'بوالص-' + dayName()); });
  const reprint = $('#adminReprintDay');
  if (reprint) reprint.addEventListener('click', () => { if (!confirm('هيعيد طباعة كل بوالص اليوم ده حتى اللي اتطبعت قبل كده. تمام؟')) return; toast('بنجمّع بوالص اليوم…'); openWaybill('/api/admin/orders/bulk/waybills?all=1&' + dayParam(), 'بوالص-' + dayName()); });
  $('#adminStatus').addEventListener('change', loadAdminOrders);
  let t; $('#adminSearch').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadAdminOrders, 350); });
}
async function loadAdmin() { await loadStats(); await loadAdminOrders(); maybeAutoSync(); }
async function loadStats() {
  try { const s = await api('/api/admin/stats'); const wrap = $('#adminStats'); wrap.replaceChildren();
    const card = (name, cls, n, l) => el('div', { class: 'stat' }, el('div', { class: 'stat-ico ' + cls }, iconSvg(name)), el('div', { class: 'n', text: n }), el('div', { class: 'l', text: l }));
    wrap.append(card('box', 'accent', s.total, 'الشحنات'), card('check', 'ok', s.by_status.delivered || 0, 'تم تسليمها'), card('undo', 'danger', s.by_status.returned || 0, 'مرتجع'), card('store', 'navy', s.merchants, 'التجار'), card('cash', 'ok', money(s.collected), 'محصّل'), card('clock', 'warn', money(s.pending), 'تحت التحصيل'));
  } catch (err) { toast(err.message, 'err'); }
}
async function loadAdminOrders() {
  const body = $('#adminOrdersBody'); body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: 'جاري التحميل…' })));
  try { const params = new URLSearchParams();
    if ($('#adminStatus').value) params.set('status', $('#adminStatus').value);
    if ($('#adminSearch').value.trim()) params.set('q', $('#adminSearch').value.trim());
    const { orders } = await api('/api/admin/orders?' + params.toString()); body.replaceChildren();
    if (!orders.length) { body.append(el('tr', {}, el('td', { colspan: '8', class: 'empty', text: 'مفيش شحنات' }))); return; }
    orders.forEach((o) => { const tr = el('tr', { style: 'border-inline-start: 4px solid ' + statusColor(o.status), onclick: () => openAdminOrder(o.id) });
      tr.append(el('td', { class: 'code', 'data-label': 'الكود', text: shipCode(o) }), el('td', { 'data-label': 'التاجر', text: o.brand_name || o.customer_name }), el('td', { 'data-label': 'المستلم', text: o.recipient_name }), el('td', { 'data-label': 'المحافظة', text: o.governorate || '—' }), el('td', { 'data-label': 'النوع' }, el('span', { class: 'type-pill', text: typeLabel(o.type) })), el('td', { 'data-label': 'المحصّل' }, el('span', {}, money(o.collected_amount), codMismatch(o) ? el('div', { class: 'cod-warn', text: '⚠️ عند J&T: ' + money(o.carrier_cod) }) : null)), el('td', { 'data-label': 'الحالة' }, statusBadge(o.status)), el('td', {}, o.carrier_ref ? el('button', { class: 'btn sm primary', title: 'نزّل البوليصة', text: '🖨', onclick: (e) => { e.stopPropagation(); openWaybill('/api/admin/orders/' + o.id + '/waybill', 'بوليصة-' + shipCode(o)); } }) : null, ' ', el('span', { class: 'btn sm', text: 'تفاصيل' })));
      body.append(tr); });
  } catch (err) { body.replaceChildren(el('tr', {}, el('td', { colspan: '8', text: err.message }))); }
}
// اللي المندوب هيحصّله فعلًا = المسجّل عند J&T لو معروف
const courierDue = (o) => Number(o.carrier_cod ?? o.collected_amount) || 0;
const codMismatch = (o) => o.carrier_ref && o.carrier_cod != null && o.status !== 'cancelled' && Number(o.carrier_cod) !== Number(o.collected_amount);
// رقم واتساب بصيغة دولية (مصر: 20 + الرقم بدون صفر البداية)
function waNumber(p) { return '20' + String(p || '').replace(/\D/g, '').replace(/^0+/, ''); }
// نص رسالة واتساب الجاهزة للعميل
function waMessage(o) {
  const lines = ['مرحبًا ' + (o.recipient_name || '') + ' 👋', 'شحنتك رقم ' + shipCode(o) + (o.brand_name ? ' من ' + o.brand_name : '')];
  if (o.status === 'out_for_delivery') {
    lines.push('خرجت للتسليم النهاردة' + (o.courier ? ' مع المندوب ' + o.courier : '') + ' 🚚');
    if (o.courier_phone) lines.push('رقم المندوب للتواصل: ' + o.courier_phone);
  } else if (o.status === 'delivered') lines.push('تم تسليمها ✅');
  else lines.push('جاري شحنها 📦');
  if (courierDue(o) > 0) lines.push('المبلغ المطلوب تحصيله: ' + money(courierDue(o)));
  lines.push('— VOLTR Logistics');
  return lines.join('\n');
}
function waButton(o) {
  if (!o.recipient_phone) return null;
  return el('a', {
    class: 'btn sm', style: 'background:#25D366;border-color:#25D366;color:#fff;font-weight:700;text-decoration:none',
    href: 'https://wa.me/' + waNumber(o.recipient_phone) + '?text=' + encodeURIComponent(waMessage(o)),
    target: '_blank', rel: 'noopener', text: '📱 واتساب للعميل',
  });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('اتنسخ: ' + text, 'ok'); } catch { toast('انسخه يدوي: ' + text); }
}
// تعديل المبلغ على موقع J&T (بعد استلام المندوب) + التأكد منه بالقراءة من J&T
function carrierEditPanel(order, total) {
  const url = state.config?.shipping?.portal_url;
  const result = el('div', { class: 'hint', text: 'بعد ما تحفظ هناك، ارجع هنا ودوس «عدّلته — اتأكد».' });
  const check = el('button', { class: 'btn primary sm', text: '✅ عدّلته — اتأكد', onclick: async () => {
    check.disabled = true; result.className = 'hint'; result.textContent = 'بنقرا المبلغ من J&T…';
    try {
      let r;
      // القراءة من J&T ممكن تتأخر لحظات بعد الحفظ
      for (let i = 0; i < 4; i++) {
        r = await api('/api/admin/orders/' + order.id + '/amount/confirm', { method: 'POST', body: { collected_amount: total } });
        if (r.matched) break;
        if (i < 3) await new Promise((ok) => setTimeout(ok, 2000));
      }
      if (r.matched) { toast('اتأكد ✅ المندوب هيحصّل ' + money(total), 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(order.id); return; }
      result.className = 'cod-warn'; result.textContent = '⚠️ لسه المسجّل عند J&T ' + money(r.amount) + ' مش ' + money(total) + '. لو حفظته حالًا، استنى دقيقة ودوس تاني.';
    } catch (e) { result.className = 'cod-warn'; result.textContent = e.message; }
    check.disabled = false;
  } });
  const row = (label, value) => el('div', { class: 'line' }, el('span', { text: label }), el('b', { dir: 'ltr', text: value }), el('button', { class: 'btn sm', text: '📋 نسخ', onclick: () => copyText(value) }));
  return el('div', { class: 'carrier-edit' },
    el('b', { text: 'عدّل المبلغ على موقع J&T' }),
    row('١. دوّر على البوليصة:', order.carrier_ref),
    row('٢. اكتب مبلغ التحصيل:', String(total)),
    el('div', { class: 'line' }, el('a', { class: 'btn sm', href: url, target: '_blank', rel: 'noopener', text: '🌐 افتح موقع J&T' }), check),
    result);
}
async function openAdminOrder(id) {
  try { const { order } = await api('/api/admin/orders/' + id);
    $('#orderModalTitle').textContent = 'شحنة ' + shipCode(order);
    const body = $('#orderModalBody'); body.replaceChildren();
    body.append(el('div', { class: 'detail-grid' }, el('div', { class: 'field' }, el('b', { text: 'التاجر' }), el('span', { text: (order.brand_name || order.customer_name) })), el('div', { class: 'field' }, el('b', { text: 'موبايل التاجر' }), el('span', { text: order.customer_phone || '—' }))));
    body.append(orderDetailGrid(order));
    const actions = el('div', { class: 'admin-actions' });
    const sel = el('select'); (state.config.statuses).forEach((s) => sel.append(el('option', { value: s.key, text: s.label }))); sel.value = order.status;
    const note = el('input', { placeholder: 'ملاحظة (اختياري)' });
    actions.append(el('div', { class: 'line' }, el('span', { text: 'الحالة:' }), sel, note, el('button', { class: 'btn primary sm', text: 'حفظ', onclick: async () => { try { await api('/api/admin/orders/' + id + '/status', { method: 'PATCH', body: { status: sel.value, note: note.value } }); toast('تم', 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } })));
    if (order.courier_phone) actions.append(el('div', { class: 'line' }, el('span', { text: '📞 رقم المندوب: ' + order.courier_phone + (order.courier ? ' (' + order.courier + ')' : '') })));
    const courier = el('input', { placeholder: 'اسم المندوب', value: order.courier || '' });
    actions.append(el('div', { class: 'line' }, el('span', { text: 'المندوب:' }), courier, el('button', { class: 'btn sm', text: 'حفظ', onclick: async () => { try { await api('/api/admin/orders/' + id, { method: 'PATCH', body: { courier: courier.value } }); toast('تم', 'ok'); loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } })));
    if (codMismatch(order)) actions.append(el('div', { class: 'cod-warn', text: '⚠️ المندوب ' + (order.status === 'delivered' ? 'كان المفروض يحصّل ' : 'هيحصّل ') + money(order.carrier_cod) + ' (المسجّل عند J&T)، والمكتوب هنا ' + money(order.collected_amount) }));
    // تعديل مبلغ التحصيل الكامل (يحدّث عند J&T لو متسجّلة ولسه ماستلمتش)
    if (!['cancelled', 'delivered', 'returned'].includes(order.status)) {
      const amt = el('input', { type: 'number', min: '0', step: '1', value: String(order.collected_amount || 0), style: 'max-width:130px' });
      const portal = state.config?.shipping?.portal_url;
      // بعد استلام المندوب، J&T بتقبل التعديل من موقعهم بس
      const viaPortal = Boolean(portal && order.carrier_ref && ['picked_up', 'in_transit', 'out_for_delivery'].includes(order.status));
      const slot = el('div', {});
      const saveAmt = async (raw) => {
        const val = Number(raw);
        if (String(raw).trim() === '' || !Number.isFinite(val) || val < 0) return toast('اكتب مبلغ صحيح', 'err');
        if (viaPortal) {
          slot.replaceChildren(carrierEditPanel(order, val));
          copyText(order.carrier_ref);
          window.open(portal, '_blank', 'noopener');
          return;
        }
        if (!confirm('المندوب هيحصّل من العميل ' + money(val) + ' شامل الشحن، بدل ' + money(courierDue(order)) + '. تمام؟')) return;
        try { await api('/api/admin/orders/' + id + '/amount', { method: 'PATCH', body: { collected_amount: val } }); toast('تم تعديل المبلغ', 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(id); }
        catch (e) {
          toast(e.message, 'err');
          if (e.status === 409 && portal) slot.replaceChildren(carrierEditPanel(order, val));
        }
      };
      actions.append(el('div', { class: 'line' },
        el('span', { text: 'مبلغ التحصيل (شامل الشحن):' }), amt,
        el('button', { class: 'btn primary sm', text: viaPortal ? '✏️ تعديل سريع على موقع J&T' : '💾 تعديل المبلغ', onclick: () => saveAmt(amt.value) }),
        el('button', { class: 'btn sm', text: '✅ مدفوع (تحصيل صفر)', onclick: () => { amt.value = '0'; saveAmt(0); } }),
      ), slot);
    }
    const wab = waButton(order);
    if (wab) actions.append(el('div', { class: 'line' }, el('span', { text: 'إبلاغ العميل:' }), wab));
    const ship = el('div', { class: 'line' });
    if (order.carrier_ref) ship.append(el('span', { text: '✅ متسجّلة بالشحن: ' + order.carrier_ref }), el('button', { class: 'btn primary sm', text: '🖨 نزّل بوليصة J&T', onclick: () => openWaybill('/api/admin/orders/' + id + '/waybill', 'بوليصة-' + shipCode(order)) }));
    else ship.append(el('button', { class: 'btn primary sm', text: '🚚 إرسال لشركة الشحن (' + state.config.shipping.label + ')', onclick: async () => { try { await api('/api/admin/orders/' + id + '/ship', { method: 'POST' }); toast('تم', 'ok'); await loadAdminOrders(); openAdminOrder(id); } catch (e) { toast(e.message, 'err'); } } }));
    actions.append(ship);
    if (!['cancelled', 'delivered', 'returned'].includes(order.status)) {
      actions.append(el('div', { class: 'line', style: 'margin-top:4px' }, el('button', {
        class: 'btn sm', style: 'background:#c0392b;border-color:#c0392b;color:#fff;font-weight:700',
        text: '🚫 إلغاء الشحنة',
        onclick: async () => {
          if (!confirm('متأكد إنك عايز تلغي الشحنة؟' + (order.carrier_ref ? '\nهتتلغي كمان عند شركة الشحن J&T.' : ''))) return;
          try { await api('/api/admin/orders/' + id + '/status', { method: 'PATCH', body: { status: 'cancelled', note: 'إلغاء الشحنة' } }); toast('تم إلغاء الشحنة', 'ok'); await loadStats(); await loadAdminOrders(); openAdminOrder(id); }
          catch (e) { toast(e.message, 'err'); }
        },
      })));
    }
    body.append(actions, el('h4', { text: 'سجل التتبّع' }), timeline(order.events));
    openModal('modal-order');
  } catch (err) { toast(err.message, 'err'); }
}
async function renderAdminNewOrder() {
  const panel = $('#panel-neworder'); panel.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  let merchants = []; try { merchants = (await api('/api/admin/merchants')).merchants; } catch (e) { panel.replaceChildren(el('div', { class: 'empty', text: e.message })); return; }
  panel.replaceChildren();
  const mSel = el('select'); mSel.append(el('option', { value: '', text: '— اختر التاجر —' })); merchants.forEach((m) => mSel.append(el('option', { value: m.id, text: `${m.brand_name || m.name}` })));
  const form = shipmentFormFields();
  const card = el('div', { class: 'auth-card', style: 'max-width:560px' });
  card.append(el('h4', { text: 'شحنة لتاجر', style: 'margin-top:0' }), el('label', {}, 'التاجر', mSel), form.node,
    el('button', { class: 'btn primary block', style: 'margin-top:14px', text: 'إنشاء الشحنة', onclick: async () => {
      if (!mSel.value) return toast('اختر التاجر', 'err');
      const data = form.read();
      const err = shipDataError(data); if (err) return toast(err, 'err');
      try { const r = await api('/api/admin/orders', { method: 'POST', body: { merchant_id: Number(mSel.value), ...data } }); toast(r.shipWarning ? ('اتعملت بس لسه ماراحتش J&T: ' + r.shipWarning) : ('تم: ' + shipCode(r.order)), r.shipWarning ? 'err' : 'ok'); loadStats(); loadAdminOrders(); renderAdminNewOrder(); }
      catch (e) { toast(e.message, 'err'); }
    } }));
  panel.append(card);
}
async function loadMerchants() {
  const body = $('#adminMerchantsBody'); body.replaceChildren(el('tr', {}, el('td', { colspan: '6', text: 'جاري التحميل…' })));
  try { const { merchants } = await api('/api/admin/merchants'); body.replaceChildren();
    if (!merchants.length) { body.append(el('tr', {}, el('td', { colspan: '6', class: 'empty', text: 'مفيش تجار' }))); return; }
    merchants.forEach((m) => {
      const actBtn = el('button', { class: 'btn sm ' + (m.is_active ? 'danger' : 'ok'), text: m.is_active ? 'إيقاف' : 'تفعيل', onclick: async (e) => { e.stopPropagation(); try { await api('/api/admin/merchants/' + m.id, { method: 'PATCH', body: { is_active: !m.is_active } }); toast('تم', 'ok'); loadMerchants(); } catch (er) { toast(er.message, 'err'); } } });
      const settleBtn = el('button', { class: 'btn sm', text: 'الفلوس', onclick: (e) => { e.stopPropagation(); openSettle(m); } });
      body.append(el('tr', {}, el('td', { 'data-label': 'الاسم', text: m.name }), el('td', { 'data-label': 'البراند', text: m.brand_name || '—' }), el('td', { 'data-label': 'المحافظة', text: m.governorate || '—' }), el('td', { 'data-label': 'الشحنات', text: m.shipments_count }), el('td', { 'data-label': 'الحالة' }, el('span', { class: 'status ' + (m.is_active ? 's-delivered' : 's-cancelled'), text: m.is_active ? 'نشط' : 'موقوف' })), el('td', {}, settleBtn, ' ', actBtn)));
    });
  } catch (err) { body.replaceChildren(el('tr', {}, el('td', { colspan: '6', text: err.message }))); }
}
async function openSettle(m) {
  try { const { balance: b, transfers } = await api('/api/admin/merchants/' + m.id + '/balance');
    $('#settleTitle').textContent = 'تسوية: ' + (m.brand_name || m.name);
    const body = $('#settleBody'); body.replaceChildren(balanceView(b));
    body.append(el('button', { class: 'btn primary', style: 'margin-top:12px', text: '⬇ تحميل كشف الحساب وإرساله للتاجر (Excel)', onclick: () => downloadFile('/api/admin/merchants/' + m.id + '/statement', 'كشف-' + ((m.brand_name || m.name) || m.id) + '.xlsx') }));
    const amt = el('input', { type: 'number', min: '1', placeholder: 'مبلغ التحويل' });
    const note = el('input', { placeholder: 'ملاحظة (اختياري)' });
    body.append(el('h4', { text: 'تسجيل تحويل' }), el('div', { class: 'admin-actions' }, el('div', { class: 'line' }, amt, note, el('button', { class: 'btn primary sm', text: 'حفظ التحويل', onclick: async () => { try { await api('/api/admin/merchants/' + m.id + '/transfer', { method: 'POST', body: { amount: amt.value, note: note.value } }); toast('تم التحويل', 'ok'); openSettle(m); loadMerchants(); } catch (e) { toast(e.message, 'err'); } } }))));
    if (transfers && transfers.length) { const ul = el('ul', { class: 'timeline' }); transfers.forEach((t) => ul.append(el('li', {}, el('div', { class: 't-status', text: money(t.amount) }), t.note ? el('div', { class: 't-note', text: t.note }) : null, el('div', { class: 't-time', text: fmtDate(t.created_at) })))); body.append(el('h4', { text: 'التحويلات السابقة' }), ul); }
    openModal('modal-settle');
  } catch (err) { toast(err.message, 'err'); }
}
async function renderPricing() {
  const panel = $('#panel-pricing'); panel.replaceChildren(el('div', { class: 'empty', text: 'جاري التحميل…' }));
  let pricing = []; try { pricing = (await api('/api/admin/pricing')).pricing; } catch (e) { panel.replaceChildren(el('div', { class: 'empty', text: e.message })); return; }
  const map = Object.fromEntries(pricing.map((p) => [p.governorate, p.fee]));
  panel.replaceChildren();
  const gSel = govSelect(); const feeInp = el('input', { type: 'number', min: '0', placeholder: 'السعر' });
  gSel.addEventListener('change', () => { if (map[gSel.value] != null) feeInp.value = map[gSel.value]; });
  if (gSel.value && map[gSel.value] != null) feeInp.value = map[gSel.value];
  const card = el('div', { class: 'auth-card', style: 'max-width:560px' });
  card.append(el('h4', { text: 'سعر الشحن لكل محافظة', style: 'margin-top:0' }), el('p', { class: 'hint', style: 'text-align:right', text: 'الافتراضي ' + money(fee()) + ' للمحافظات غير المحددة.' }),
    el('div', { class: 'admin-actions' }, el('div', { class: 'line' }, gSel, feeInp, el('button', { class: 'btn primary sm', text: 'حفظ', onclick: async () => { try { const r = await api('/api/admin/pricing', { method: 'POST', body: { governorate: gSel.value, fee: feeInp.value } }); toast('تم', 'ok'); renderPricing(); } catch (e) { toast(e.message, 'err'); } } }))));
  if (pricing.length) {
    const t = el('div', { class: 'table-wrap', style: 'margin-top:14px' });
    const tb = el('table', { class: 'data-table' });
    tb.append(el('thead', {}, el('tr', {}, el('th', { text: 'المحافظة' }), el('th', { text: 'السعر' }))));
    const tbody = el('tbody', {});
    pricing.forEach((p) => tbody.append(el('tr', {}, el('td', { text: p.governorate }), el('td', { text: money(p.fee) }))));
    tb.append(tbody); t.append(tb); card.append(t);
  }
  panel.append(card);
}

// ===================== الإقلاع =====================
async function boot() {
  try { state.config = await api('/api/config', { auth: false }); } catch { state.config = { statuses: [], shipment_types: [], governorates: [], currency: 'ج', shipping: { label: 'يدوي' }, default_shipping_fee: 100 }; }
  const sSel = $('#adminStatus'); (state.config.statuses || []).forEach((s) => sSel.append(el('option', { value: s.key, text: s.label })));
  const rg = $('#regGov'); (state.config.governorates || []).forEach((g) => rg.append(el('option', { value: g, text: g })));
  const rpp = $('#regPickupProv'); if (rpp) (state.config.governorates || []).forEach((g) => rpp.append(el('option', { value: g, text: g })));
  const wa = $('#waFab'); if (wa) wa.href = 'https://wa.me/201503007477?text=' + encodeURIComponent('مرحبًا VOLTR، محتاج مساعدة');
  wireAuth(); wireTrack(); wireMerchant(); wireAdmin();
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { state.user = (await api('/api/auth/me')).user; break; }
      catch (err) {
        // توكن باطل/منتهي فعلًا → سجّل خروج. أي خطأ تاني (نت/سيرفر) → سيب التوكن وأعد المحاولة
        if (err && (err.status === 401 || err.status === 403)) { localStorage.removeItem(TOKEN_KEY); break; }
        if (attempt < 2) await new Promise((r) => setTimeout(r, 900));
      }
    }
  }
  routeByRole();
  if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); }
}
boot();
