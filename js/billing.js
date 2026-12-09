import { api, esc, minusMoney, money, showMessage } from './api.js';
import { calculateBill } from './calc.js';

let products = [];
let cart = []; // items on the current bill

const searchInput = document.getElementById('search');
const searchResults = document.getElementById('searchResults');
const cartRows = document.getElementById('cartRows');
const discountInput = document.getElementById('discount');
const saveButton = document.getElementById('saveBill');
const interstateBox = document.getElementById('interstate');

async function loadProducts() {
  try {
    products = await api('/api/products');
    showSearchResults();
  } catch (error) {
    showMessage(error.message);
  }
}

function matchingProducts() {
  const text = searchInput.value.trim().toLowerCase();
  return products.filter((product) => product.name.toLowerCase().includes(text)).slice(0, 6);
}

function showSearchResults() {
  const matches = matchingProducts();

  searchResults.innerHTML = matches.length
    ? matches.map(searchResultRow).join('')
    : '<p class="empty">No products found</p>';
}

function searchResultRow(product) {
  const stockText = product.stock > 0 ? `${product.stock} in stock` : 'Out of stock';

  return `
    <button class="search-result" data-id="${product.id}" ${product.stock > 0 ? '' : 'disabled'}>
      <span>${esc(product.name)} <small>${stockText}</small></span>
      <span>${money(product.price)}</span>
    </button>`;
}

function addToCart(productId) {
  const product = products.find((item) => item.id === productId);
  const line = cart.find((item) => item.product_id === productId);

  showMessage('');
  if (line) {
    setQuantity(line, line.quantity + 1);
  } else {
    cart.push({
      product_id: product.id,
      name: product.name,
      price: product.price,
      gst_percent: product.gst_percent,
      stock: product.stock,
      quantity: 1,
    });
  }
  searchInput.value = '';
  showSearchResults();
  showCart();
}

// Keeps the quantity between 1 and the available stock.
function setQuantity(line, quantity) {
  if (quantity > line.stock) {
    showMessage(`Only ${line.stock} of ${line.name} in stock`);
  }
  line.quantity = Math.min(Math.max(Math.floor(quantity) || 1, 1), line.stock);
}

function showCart() {
  cartRows.innerHTML = cart.length
    ? cart.map(cartRow).join('')
    : '<tr><td colspan="6" class="empty">Search above to add products</td></tr>';
  showTotals();
}

function cartRow(line) {
  return `
    <tr>
      <td>${esc(line.name)}</td>
      <td class="number">${money(line.price)}</td>
      <td><input class="qty-input" type="number" min="1" max="${line.stock}" value="${line.quantity}"
                 data-id="${line.product_id}" aria-label="Quantity of ${esc(line.name)}"></td>
      <td class="number">${line.gst_percent}%</td>
      <td class="number">${money(line.price * line.quantity)}</td>
      <td><button class="btn small danger" data-remove="${line.product_id}">Remove</button></td>
    </tr>`;
}

function discountPercent() {
  return Math.min(Math.max(Number(discountInput.value) || 0, 0), 100);
}

function showTotals() {
  const isInterstate = interstateBox.checked;
  const totals = calculateBill(cart, discountPercent(), isInterstate);

  document.getElementById('subtotal').textContent = money(totals.subtotal);
  document.getElementById('discountAmount').textContent = minusMoney(totals.discount_amount);
  document.getElementById('cgst').textContent = money(totals.cgst);
  document.getElementById('sgst').textContent = money(totals.sgst);
  document.getElementById('igst').textContent = money(totals.igst);
  document.getElementById('cgstRow').hidden = isInterstate;
  document.getElementById('sgstRow').hidden = isInterstate;
  document.getElementById('igstRow').hidden = !isInterstate;
  document.getElementById('grandTotal').textContent = money(totals.grand_total);
  saveButton.disabled = cart.length === 0;
}

async function saveBill() {
  saveButton.disabled = true; // stops a double click saving the bill twice
  showMessage('');

  try {
    const bill = await api('/api/bills', 'POST', {
      customer_name: document.getElementById('customerName').value,
      customer_phone: document.getElementById('customerPhone').value,
      payment_mode: document.getElementById('paymentMode').value,
      discount_percent: discountPercent(),
      is_interstate: interstateBox.checked,
      items: cart.map(({ product_id, quantity }) => ({ product_id, quantity })),
    });
    window.location.href = `invoice.html?id=${bill.id}`;
  } catch (error) {
    showMessage(error.message);
    saveButton.disabled = false;
    await loadProducts(); // stock may have changed
  }
}

searchInput.addEventListener('input', showSearchResults);

// Pressing Enter adds the first product in the list.
searchInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const first = matchingProducts().find((product) => product.stock > 0);
  if (first) addToCart(first.id);
});

searchResults.addEventListener('click', (event) => {
  const button = event.target.closest('.search-result');
  if (button) addToCart(Number(button.dataset.id));
});

cartRows.addEventListener('change', (event) => {
  const line = cart.find((item) => item.product_id === Number(event.target.dataset.id));
  if (!line) return;
  showMessage('');
  setQuantity(line, Number(event.target.value));
  showCart();
});

cartRows.addEventListener('click', (event) => {
  if (!event.target.dataset.remove) return;
  cart = cart.filter((item) => item.product_id !== Number(event.target.dataset.remove));
  showCart();
});

discountInput.addEventListener('input', showTotals);
interstateBox.addEventListener('change', showTotals);
saveButton.addEventListener('click', saveBill);

showCart();
loadProducts();
