// The tax invoice. The Invoice page shows invoiceHtml(), and every saved bill is also
// written to the data folder as a file made by invoiceFile(), so the shopkeeper can
// open or print any invoice from the folder even without the app.
import { esc, formatDate, minusMoney, money } from './format.js';

export function invoiceHtml(bill, shop) {
  return `
    <div class="invoice-top">
      <div>
        <h1>${esc(shop.shop_name)}</h1>
        <div>${esc(shop.address)}</div>
        <div>Phone: ${esc(shop.phone)}</div>
        <div>GSTIN: ${esc(shop.gstin)}</div>
      </div>
      <div class="invoice-title">
        <strong>Tax Invoice</strong>
        <div>${esc(bill.invoice_no)}</div>
        <div>${formatDate(bill.created_at)}</div>
      </div>
    </div>

    <div class="invoice-customer">
      <div><strong>Customer:</strong> ${esc(bill.customer_name) || 'Walk-in customer'}</div>
      ${bill.customer_phone ? `<div><strong>Phone:</strong> ${esc(bill.customer_phone)}</div>` : ''}
      <div><strong>Payment:</strong> ${esc(bill.payment_mode)}</div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="number">Price</th>
            <th class="number">Qty</th>
            <th class="number">GST</th>
            <th class="number">Amount</th>
          </tr>
        </thead>
        <tbody>${bill.items.map(itemRow).join('')}</tbody>
      </table>
    </div>

    <div class="invoice-totals">
      <div class="totals-row"><span>Subtotal</span><span>${money(bill.subtotal)}</span></div>
      <div class="totals-row">
        <span>Discount (${bill.discount_percent}%)</span>
        <span>${minusMoney(bill.discount_amount)}</span>
      </div>
      ${gstRows(bill)}
      <div class="totals-row grand"><span>Total</span><span>${money(bill.grand_total)}</span></div>
    </div>

    <p class="invoice-footer">Thank you for shopping with us!</p>`;
}

// A bill to another state shows IGST; otherwise CGST and SGST.
function gstRows(bill) {
  if (bill.is_interstate) {
    return `<div class="totals-row"><span>IGST</span><span>${money(bill.igst)}</span></div>`;
  }
  return `
      <div class="totals-row"><span>CGST</span><span>${money(bill.cgst)}</span></div>
      <div class="totals-row"><span>SGST</span><span>${money(bill.sgst)}</span></div>`;
}

function itemRow(item) {
  return `
    <tr>
      <td>${esc(item.product_name)}</td>
      <td class="number">${money(item.price)}</td>
      <td class="number">${item.quantity}</td>
      <td class="number">${item.gst_percent}%</td>
      <td class="number">${money(item.line_total)}</td>
    </tr>`;
}

// The styles are inside the file, so it looks right when opened on its own.
const FILE_STYLE = `
  body { margin: 0; padding: 24px; color: #1c2624; font: 15px/1.5 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif; }
  .invoice { max-width: 760px; margin: 0 auto; }
  .invoice-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; padding-bottom: 16px; border-bottom: 2px solid #1c2624; }
  .invoice-top h1 { margin: 0 0 4px; }
  .invoice-title { text-align: right; }
  .invoice-title strong { display: block; font-size: 18px; }
  .invoice-customer { margin: 16px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { color: #5f6e6a; font-size: 13px; text-align: left; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #dbe2df; }
  .number { text-align: right; }
  .invoice-totals { width: 280px; max-width: 100%; margin: 16px 0 0 auto; }
  .totals-row { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals-row.grand { margin: 8px 0 14px; padding-top: 10px; border-top: 2px solid #1c2624; font-size: 20px; font-weight: 700; }
  .invoice-footer { margin: 28px 0 0; color: #5f6e6a; text-align: center; }
  @media print { body { padding: 0; } }`;

// A complete web page for one invoice, saved as invoices/INV-0001.html
export function invoiceFile(bill, shop) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(bill.invoice_no)} - ${esc(shop.shop_name)}</title>
  <style>${FILE_STYLE}
  </style>
</head>
<body>
  <div class="invoice">${invoiceHtml(bill, shop)}
  </div>
</body>
</html>
`;
}
