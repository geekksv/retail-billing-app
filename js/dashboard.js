import { api, esc, money, showMessage } from './api.js';

const setText = (id, text) => { document.getElementById(id).textContent = text; };
const count = (number, word) => `${number.toLocaleString('en-IN')} ${word}${number === 1 ? '' : 's'}`;
const shortDate = (day) => new Date(`${day}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// 486000 paise becomes "₹4.9K", 12500000 becomes "₹1.3L" (lakh), 95000 stays "₹950"
function shortMoney(paise) {
  const rupees = paise / 100;
  if (rupees >= 100000) return `₹${+(rupees / 100000).toFixed(1)}L`;
  if (rupees >= 1000) return `₹${+(rupees / 1000).toFixed(1)}K`;
  return `₹${Math.round(rupees)}`;
}

async function loadDashboard() {
  try {
    const data = await api('/api/dashboard');
    const { today, yesterday, this_month: month, all_time: allTime, stock } = data;

    setText('todaySales', money(today.sales_total));
    setText('todayBills', today.bill_count);
    setText('todayChange', `· yesterday ${money(yesterday.sales_total)}`);
    setText('monthSales', money(month.sales_total));
    setText('monthNote', `${count(month.bill_count, 'bill')} since ${shortDate(month.from)}`);
    setText('allTimeSales', money(allTime.sales_total));
    setText('allTimeNote', allTime.first_bill
      ? `${count(allTime.bill_count, 'bill')} since ${shortDate(allTime.first_bill.slice(0, 10))}`
      : 'No bills yet');
    setText('averageBill', money(allTime.bill_count ? Math.round(allTime.sales_total / allTime.bill_count) : 0));
    setText('monthGst', money(month.gst));
    setText('allTimeGst', `${money(allTime.gst)} all time`);
    setText('itemsSold', month.items_sold.toLocaleString('en-IN'));
    setText('discountNote', `${money(month.discount)} discount given`);
    setText('stockValue', money(stock.stock_value));
    setText('productNote', `${count(stock.product_count, 'product')}, at selling price`);
    setText('lowStockCount', data.low_stock.length);
    setText('outOfStockNote', stock.out_of_stock ? `${stock.out_of_stock} out of stock` : 'None out of stock');

    drawChart(data.last_days);
    showPaymentModes(data.payment_modes, month.sales_total);

    fillTable('topProducts', data.top_products, 3, 'Nothing sold this month', (product) => `
      <tr>
        <td>${esc(product.product_name)}</td>
        <td class="number">${product.quantity}</td>
        <td class="number">${money(product.amount)}</td>
      </tr>`);

    fillTable('recentBills', data.recent_bills, 3, 'No bills yet', (bill) => `
      <tr>
        <td><a href="invoice.html?id=${bill.id}">${esc(bill.invoice_no)}</a></td>
        <td>${esc(bill.customer_name) || 'Walk-in'}</td>
        <td class="number">${money(bill.grand_total)}</td>
      </tr>`);

    fillTable('lowStock', data.low_stock, 2, 'All products are well stocked', (product) => `
      <tr>
        <td>${esc(product.name)}</td>
        <td class="number">${product.stock}</td>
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

// A round top for the chart's scale: 4,857 rupees gives steps of 2,000 up to 6,000.
function chartScale(maxPaise) {
  const rough = Math.max(maxPaise / 100, 100) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) * 100;
  return { step, top: Math.ceil(maxPaise / step) * step || step };
}

// Column chart of daily sales. Each column shows its details on hover or keyboard focus.
function drawChart(days) {
  const chart = document.getElementById('salesChart');
  const highest = Math.max(...days.map((day) => day.sales_total));
  const { step, top } = chartScale(highest);
  const percent = (paise) => (paise / top) * 100;
  const bestIndex = highest > 0 ? days.findIndex((day) => day.sales_total === highest) : -1;

  const ticks = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);

  chart.innerHTML = `
    <div class="chart-plot">
      ${ticks.map((value) => `
        <div class="chart-tick" style="bottom: ${percent(value)}%"><span>${shortMoney(value)}</span></div>`).join('')}
      <div class="chart-columns">
        ${days.map((day, index) => `
          <div class="chart-column" tabindex="0" data-index="${index}"
               aria-label="${shortDate(day.day)}: ${money(day.sales_total)}, ${count(day.bill_count, 'bill')}">
            ${index === bestIndex ? `<span class="chart-value" style="bottom: ${percent(day.sales_total)}%">${shortMoney(day.sales_total)}</span>` : ''}
            <div class="chart-bar" style="height: ${percent(day.sales_total)}%"></div>
          </div>`).join('')}
      </div>
    </div>
    <div class="chart-labels">
      ${days.map((day, index) => `
        <span class="${index === days.length - 1 ? 'today' : ''}">${Number(day.day.slice(8))}</span>`).join('')}
    </div>
    <div class="chart-tip" role="status" hidden></div>`;

  const tip = chart.querySelector('.chart-tip');
  const show = (event) => {
    const column = event.target.closest('.chart-column');
    if (!column) return;
    const day = days[column.dataset.index];
    const weekday = new Date(`${day.day}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    tip.innerHTML = `<strong>${weekday}</strong><br>${money(day.sales_total)} · ${count(day.bill_count, 'bill')}`;
    tip.hidden = false;
    const middle = column.offsetLeft + column.offsetWidth / 2 + column.parentElement.offsetLeft;
    const left = Math.min(Math.max(middle - tip.offsetWidth / 2, 0), chart.offsetWidth - tip.offsetWidth);
    tip.style.left = `${left}px`;
  };
  const hide = () => { tip.hidden = true; };
  chart.addEventListener('mouseover', show);
  chart.addEventListener('focusin', show);
  chart.addEventListener('mouseleave', hide);
  chart.addEventListener('focusout', hide);
}

// One row per payment mode: its sales, a bar for its share of the month, and its bills.
function showPaymentModes(modes, monthTotal) {
  const box = document.getElementById('paymentModes');
  if (!modes.length) {
    box.innerHTML = '<p class="empty">No bills this month</p>';
    return;
  }
  box.innerHTML = modes.map((mode) => {
    const share = monthTotal ? Math.round((mode.sales_total / monthTotal) * 100) : 0;
    return `
      <div class="meter">
        <div class="meter-top">
          <span>${esc(mode.payment_mode)}</span>
          <strong>${money(mode.sales_total)}</strong>
        </div>
        <div class="meter-track" role="img" aria-label="${esc(mode.payment_mode)}: ${share}% of this month's sales">
          <div class="meter-fill" style="width: ${share}%"></div>
        </div>
        <div class="meter-note">${share}% of sales · ${count(mode.bill_count, 'bill')}</div>
      </div>`;
  }).join('');
}

loadDashboard();
