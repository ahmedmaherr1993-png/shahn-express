import ExcelJS from 'exceljs';
import { get, all } from './db.js';
import { SHIPMENT_TYPE_LABELS, STATUS_LABELS, RETURN_FEE } from './constants.js';
import { merchantBalance } from './orders.service.js';

const BRAND_BLUE = 'FF2F6BDF';
const HEAD_BG = 'FF0E1526';
const TOTAL_BG = 'FFE8EEF9';

function fmtDate(iso) {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; }
}

// يبني ملف Excel لكشف حساب تاجر، ويرجّع { buffer, filename, merchant }
export async function buildMerchantStatement(merchantId) {
  const m = await get("SELECT id, name, brand_name, phone FROM users WHERE id = ? AND role = 'customer'", [merchantId]);
  if (!m) { const e = new Error('التاجر غير موجود'); e.status = 404; throw e; }

  const rows = await all(
    `SELECT code, recipient_name, governorate, type, status, collected_amount, shipping_fee, updated_at
     FROM orders WHERE customer_id = ? AND status IN ('delivered','returned')
     ORDER BY updated_at ASC, id ASC`, [merchantId]);
  const transfers = await all(
    'SELECT amount, note, created_at FROM merchant_transfers WHERE merchant_id = ? ORDER BY id ASC', [merchantId]);
  const bal = await merchantBalance(merchantId);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'VOLTR Logistics';
  wb.created = new Date();
  const ws = wb.addWorksheet('كشف حساب');
  ws.views = [{ rightToLeft: true, state: 'frozen', ySplit: 5 }];

  const headers = ['م', 'الكود', 'المستلم', 'المحافظة', 'النوع', 'الحالة', 'المحصّل', 'خصم الشحن', 'خصم المرتجع', 'الصافي'];
  ws.columns = [
    { width: 5 }, { width: 14 }, { width: 18 }, { width: 14 }, { width: 16 },
    { width: 16 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 },
  ];

  // ترويسة
  ws.mergeCells('A1', 'J1');
  const t1 = ws.getCell('A1');
  t1.value = 'VOLTR Logistics — كشف حساب التاجر';
  t1.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  t1.alignment = { horizontal: 'center', vertical: 'middle' };
  t1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_BLUE } };
  ws.getRow(1).height = 26;

  ws.mergeCells('A2', 'J2');
  ws.getCell('A2').value = `التاجر: ${m.brand_name || m.name}${m.name && m.brand_name ? ' (' + m.name + ')' : ''}  —  موبايل: ${m.phone || '—'}`;
  ws.getCell('A2').alignment = { horizontal: 'right' };
  ws.getCell('A2').font = { bold: true };

  ws.mergeCells('A3', 'J3');
  ws.getCell('A3').value = `تاريخ الكشف: ${fmtDate(new Date().toISOString())}`;
  ws.getCell('A3').alignment = { horizontal: 'right' };
  ws.getCell('A3').font = { color: { argb: 'FF666666' } };

  // صف العناوين (صف 5)
  const headRow = ws.getRow(5);
  headers.forEach((h, i) => {
    const c = headRow.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_BG } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = { bottom: { style: 'thin', color: { argb: 'FFBBBBBB' } } };
  });
  headRow.height = 20;

  // صفوف الشحنات
  let n = 0;
  rows.forEach((r) => {
    n += 1;
    const delivered = r.status === 'delivered';
    const collected = delivered ? Number(r.collected_amount) || 0 : 0;
    const shipping = delivered ? Number(r.shipping_fee) || 0 : 0;
    const ret = r.status === 'returned' ? RETURN_FEE : 0;
    const net = collected - shipping - ret;
    const row = ws.addRow([
      n, r.code, r.recipient_name || '—', r.governorate || '—',
      SHIPMENT_TYPE_LABELS[r.type] || r.type, STATUS_LABELS[r.status] || r.status,
      collected, shipping, ret, net,
    ]);
    [7, 8, 9, 10].forEach((ci) => { row.getCell(ci).numFmt = '#,##0" ج"'; });
    row.getCell(10).font = { bold: true, color: { argb: net < 0 ? 'FFC0392B' : 'FF1E7E45' } };
    if (r.status === 'returned') row.getCell(6).font = { color: { argb: 'FFC0392B' } };
  });

  if (rows.length === 0) {
    const row = ws.addRow(['', 'لا توجد شحنات مُسلّمة أو مرتجعة بعد', '', '', '', '', '', '', '', '']);
    ws.mergeCells(`A${row.number}`, `J${row.number}`);
    row.getCell(1).alignment = { horizontal: 'center' };
    row.getCell(1).font = { italic: true, color: { argb: 'FF888888' } };
  }

  // إجمالي الجدول
  const totalRow = ws.addRow(['', '', '', '', '', 'الإجمالي', bal.collected, bal.shipping_total, bal.return_fees, bal.collected - bal.shipping_total - bal.return_fees]);
  totalRow.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } }; c.font = { bold: true }; });
  [7, 8, 9, 10].forEach((ci) => { totalRow.getCell(ci).numFmt = '#,##0" ج"'; });

  // ملخّص التسوية
  ws.addRow([]);
  const summ = [
    ['إجمالي المبلغ المحصّل (شحنات مُسلّمة)', bal.collected],
    ['− خصم الشحن', bal.shipping_total],
    [`− خصم المرتجعات (${bal.returns_count} × ${RETURN_FEE})`, bal.return_fees],
    ['− المحوّل لك سابقًا', bal.transferred],
    ['= الصافي المستحق لك الآن', bal.net_balance],
  ];
  summ.forEach((pair, idx) => {
    const r = ws.addRow(['', '', '', '', '', '', '', pair[0], '', pair[1]]);
    ws.mergeCells(`H${r.number}`, `I${r.number}`);
    r.getCell(8).alignment = { horizontal: 'right' };
    r.getCell(10).numFmt = '#,##0" ج"';
    const last = idx === summ.length - 1;
    r.getCell(8).font = { bold: last };
    r.getCell(10).font = { bold: true, size: last ? 13 : 11, color: { argb: last ? BRAND_BLUE : 'FF222222' } };
    if (last) { r.getCell(8).fill = r.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } }; }
  });

  // سجل التحويلات
  if (transfers.length) {
    ws.addRow([]);
    const h = ws.addRow(['', '', '', '', '', '', '', 'التاريخ', 'ملاحظة', 'المبلغ المحوّل']);
    [8, 9, 10].forEach((ci) => { h.getCell(ci).font = { bold: true }; });
    transfers.forEach((tr) => {
      const r = ws.addRow(['', '', '', '', '', '', '', fmtDate(tr.created_at), tr.note || '—', Number(tr.amount) || 0]);
      r.getCell(10).numFmt = '#,##0" ج"';
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  const filename = `VOLTR-statement-${m.id}-${date}.xlsx`;
  return { buffer, filename, merchant: m };
}
