// Helpers shared by every page.
import { openData } from './connect.js';
import { forgetFolder } from './folder.js';
import { keepInvoiceFiles, saveInvoiceFiles } from './invoice-files.js';

export * from './format.js';

// The data folder is connected once per page, the first time data is needed.
let connection;
function connected() {
  if (!connection) {
    connection = openData();
    // Once connected, write any missing invoice files in the background.
    connection.then(({ store }) => keepInvoiceFiles(store), () => {});
  }
  return connection;
}

// Asks the data layer for data, like calling a web API, and returns the answer.
// Throws an error with a message that can be shown to the user.
export async function api(url, method = 'GET', body) {
  const { request } = await connected();
  try {
    // Sent as JSON text and back, so the data layer gets plain data like from a form.
    return await request(method, url, body === undefined ? undefined : JSON.parse(JSON.stringify(body)));
  } catch (error) {
    if (error.status) throw error;
    console.error(error);
    throw new Error(`Something went wrong: ${error.message}`);
  }
}

// Gets a file (CSV report or backup) from the data layer and downloads it.
export async function download(url) {
  const file = await api(url);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file.content], { type: file.type }));
  link.download = file.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

// Writes the invoice file of every bill again, for example after the shop details changed.
export async function saveAllInvoiceFiles(onProgress) {
  const { store } = await connected();
  return saveInvoiceFiles(store, { all: true, onProgress });
}

export async function dataFolderName() {
  return (await connected()).folderName;
}

// Forgets the data folder; the page then asks for a folder again.
export async function changeFolder() {
  await forgetFolder();
  window.location.reload();
}

// Shows a message in the page's #message box. Pass an empty string to hide it.
export function showMessage(text, type = 'error') {
  const box = document.getElementById('message');
  box.textContent = text;
  box.className = text ? `message ${type}` : 'message';
}

// Lets the browser install the app and open pages without internet (see sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
}
