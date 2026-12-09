import { api, showMessage } from './api.js';
import { invoiceHtml } from './invoice-template.js';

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

printButton.addEventListener('click', () => window.print());

loadInvoice();
