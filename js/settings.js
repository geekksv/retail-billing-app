import { api, changeFolder, dataFolderName, download, showMessage } from './api.js';

const form = document.getElementById('settingsForm');
const restoreInput = document.getElementById('restoreFile');

async function loadSettings() {
  try {
    const shop = await api('/api/settings');
    document.getElementById('shopName').value = shop.shop_name;
    document.getElementById('phone').value = shop.phone;
    document.getElementById('gstin').value = shop.gstin;
    document.getElementById('address').value = shop.address;
  } catch (error) {
    showMessage(error.message);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  try {
    await api('/api/settings', 'PUT', {
      shop_name: document.getElementById('shopName').value,
      phone: document.getElementById('phone').value,
      gstin: document.getElementById('gstin').value,
      address: document.getElementById('address').value,
    });
    showMessage('Shop details saved', 'success');
    await document.getElementById('downloadBackup').addEventListener('click', async () => {
  showMessage('');
  try {
    await download('/api/settings/backup');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('saveInvoiceFiles').addEventListener('click', async () => {
  try {
    const result = await api('/api/settings/invoice-files', 'POST');
    showMessage(`${result.count} invoice files saved in the invoices folder`, 'success');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('changeFolder').addEventListener('click', async () => {
  if (!confirm('Connect a different data folder? Your data stays safe in the current folder.')) return;
  await changeFolder();
});

loadSettings();
dataFolderName().then((name) => {
  document.getElementById('folderName').textContent = name;
});
  } catch (error) {
    showMessage(error.message);
  }
});

restoreInput.addEventListener('change', async () => {
  const file = restoreInput.files[0];
  restoreInput.value = ''; // lets the same file be chosen again later
  if (!file) return;

  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    showMessage('This file is not a backup file');
    return;
  }

  if (!confirm('Restoring will replace all products, bills and shop details in the app. Continue?')) return;

  try {
    const result = await api('/api/settings/restore', 'POST', backup);
    showMessage(
      `Backup restored: ${result.counts.products} products and ${result.counts.bills} bills`,
      'success'
    );
    await document.getElementById('downloadBackup').addEventListener('click', async () => {
  showMessage('');
  try {
    await download('/api/settings/backup');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('saveInvoiceFiles').addEventListener('click', async () => {
  try {
    const result = await api('/api/settings/invoice-files', 'POST');
    showMessage(`${result.count} invoice files saved in the invoices folder`, 'success');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('changeFolder').addEventListener('click', async () => {
  if (!confirm('Connect a different data folder? Your data stays safe in the current folder.')) return;
  await changeFolder();
});

loadSettings();
dataFolderName().then((name) => {
  document.getElementById('folderName').textContent = name;
});
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('downloadBackup').addEventListener('click', async () => {
  showMessage('');
  try {
    await download('/api/settings/backup');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('saveInvoiceFiles').addEventListener('click', async () => {
  try {
    const result = await api('/api/settings/invoice-files', 'POST');
    showMessage(`${result.count} invoice files saved in the invoices folder`, 'success');
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById('changeFolder').addEventListener('click', async () => {
  if (!confirm('Connect a different data folder? Your data stays safe in the current folder.')) return;
  await changeFolder();
});

loadSettings();
dataFolderName().then((name) => {
  document.getElementById('folderName').textContent = name;
});
