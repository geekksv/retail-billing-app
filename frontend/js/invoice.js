const printButton = document.getElementById('printButton');

async function loadInvoice() {
  const billId = new URLSearchParams(window.location.search).get('id');
  if (!billId) {
    showMessage('No bill selected');
    return;
  }

  try {
    const [bill, shop] = await Promise.all([
      api(`/api/bills/${encodeURIComponent(billId)}`),
      api('/api/settings'),
    ]);

    const invoice = document.getElementById('invoice');
    invoice.innerHTML = invoiceHtml(bill, shop);
    invoice.hidden = false;
    printButton.disabled = false;
  } catch (error) {
    showMessage(error.message);
  }
}

function invoiceHtml(bill, shop) {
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

printButton.addEventListener('click', () => window.print());

loadInvoice();
