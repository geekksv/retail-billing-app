import { api, download, esc, localDate, money, showMessage } from './api.js';

const fromInput = document.getElementById('from');
const toInput = document.getElementById('to');
const csvButton = document.getElementById('downloadCsv');

// Starts with this month: from the 1st till today.
const today = new Date();
fromInput.value = localDate(new Date(today.getFullYear(), today.getMonth(), 1));
toInput.value = localDate(today);

const range = () => `from=${fromInput.value}&to=${toInput.value}`;

async function loadReport() {
  showMessage('');

  try {
    const report = await api(`/api/reports/sales?${range()}`);
    const { totals } = report;

    document.getElementById('totalSales').textContent = money(totals.grand_total);
    document.getElementById('billCount').textContent = totals.bill_count;
    document.getElementById('gstTotal').textContent = money(totals.cgst + totals.sgst + totals.igst);
    document.getElementById('discountTotal').textContent = money(totals.discount_amount);

    fillTable('dailyRows', report.daily, 4, 'No bills in these dates', (day) => `
      <tr>
        <td>${esc(day.day)}</td>
        <td class="number">${day.bill_count}</td>
        <td class="number">${money(day.gst)}</td>
        <td class="number">${money(day.grand_total)}</td>
      </tr>`);

    fillTable('topProducts', report.top_products, 3, 'Nothing sold yet', (product) => `
      <tr>
        <td>${esc(product.product_name)}</td>
        <td class="number">${product.quantity}</td>
        <td class="number">${money(product.amount)}</td>
      </tr>`);

    fillTable('paymentModes', report.payment_modes, 3, 'No payments yet', (mode) => `
      <tr>
        <td>${esc(mode.payment_mode)}</td>
        <td class="number">${mode.bill_count}</td>
        <td class="number">${money(mode.grand_total)}</td>
      </tr>`);
  } catch (error) {
    showMessage(error.message);
  }
}

function fillTable(id, rows, columns, emptyText, rowHtml) {
  document.getElementById(id).innerHTML = rows.length
    ? rows.map(rowHtml).join('')
    : `<tr><td colspan="${columns}" class="empty">${emptyText}</td></tr>`;
}

document.getElementById('rangeForm').addEventListener('submit', (event) => {
  event.preventDefault();
  csvButton.addEventListener('click', async () => {
  showMessage('');
  try {
    await download(`/api/reports/sales.csv?${range()}`);
  } catch (error) {
    showMessage(error.message);
  }
});

loadReport();
});

csvButton.addEventListener('click', async () => {
  showMessage('');
  try {
    await download(`/api/reports/sales.csv?${range()}`);
  } catch (error) {
    showMessage(error.message);
  }
});

loadReport();
