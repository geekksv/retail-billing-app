import { api, esc, formatDate, money, showMessage } from './api.js';

const searchInput = document.getElementById('search');
const dateInput = document.getElementById('date');
const billRows = document.getElementById('billRows');

async function loadBills() {
  try {
    const search = encodeURIComponent(searchInput.value.trim());
    const bills = await api(`/api/bills?search=${search}&date=${dateInput.value}`);

    billRows.innerHTML = bills.length
      ? bills.map(billRow).join('')
      : '<tr><td colspan="6" class="empty">No bills found</td></tr>';
  } catch (error) {
    showMessage(error.message);
  }
}

function billRow(bill) {
  return `
    <tr>
      <td>${esc(bill.invoice_no)}</td>
      <td>${formatDate(bill.created_at)}</td>
      <td>${esc(bill.customer_name) || 'Walk-in'}</td>
      <td>${esc(bill.payment_mode)}</td>
      <td class="number">${money(bill.grand_total)}</td>
      <td><a class="btn small secondary" href="invoice.html?id=${bill.id}">Open</a></td>
    </tr>`;
}

searchInput.addEventListener('input', loadBills);
dateInput.addEventListener('change', loadBills);

document.getElementById('clearFilters').addEventListener('click', () => {
  searchInput.value = '';
  dateInput.value = '';
  loadBills();
});

loadBills();
