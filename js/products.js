import { api, esc, money, showMessage, toPaise } from './api.js';

let products = [];
let editingId = null; // null while adding a new product

const form = document.getElementById('productForm');
const productRows = document.getElementById('productRows');
const searchInput = document.getElementById('search');
const cancelButton = document.getElementById('cancelEdit');

async function loadProducts() {
  try {
    const search = encodeURIComponent(searchInput.value.trim());
    products = await api(`/api/products?search=${search}`);
    productRows.innerHTML = products.length
      ? products.map(productRow).join('')
      : '<tr><td colspan="6" class="empty">No products found</td></tr>';
  } catch (error) {
    showMessage(error.message);
  }
}

function productRow(product) {
  const isLow = product.stock <= product.low_stock_limit;

  return `
    <tr class="${isLow ? 'low-stock' : ''}">
      <td>${esc(product.name)}</td>
      <td>${esc(product.category)}</td>
      <td class="number">${money(product.price)}</td>
      <td class="number">${product.gst_percent}%</td>
      <td class="number">${product.stock} ${isLow ? '<span class="badge">Low</span>' : ''}</td>
      <td>
        <div class="row-actions">
          <button class="btn small secondary" data-edit="${product.id}">Edit</button>
          <button class="btn small danger" data-delete="${product.id}">Delete</button>
        </div>
      </td>
    </tr>`;
}

function readForm() {
  return {
    name: document.getElementById('name').value,
    category: document.getElementById('category').value,
    price: toPaise(document.getElementById('price').value),
    gst_percent: Number(document.getElementById('gstPercent').value),
    stock: Number(document.getElementById('stock').value),
    low_stock_limit: Number(document.getElementById('lowStockLimit').value),
  };
}

function startEdit(id) {
  const product = products.find((item) => item.id === id);
  editingId = id;

  document.getElementById('name').value = product.name;
  document.getElementById('category').value = product.category;
  document.getElementById('price').value = (product.price / 100).toFixed(2);
  document.getElementById('gstPercent').value = product.gst_percent;
  document.getElementById('stock').value = product.stock;
  document.getElementById('lowStockLimit').value = product.low_stock_limit;

  document.getElementById('formTitle').textContent = `Edit ${product.name}`;
  document.getElementById('submitButton').textContent = 'Save Changes';
  cancelButton.hidden = false;
  showMessage('');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
  editingId = null;
  form.reset();
  document.getElementById('formTitle').textContent = 'Add product';
  document.getElementById('submitButton').textContent = 'Add Product';
  cancelButton.hidden = true;
}

async function deleteProduct(id) {
  const product = products.find((item) => item.id === id);
  if (!confirm(`Delete ${product.name}? Past bills will not change.`)) return;

  try {
    await api(`/api/products/${id}`, 'DELETE');
    if (editingId === id) resetForm();
    showMessage(`${product.name} deleted`, 'success');
    await loadProducts();
  } catch (error) {
    showMessage(error.message);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  try {
    if (editingId) {
      await api(`/api/products/${editingId}`, 'PUT', readForm());
      showMessage('Product updated', 'success');
    } else {
      await api('/api/products', 'POST', readForm());
      showMessage('Product added', 'success');
    }
    resetForm();
    await loadProducts();
  } catch (error) {
    showMessage(error.message);
  }
});

productRows.addEventListener('click', (event) => {
  const { edit, delete: remove } = event.target.dataset;
  if (edit) startEdit(Number(edit));
  if (remove) deleteProduct(Number(remove));
});

cancelButton.addEventListener('click', resetForm);
searchInput.addEventListener('input', loadProducts);

loadProducts();
