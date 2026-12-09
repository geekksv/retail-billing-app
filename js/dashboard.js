import { api, esc, money, showMessage } from './api.js';

async function loadDashboard() {
  try {
    const data = await api('/api/dashboard');

    document.getElementById('todaySales').textContent = money(data.today.sales_total);
    document.getElementById('todayBills').textContent = data.today.bill_count;
    document.getElementById('allTimeSales').textContent = money(data.all_time.sales_total);
    document.getElementById('lowStockCount').textContent = data.low_stock.length;

    document.getElementById('recentBills').innerHTML = data.recent_bills.length
      ? data.recent_bills.map(billRow).join('')
      : '<tr><td colspan="3" class="empty">No bills yet</td></tr>';

    document.getElementById('lowStock').innerHTML = data.low_stock.length
      ? data.low_stock.map(lowStockRow).join('')
      : '<tr><td colspan="2" class="empty">All products are well stocked</td></tr>';
  } catch (error) {
    showMessage(error.message);
  }
}

function billRow(bill) {
  return `
    <tr>
      <td><a href="invoice.html?id=${bill.id}">${esc(bill.invoice_no)}</a></td>
      <td>${esc(bill.customer_name) || 'Walk-in'}</td>
      <td class="number">${money(bill.grand_total)}</td>
    </tr>`;
}

function lowStockRow(product) {
  return `
    <tr>
      <td>${esc(product.name)}</td>
      <td class="number">${product.stock}</td>
    </tr>`;
}

loadDashboard();
